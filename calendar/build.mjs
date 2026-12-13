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

const loop = { fps: 24, duration: 16, disk: 8, width: 748, height: 178 }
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
  const cells = calendar(await page.evaluate(readGrid, html))
  console.log(
    cells.length,
    'public contribution days through',
    cells.at(-1).date,
  )
  // The private site's disk animation repeats twice per pass. Only its rendered pixels are needed here.
  ffmpeg('-i', 'calendar/disk.mp4', '-start_number', '0', path('disk-%d.png'))
  await page.evaluate(prepareCanvas, {
    cells,
    count,
    width: loop.width,
    height: loop.height,
  })
  for (let n = 0; n < count; n++) {
    const disk = readFileSync(
      path(`disk-${n % (loop.disk * loop.fps)}.png`),
      'base64',
    )
    const frame = await page.evaluate(
      ([n, disk]) => window.draw(n, 'data:image/png;base64,' + disk),
      [n, disk],
    )
    writeFileSync(
      path('frame-' + n + '.png'),
      Buffer.from(frame.split(',')[1], 'base64'),
    )
  }
  const file = path('banner.webp')
  // GitHub's image proxy rejected the original 5.4 MB and 6.3 MB files.
  // Keep the banner at its profile width and lower quality only for busier years.
  for (const quality of [74, 62, 50]) {
    ffmpeg(
      '-y',
      '-framerate',
      String(loop.fps),
      '-i',
      path('frame-%d.png'),
      '-vf',
      `scale=${loop.width}:${loop.height}:flags=lanczos`,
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
  console.log(count, 'frames verified in', bytes.length, 'bytes')
  // Both README URLs use the same star field so the banner stays consistent across themes.
  mkdirSync('output', { recursive: true })
  for (const theme of themes) {
    const name = `calendar-${theme}.webp`
    copyFileSync(file, join('output', name))
  }
} finally {
  await browser.close()
  rmSync(work, { recursive: true, force: true })
}
