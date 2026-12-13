/** Prepare the two calendar themes in a blank browser page. Call window.draw with a frame index and a disk image URL. */
export function prepareCanvas({ cells, labels, total, loop }) {
  const canvas = document.createElement('canvas'),
    ctx = canvas.getContext('2d')
  const W = 748,
    H = 206
  canvas.width = W * 2
  canvas.height = H * 2
  ctx.scale(2, 2)
  const clamp = (x) => Math.max(0, Math.min(1, x))
  const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x))
  const mix = (a, b, u) => a + (b - a) * u
  const tau = Math.PI * 2
  const start = 52,
    mid = 115,
    step = 13,
    center = 605
  const weeks = cells.at(-1).col + 1
  const width = weeks * step
  const fadeWidth = (width * loop.fade) / loop.duration
  const margin = start - 5
  function box(x, y, w, h, r, fill, stroke) {
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, r)
    if (fill) {
      ctx.fillStyle = fill
      ctx.fill()
    }
    if (stroke) {
      ctx.strokeStyle = stroke
      ctx.stroke()
    }
  }
  function text(str, x, y, color, font = 12) {
    ctx.font = font + 'px Arial,sans-serif'
    ctx.fillStyle = color
    ctx.fillText(str, x, y)
  }
  function draw(img, n, light) {
    const colors = light
      ? ['#eff2f5', '#aceebb', '#4ac26b', '#2da44e', '#116329']
      : ['#151b23', '#033a16', '#196c2e', '#2ea043', '#56d364']
    const bg = light ? '#ffffff' : '#0d1117',
      fg = light ? '#1f2328' : '#f0f6fc',
      sub = light ? '#59636e' : '#9198a1'
    const border = light ? '#d1d9e0' : '#3d444d'
    const phase = n / (loop.fps * loop.duration)
    const gap = 33.4
    // Wrap each week only after its tiles have passed behind the disk.
    const shift = step * loop.initialWeeks + phase * width
    const weekX = (col) => margin + ((5 + step * col + shift) % width)
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)
    text(total + ' contributions in the last year', 0, 18, fg, 16)
    ctx.save()
    box(0.5, 32.5, W - 1, H - 33, 6, bg)
    ctx.clip()
    {
      ctx.save()
      const scale = 0.52
      const skyW = 1040 * scale,
        skyH = 584 * scale
      const sky = ctx.createRadialGradient(center, mid, 0, center, mid, 240)
      for (let j = 0; j <= 20; j++) {
        const amount = smooth((j / 20 - 0.32) / 0.68)
        sky.addColorStop(
          j / 20,
          bg +
            Math.round(255 * amount)
              .toString(16)
              .padStart(2, '0'),
        )
      }
      ctx.drawImage(img, center - skyW / 2, mid - skyH / 2, skyW, skyH)
      ctx.fillStyle = sky
      ctx.fillRect(0, 30, W, H)
      ctx.restore()
    }
    for (let [r, label] of [
      [1, 'Mon'],
      [3, 'Wed'],
      [5, 'Fri'],
    ])
      text(label, 15, mid + (r - 3) * step + 4, fg)
    ctx.save()
    ctx.beginPath()
    ctx.rect(start - 5, 35, W - start + 5, 29)
    ctx.clip()
    let column = 0
    for (const month of labels) {
      const x = weekX(column) - 5
      // A month split across the calendar boundary needs only one label.
      if (column !== 0 || labels[0].label !== labels.at(-1).label) {
        ctx.globalAlpha =
          smooth((x - margin) / 16) * (1 - smooth((x - 422) / 52))
        text(month.label, x, 59, fg)
      }
      column += month.weeks
    }
    ctx.restore()
    text('Learn how we count contributions', 15, 186, sub)
    const path = (q, d) => [
      403 + 202 * q + 26 * q * q * (1 - q),
      mid -
        112 * q * q * Math.sin(Math.PI * q) +
        d * 13 * (1 - 0.97 * q ** 1.55),
    ]
    {
      ctx.save()
      for (let j = 0; j < 21; j++) {
        ctx.beginPath()
        for (let k = 0; k < 60; k++) {
          const u = 0.32 + 0.0089 * k,
            [x, y] = path(u, (j - 10) * 0.33)
          ctx.lineTo(x, y + Math.sin(j * 52) * 3)
        }
        ctx.strokeStyle = 'rgba(101,255,166,.115)'
        ctx.lineWidth = 0.6
        ctx.stroke()
      }
      ctx.restore()
    }

    const field = (x, y) => {
      if (x <= 403) return [x, y, Math.hypot(x - center, y - mid)]
      const dx = x - center
      const s = clamp((x - 403) / 202)
      const q = clamp(s + 0.115 * smooth((s - 0.18) / 0.75))
      const [px, py] = path(q, (y - mid) / step)
      const cross = smooth((dx + 74) / 74) * (1 - 0.77 * smooth(-dx / 24))
      const xx = mix(px, center, cross),
        yy = mix(py, mid, cross)
      return [xx, yy, Math.hypot(xx - center, yy - mid)]
    }
    ctx.save()
    // A piece can cross the rim before its centre does.
    ctx.beginPath()
    ctx.rect(0, 0, W, H)
    ctx.moveTo(center + gap * 1.04, mid)
    ctx.arc(center, mid, gap * 1.04, 0, tau)
    ctx.clip('evenodd')
    ctx.beginPath()
    ctx.rect(start - 5, 32, W - start + 5, H - 32)
    ctx.clip()
    for (const { row, col, level } of cells) {
      const x = weekX(col),
        y = mid + (row - 3) * step
      if (x > center) continue
      if (x <= 403) {
        ctx.globalAlpha = smooth((x - margin) / fadeWidth)
        box(x - 5, y - 5, 10, 10, 2, colors[level])
        ctx.globalAlpha = 1
        continue
      }
      const drift = smooth((x - 448) / 122)
      const offsetX = drift * 3 * Math.sin(col * 31 + row * 7),
        offsetY = drift * 6 * Math.cos(col * 23 + row * 17)
      const [, , dist] = field(x + offsetX, y + offsetY)
      const near = 1 - smooth((dist - 24) / 112)
      const visibility = smooth((dist - gap + 1) / 10)
      const fade = smooth((near - 0.04) / 0.96)
      const opacity = visibility * (level ? 1 : 1 - fade)
      if (opacity > 0) {
        ctx.save()
        ctx.globalAlpha = opacity
        ctx.fillStyle = colors[level]
        ctx.beginPath()
        for (let i = 0; i < 32; i++) {
          const theta = (tau * i) / 32
          const corner = (v) => 5 * Math.sign(v) * Math.pow(Math.abs(v), 0.42)
          const [vx, vy] = field(
            x + offsetX + corner(Math.cos(theta)),
            y + offsetY + corner(Math.sin(theta)),
          )
          ctx.lineTo(vx, vy)
        }
        ctx.closePath()
        ctx.fill()
        if (level) {
          ctx.globalAlpha *= fade * 0.84
          ctx.fillStyle = '#77ffae'
          ctx.fill()
        }
        ctx.restore()
      }
    }
    ctx.restore()
    {
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      for (let j = 0; j < 51; j++) {
        const p = (j * 0.61803398875 + phase * (4 + 2 * (j % 2))) % 1,
          d = 3.3 * Math.sin(j * 534)
        const q = 0.25 + 0.63 * p ** 1.5
        const [x, y] = path(q, d),
          [u, v] = path(q + 0.001, d)
        ctx.save()
        ctx.translate(x, y + Math.sin(j * 32) * 6 * q)
        ctx.rotate(Math.atan2(v - y, u - x))
        ctx.globalAlpha = Math.sin(p * Math.PI) ** 2 * 0.67
        box(
          0,
          0,
          1 + q * q * 16,
          0.7 + 0.5 * (1 - p),
          0.35,
          j % 4 ? '#50f595' : '#f3ffbd',
        )
        ctx.restore()
      }
      ctx.restore()
    }
    ctx.restore()
    box(0.5, 32.5, W - 1, H - 33, 6, null, border)
    return canvas.toDataURL()
  }
  window.draw = async (n, src) => {
    const img = new Image()
    img.src = src
    await img.decode()
    return [draw(img, n, false), draw(img, n, true)]
  }
}
