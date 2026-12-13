import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { calendar, readGrid } from './grid.mjs'
import { verifyAnimation } from './verify.mjs'

const now = new Date('2026-12-13T06:00:00Z')
const days = Array.from({ length: 365 }, (_, i) => ({
  date: new Date(Date.UTC(2025, 11, 14 + i)).toISOString().slice(0, 10),
  level: i % 5,
}))
const labels = 'Dec Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'
  .split(' ')
  .map((label, i) => ({ label, weeks: i === 12 ? 5 : 4 }))
const grid = { cells: days, labels, total: '17,259' }

test('the public view orders days by date and preserves partial weeks', async () => {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage()
    const html =
      '<h2>17,259\n contributions in the last year</h2><table><tr>' +
      labels
        .map(
          (m) =>
            `<td class="ContributionCalendar-label" colspan="${m.weeks}"><span aria-hidden="true">${m.label}</span></td>`,
        )
        .join('') +
      days
        .toReversed()
        .map((d) => `<td data-level="${d.level}" data-date="${d.date}"></td>`)
        .join('') +
      '</tr></table>'
    const result = calendar(await page.evaluate(readGrid, html), now)
    assert.equal(result.total, grid.total)
    assert.deepEqual(result.labels, labels)
    assert.deepEqual(result.cells.at(-1), { ...days.at(-1), col: 52, row: 0 })
    assert.deepEqual(result.cells[6], { ...days[6], col: 0, row: 6 })
  } finally {
    await browser.close()
  }
})

test('reject incomplete, stale and inconsistent calendars', () => {
  for (const change of [
    { total: undefined },
    { cells: days.slice(1) },
    { cells: days.with(5, days[6]) },
    { cells: days.with(12, { ...days[12], level: 5 }) },
    { labels: labels.slice(1) },
  ])
    assert.throws(() => calendar({ ...grid, ...change }, now))
  assert.throws(() => calendar(grid, new Date('2026-12-16')), /ends on/)
})

test('the published loop has 384 frames and repeats forever', () => {
  const loop = { duration: 16, fps: 24 }
  const buffer = readFileSync('assets/calendar-dark.webp')
  verifyAnimation(buffer, loop)
  assert.throws(() => verifyAnimation(buffer.subarray(0, -20), loop))
  buffer.writeUInt16LE(1, buffer.indexOf('ANIM') + 12)
  assert.throws(() => verifyAnimation(buffer, loop))
})
