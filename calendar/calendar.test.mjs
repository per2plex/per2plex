import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { prepareCanvas } from './draw.mjs'
import { calendar, readGrid } from './grid.mjs'
import { verifyAnimation } from './verify.mjs'

const now = new Date('2026-12-13T06:00:00Z')
const days = Array.from({ length: 365 }, (_, i) => ({
  date: new Date(Date.UTC(2025, 11, 14 + i)).toISOString().slice(0, 10),
  level: i % 5,
}))

test('the banner accepts dates and levels without calendar headings or labels', async () => {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage()
    const html =
      '<table><tr>' +
      days
        .toReversed()
        .map(
          (d) =>
            '<td data-level="' + d.level + '" data-date="' + d.date + '"></td>',
        )
        .join('') +
      '</tr></table>'
    const cells = calendar(await page.evaluate(readGrid, html), now)
    assert.deepEqual(cells.at(-1), { ...days.at(-1), col: 52, row: 0 })
    assert.deepEqual(cells[6], { ...days[6], col: 0, row: 6 })
    const missing = await page.evaluate(
      readGrid,
      html.replace('data-level="4"', ''),
    )
    assert.throws(() => calendar(missing, now), /Invalid contribution level/)
  } finally {
    await browser.close()
  }
})

test('reject incomplete, stale and inconsistent calendars', () => {
  for (const cells of [
    days.slice(1),
    days.with(5, days[6]),
    days.with(12, { ...days[12], level: 5 }),
  ])
    assert.throws(() => calendar(cells, now))
  assert.throws(() => calendar(days, new Date('2026-12-16')), /ends on/)
})

test('the ribbon loops continuously and responds to contribution levels without drawing text', async () => {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage()
    const cells = calendar(days, now)
    const setup = (cells) =>
      page.evaluate(prepareCanvas, {
        cells,
        count: 384,
        width: 748,
        height: 178,
      })
    await page.evaluate(() => {
      // GitHub already draws the count, dates and help text below the profile.
      CanvasRenderingContext2D.prototype.fillText = () => {
        throw new Error('Keep labels in the native contribution graph.')
      }
    })
    await setup(cells)
    const frame = (n) =>
      page.evaluate(
        (n) => window.draw(n, document.createElement('canvas').toDataURL()),
        n,
      )
    const start = await frame(0)
    assert(start === (await frame(384)))
    assert(start !== (await frame(383)))
    assert(start !== (await frame(1)))
    await setup(cells.map((c) => ({ ...c, level: 0 })))
    assert(start !== (await frame(0)))
  } finally {
    await browser.close()
  }
})

test('reject the oversized original and broken animation metadata', () => {
  const loop = { duration: 16, fps: 24 }
  const buffer = readFileSync('assets/calendar-dark.webp')
  assert.throws(() => verifyAnimation(buffer, loop), /WebP uses/)
  const checkMetadata = (data) => verifyAnimation(data, loop, buffer.length)
  checkMetadata(buffer)
  assert.throws(() => checkMetadata(buffer.subarray(0, -20)))
  buffer.writeUInt16LE(1, buffer.indexOf('ANIM') + 12)
  assert.throws(() => checkMetadata(buffer))
})

test('the profile loads each theme from the deployed path and links to the website', async () => {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    for (const theme of ['light', 'dark']) {
      const page = await browser.newPage({ colorScheme: theme })
      const asset = `assets/calendar-${theme}.webp`
      const url = `https://per2plex.github.io/per2plex/${asset}`
      await page.route('**/*', (route) =>
        route.request().url() === url
          ? route.fulfill({ path: asset })
          : route.abort(),
      )
      await page.setContent(readFileSync('README.md', 'utf8'))
      const image = page.locator('picture img')
      await image.evaluate((img) => img.decode())
      assert.equal(await image.evaluate((img) => img.currentSrc), url)
      assert.equal(
        await image.evaluate((img) => img.closest('a').href),
        'https://perplex.dev/',
      )
      await page.close()
    }
  } finally {
    await browser.close()
  }
})
