import assert from 'node:assert/strict'

/** Parse GitHub's public contribution fragment in a browser without executing its markup. */
export function readGrid(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const total = doc.body.textContent.match(
    /([\d,]+)\s+contributions?\s+in the last year/i,
  )?.[1]
  const cells = Array.from(doc.querySelectorAll('td[data-date]'), (td) => ({
    date: td.dataset.date,
    level: Number(td.dataset.level),
  }))
  const labels = Array.from(
    doc.querySelectorAll('td.ContributionCalendar-label[colspan]'),
    (td) => ({
      label: td.querySelector('[aria-hidden="true"]')?.textContent.trim() || '',
      weeks: td.colSpan,
    }),
  )
  return { total, cells, labels }
}

/** Require a recent, continuous year before mapping dates to their Sunday-based grid positions. */
export function calendar({ total, cells, labels }, now = new Date()) {
  assert(
    /^\d[\d,]*$/.test(total),
    'Missing contribution count. Check GitHub’s calendar heading.',
  )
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
  const grid = ordered.map(({ date, level }, i) => {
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
  assert(
    labels.filter((m) => m.label).length >= 11 &&
      labels.reduce((n, m) => n + m.weeks, 0) === grid.at(-1).col + 1,
    'Incomplete month labels. Check the contribution calendar columns.',
  )
  return { total, cells: grid, labels }
}
