import { execFileSync } from 'node:child_process'
import {
  mkdtempSync,
  statSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
  copyFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { calendar, readGrid } from './grid.mjs'
import { prepareCanvas } from './draw.mjs'
import { verifyAnimation, maxBytes } from './verify.mjs'

const loop = { fps: 24, duration: 16, disk: 8, fade: 0.75, initialWeeks: 30 }
const themes = ['dark', 'light']
const count = loop.duration * loop.fps
const html = execFileSync(
  'curl',
  [
    '-fsSL',
    '--max-time',
    '30',
    '--retry',
    '3',
    'https://github.com/users/per2plex/contributions',
  ],
  { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 },
)
const browser = await chromium.launch({ channel: 'chrome' })
const work = mkdtempSync(join(tmpdir(), 'calendar-'))
const path = (name) => join(work, name)
const ffmpeg = (...args) =>
  execFileSync('ffmpeg', ['-loglevel', 'error', ...args], { stdio: 'inherit' })
try {
  const page = await browser.newPage()
  const grid = calendar(await page.evaluate(readGrid, html))
  console.log(
    grid.total,
    'public contributions through',
    grid.cells.at(-1).date,
    'across',
    grid.cells.length,
    'days',
  )
  // The private site's disk animation repeats twice per pass. Only its rendered pixels are needed here.
  ffmpeg('-i', 'calendar/disk.mp4', '-start_number', '0', path('disk-%d.png'))
  await page.evaluate(prepareCanvas, { ...grid, loop })
  for (let n = 0; n < count; n++) {
    const disk = readFileSync(
      path(`disk-${n % (loop.disk * loop.fps)}.png`),
      'base64',
    )
    const frames = await page.evaluate(
      ([n, disk]) => window.draw(n, 'data:image/png;base64,' + disk),
      [n, disk],
    )
    themes.forEach((theme, i) =>
      writeFileSync(
        path(`${theme}-${n}.png`),
        Buffer.from(frames[i].split(',')[1], 'base64'),
      ),
    )
  }
  for (const theme of themes) {
    const file = path(`calendar-${theme}.webp`)
    // GitHub's image proxy rejected the original 5.4 MB and 6.3 MB files.
    // Keep the calendar at its profile width and lower quality only for busier years.
    for (const quality of [74, 62, 50]) {
      ffmpeg(
        '-y',
        '-framerate',
        String(loop.fps),
        '-i',
        path(theme + '-%d.png'),
        '-vf',
        'scale=748:206:flags=lanczos',
        '-c:v',
        'libwebp_anim',
        '-loop',
        '0',
        '-quality',
        String(quality),
        '-compression_level',
        '4',
        file,
      )
      if (statSync(file).size <= maxBytes) break
    }
    const bytes = readFileSync(file)
    verifyAnimation(bytes, loop)
    console.log(theme, count, 'frames verified in', bytes.length, 'bytes')
  }
  mkdirSync('output', { recursive: true })
  for (const theme of themes) {
    const name = `calendar-${theme}.webp`
    copyFileSync(path(name), join('output', name))
  }
} finally {
  await browser.close()
  rmSync(work, { recursive: true, force: true })
}
