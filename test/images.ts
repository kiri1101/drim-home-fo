import { crc32, deflateSync } from 'node:zlib'

const CELL = 50

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data])
  const size = Buffer.alloc(4)
  size.writeUInt32BE(data.length)
  const sum = Buffer.alloc(4)
  sum.writeUInt32BE(crc32(body))
  return Buffer.concat([size, body, sum])
}

function numbers(seed: number): () => number {
  let state = seed * 2_654_435_761 >>> 0
  return () => {
    state = (Math.imul(state ^ state >>> 15, 2_246_822_519) + 1_013_904_223) >>> 0
    return state >>> 24
  }
}

export function makePhoto(seed: number, width = 1000, height = 750, sharp = true): Buffer {
  const next = numbers(seed)
  const columns = Math.ceil(width / CELL)
  const cells = Array.from({ length: columns * Math.ceil(height / CELL) }, () => sharp ? [next(), next(), next()] : [128, 128, 128])
  const rows = Buffer.alloc((width * 3 + 1) * height)
  for (let y = 0, at = 0; y < height; y++) {
    at++
    for (let x = 0; x < width; x++) {
      for (const value of cells[Math.floor(y / CELL) * columns + Math.floor(x / CELL)]!) {
        rows[at++] = value
      }
    }
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([8, 2, 0, 0, 0], 8)
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))])
}
