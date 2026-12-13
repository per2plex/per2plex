/** Install window.draw(frame, diskUrl) on a blank browser page for an ordered year of daily contributions. */
export function prepareCanvas({
  cells,
  count,
  width: canvasWidth,
  height: canvasHeight,
}) {
  const centerX = 592,
    centerY = 90,
    scale = 0.58,
    rim = scale * 67
  const canvas = document.createElement('canvas'),
    ctx = canvas.getContext('2d', { alpha: false })
  canvas.width = canvasWidth * 2
  canvas.height = canvasHeight * 2
  ctx.scale(2, 2)
  const TAU = Math.PI * 2,
    clamp = (x) => Math.max(0, Math.min(1, x)),
    smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x))
  // Seed the stars and tile offsets once so they stay fixed across frames and daily builds.
  let seed = 973
  function rand() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const stars = Array.from({ length: 820 }, () => ({
    x: rand() * canvasWidth,
    y: rand() * canvasHeight,
    r: 0.15 + rand() ** 5 * 1.05,
    phaseOffset: rand(),
    brightness: rand() * 0.62 + 0.25,
    cycles: 1 + Math.floor(rand() * 3),
  }))
  const weeks = cells.at(-1).col + 1,
    pitch = 13,
    width = weeks * pitch
  const palette = ['#263545', '#0d603a', '#1f9b55', '#3ad776', '#99ffa5']
  const glow = (x, y, r, color) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, color)
    g.addColorStop(1, color.slice(0, 7) + '00')
    ctx.fillStyle = g
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r)
  }
  // Use the same path for tile outlines and their trails as the seven rows converge.
  const curve = (x, d) => {
    const q = clamp((x - 308) / (centerX - 308))
    const bend = clamp(q + 0.085 * smooth((q - 0.15) / 0.82))
    const spread = (1 - 0.977 * bend ** 2.3) * (0.83 + 0.17 * smooth(x / 195))
    const rise = centerY + 17 * Math.sin((x - 119) / 103) * (1 - smooth(q))
    const y = rise - 105 * bend * bend * Math.sin(Math.PI * bend)
    return [
      x +
        18 * bend * bend * (1 - bend) +
        d * 1.2 * Math.cos((x - 125) / 104) * (1 - bend),
      y + d * pitch * spread,
    ]
  }
  const days = cells.map(({ row, col, level }) => ({
    row: row - 3,
    col,
    level,
    noise: rand() - 0.5,
    offset: rand() - 0.5,
  }))

  const corners = Array.from({ length: 32 }, (_, i) => {
    const angle = (i * TAU) / 32
    const side = (v) => Math.sign(v) * Math.abs(v) ** 0.41
    return [side(Math.cos(angle)), side(Math.sin(angle))]
  })
  const sky = ctx.createLinearGradient(0, 0, 470, 120)
  sky.addColorStop(0, '#070b14')
  sky.addColorStop(0.52, '#0a0c1b')
  sky.addColorStop(1, '#110316')
  const bg = document.createElement('canvas')
  bg.width = canvas.width
  bg.height = canvas.height
  const space = bg.getContext('2d')
  space.scale(2, 2)
  const blend = space.createLinearGradient(
    centerX - 520 * scale,
    0,
    centerX - 205 * scale,
    0,
  )
  blend.addColorStop(0, '#0000')
  blend.addColorStop(1, '#000')
  const tail = ctx.createLinearGradient(304, 0, centerX, 0)
  tail.addColorStop(0, '#43d99600')
  tail.addColorStop(0.6, '#50cf9322')
  tail.addColorStop(1, '#98ffbe55')
  function drawSky(img, phase) {
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, canvasWidth, canvasHeight)
    glow(214, 135, 196, '#1133423a')
    glow(411, 5, 176, '#51285845')
    space.globalCompositeOperation = 'source-over'
    space.clearRect(0, 0, canvasWidth, canvasHeight)
    space.drawImage(
      img,
      centerX - 520 * scale,
      centerY - 292 * scale,
      1040 * scale,
      584 * scale,
    )
    space.globalCompositeOperation = 'destination-in'
    space.fillStyle = blend
    space.fillRect(0, 0, canvasWidth, canvasHeight)
    ctx.drawImage(bg, 0, 0, canvasWidth, canvasHeight)
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    for (const { x, y, r, phaseOffset, brightness, cycles } of stars) {
      const alpha =
        brightness *
        (0.73 + 0.27 * Math.sin((phaseOffset + phase * cycles) * TAU)) *
        (1 - smooth((x - 287) / 210))
      if (alpha < 0.03) continue
      ctx.globalAlpha = alpha
      if (r > 0.62)
        glow(x, y, 5 * r, phaseOffset > 0.5 ? '#a994fc50' : '#85bdff44')
      ctx.beginPath()
      ctx.arc(x, y, r, 0, TAU)
      ctx.fillStyle = phaseOffset > 0.5 ? '#efeaff' : '#b8dbff'
      ctx.fill()
    }
    ctx.restore()
  }

  function drawRibbon(phase) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, canvasWidth, canvasHeight)
    ctx.moveTo(centerX + rim, centerY)
    ctx.arc(centerX, centerY, rim, 0, TAU)
    ctx.clip('evenodd')
    ctx.lineWidth = 0.5
    ctx.strokeStyle = tail
    for (let j = 0; j < 28; j++) {
      const d = (j - 13.5) * 0.253
      ctx.beginPath()
      for (let x = 304; x <= centerX; x += 2) ctx.lineTo(...curve(x, d))
      ctx.stroke()
    }
    // Start near the middle of the year so the newest weeks are visible on the first frame.
    for (const { row, col, level, noise, offset } of days) {
      const x = ((col + 30 + weeks * phase) * pitch) % width
      if (x >= centerX) continue
      const lift = 1 - smooth(x / 188),
        infall = smooth((x - 343) / 213)
      const flicker = Math.sin(TAU * (phase * 2 + noise))
      const lane =
        row + lift ** 2 * (noise * 3 + 0.23 * flicker) + noise * infall * 0.78
      const pos = x + offset * (lift * 9 + infall * 6)
      const [cx, cy] = curve(pos, lane)
      const radius = Math.hypot(cx - centerX, cy - centerY)
      const visibility = smooth(x / 86) * smooth((radius - rim + 2) / 15)
      if (!visibility) continue
      const strength = smooth((pos - 405) / 157)
      const size = 5 * (1 - lift * 0.55)
      const angle = lift * noise * 1.3
      const cos = Math.cos(angle),
        sin = Math.sin(angle)
      const alpha =
        visibility *
        (level ? 0.88 + 0.12 * smooth(level / 3) : 0.52 * (1 - strength))
      if (level >= 3) {
        ctx.globalAlpha = visibility * (0.55 + 0.3 * strength)
        glow(cx, cy, 14, level === 4 ? '#66ff9c5a' : '#45ff8840')
      }
      ctx.beginPath()
      for (const [u, v] of corners) {
        const sx = (u * cos - v * sin) * size * (1 + 0.35 * strength)
        const dy = ((u * sin + v * cos) * size) / pitch
        ctx.lineTo(...curve(pos + sx, lane + dy))
      }
      ctx.closePath()
      ctx.fillStyle = palette[level]
      ctx.globalAlpha = alpha
      ctx.fill()
      if (level) {
        ctx.globalAlpha = alpha * strength * 0.88
        ctx.fillStyle = '#99ffc4'
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }
    ctx.globalCompositeOperation = 'lighter'
    for (let j = 0; j < 90; j++) {
      const p = (j * 0.61803398875 + phase * (4 + 2 * (j % 2))) % 1
      const d = 4.3 * Math.sin(j * 534)
      const x = 270 + 300 * p ** 1.4
      const [cx, cy] = curve(x, d),
        [dx, dy] = curve(x + 1, d)
      ctx.save()
      ctx.translate(cx, cy + Math.sin(j * 32) * 5)
      ctx.rotate(Math.atan2(dy - cy, dx - cx))
      ctx.globalAlpha = Math.sin(p * Math.PI) ** 2 * (0.34 + 0.34 * (j % 2))
      ctx.fillStyle = j % 4 ? '#61f69c' : '#f8fff2'
      ctx.fillRect(0, 0, 0.9 + 13 * p ** 3, 0.6)
      ctx.restore()
    }
    ctx.restore()
  }

  window.draw = async (n, url) => {
    const img = new Image()
    img.src = url
    await img.decode()
    const phase = (n % count) / count
    drawSky(img, phase)
    drawRibbon(phase)
    return canvas.toDataURL()
  }
}
