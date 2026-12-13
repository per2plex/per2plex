import assert from 'node:assert/strict'

/** Extract dates and intensity levels from a public contribution fragment in a browser. */
export function readGrid(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  return Array.from(doc.querySelectorAll('td[data-date]'), (td) => ({
    date: td.dataset.date,
    level: td.dataset.level ? Number(td.dataset.level) : NaN,
  }))
}

/** Require a recent, continuous year before mapping dates to their Sunday-based grid positions. */
export function calendar(cells, now = new Date()) {
  assert(
    cells.length >= 365 && cells.length <= 371,
    `Received ${cells.length} days. Check GitHub’s calendar markup.`,
  )
  const ordered = cells.toSorted((a, b) => a.date.localeCompare(b.date))
  const first = Date.parse(ordered[0].date)
  const offset = new Date(first).getUTCDay()
  const day = 86400000
  const last = ordered.at(-1).date
  assert(
    Math.abs(Math.floor(now.getTime() / day) * day - Date.parse(last)) <= day,
    `Calendar ends on ${last}. Retry with fresh data.`,
  )
  return ordered.map(({ date, level }, i) => {
    assert.equal(
      Date.parse(date),
      first + i * day,
      `Unexpected calendar date ${date}. Check for missing or duplicate days.`,
    )
    assert(
      Number.isInteger(level) && level >= 0 && level <= 4,
      `Invalid contribution level ${level} for ${date}. Check GitHub’s color scale.`,
    )
    return {
      date,
      level,
      row: (i + offset) % 7,
      col: Math.floor((i + offset) / 7),
    }
  })
}
