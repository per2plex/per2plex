import assert from 'node:assert/strict'

/** Leave room below the GitHub image proxy limit for both themes. */
export const maxBytes = 4_800_000

/** Reject truncated WebPs, still images and animations that drift from the expected loop. */
export function verifyAnimation(bytes, loop, limit = maxBytes) {
  assert(
    bytes.length <= limit,
    `WebP uses ${bytes.length} bytes. Reduce the encoder quality below the ${limit} byte budget.`,
  )
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF')
  assert.equal(bytes.toString('ascii', 8, 12), 'WEBP')
  assert.equal(bytes.readUInt32LE(4) + 8, bytes.length)
  let frames = 0,
    duration = 0,
    repeats
  for (let offset = 12; offset < bytes.length; ) {
    const length = bytes.readUInt32LE(offset + 4)
    const kind = bytes.toString('ascii', offset, offset + 4)
    assert(
      offset + 8 + length <= bytes.length,
      'Truncated WebP chunk. Run the encoder again.',
    )
    if (kind === 'ANIM') repeats = bytes.readUInt16LE(offset + 12)
    if (kind === 'ANMF') {
      duration += bytes.readUIntLE(offset + 20, 3)
      frames++
    }
    offset += 8 + length + (length % 2)
  }
  assert.equal(repeats, 0)
  assert.equal(frames, loop.fps * loop.duration)
  assert(
    Math.abs(duration - loop.duration * 1000) < 5,
    `Unexpected loop duration ${duration} ms. Check the encoder frame rate.`,
  )
}
