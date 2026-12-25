type CameraFrame = {
  buffer: Uint8Array
  width: number
  height: number
  stride: number
  pixelFormat: number
}

const maxPreviewWidth = 320
const maxSourcePixels = 16_000_000

function clamp(value: number) {
  return Math.max(0, Math.min(255, value))
}

function yuvToRgb(y: number, u: number, v: number): [number, number, number] {
  const c = Math.max(0, y - 16)
  const d = u - 128
  const e = v - 128
  return [
    clamp((298 * c + 409 * e + 128) >> 8),
    clamp((298 * c - 100 * d - 208 * e + 128) >> 8),
    clamp((298 * c + 516 * d + 128) >> 8),
  ]
}

function rgbAt(buffer: Buffer, frame: CameraFrame, x: number, y: number): [number, number, number] {
  const row = y * frame.stride
  if (frame.pixelFormat === 0 || frame.pixelFormat === 1) {
    const offset = row + x * 3
    const first = buffer[offset]
    const green = buffer[offset + 1]
    const third = buffer[offset + 2]
    return frame.pixelFormat === 0 ? [first, green, third] : [third, green, first]
  }
  if (frame.pixelFormat === 2 || frame.pixelFormat === 3) {
    const offset = row + x * 4
    const first = buffer[offset]
    const green = buffer[offset + 1]
    const third = buffer[offset + 2]
    return frame.pixelFormat === 2 ? [first, green, third] : [third, green, first]
  }
  if (frame.pixelFormat === 4 || frame.pixelFormat === 5) {
    const yValue = buffer[row + x]
    const chroma = frame.stride * frame.height + Math.floor(y / 2) * frame.stride + Math.floor(x / 2) * 2
    const first = buffer[chroma]
    const second = buffer[chroma + 1]
    return frame.pixelFormat === 4
      ? yuvToRgb(yValue, first, second)
      : yuvToRgb(yValue, second, first)
  }
  const pair = row + Math.floor(x / 2) * 4
  const yValue = buffer[pair + (x % 2 === 0 ? 0 : 2)]
  return yuvToRgb(yValue, buffer[pair + 1], buffer[pair + 3])
}

/** Downscales a transient SDK video frame and encodes a browser-displayable BMP preview. */
export function encodeCameraPreviewBmp(frame: CameraFrame): Buffer {
  const { width, height, stride, pixelFormat } = frame
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width * height > maxSourcePixels) {
    throw new Error('Invalid camera preview dimensions.')
  }
  if (!Number.isInteger(stride) || stride < 1) throw new Error('Invalid camera preview stride.')
  if (![0, 1, 2, 3, 4, 5, 6].includes(pixelFormat)) throw new Error('Unsupported camera preview format.')

  const bytesPerRow = pixelFormat === 0 || pixelFormat === 1
    ? width * 3
    : pixelFormat === 2 || pixelFormat === 3
      ? width * 4
      : pixelFormat === 4 || pixelFormat === 5
        ? width
        : Math.ceil(width / 2) * 4
  if (stride < bytesPerRow) throw new Error('Camera preview stride is too small for the frame format.')
  const requiredBytes = pixelFormat === 4 || pixelFormat === 5
    ? stride * height + stride * Math.ceil(height / 2)
    : stride * height
  if (frame.buffer.byteLength < requiredBytes) throw new Error('Camera preview frame is incomplete.')

  const source = Buffer.isBuffer(frame.buffer)
    ? frame.buffer
    : Buffer.from(frame.buffer.buffer, frame.buffer.byteOffset, frame.buffer.byteLength)
  const scale = Math.min(1, maxPreviewWidth / width)
  const outputWidth = Math.max(1, Math.round(width * scale))
  const outputHeight = Math.max(1, Math.round(height * scale))
  const rowBytes = Math.ceil(outputWidth * 3 / 4) * 4
  const pixelBytes = rowBytes * outputHeight
  const imageOffset = 54
  const bmp = Buffer.alloc(imageOffset + pixelBytes)

  bmp.write('BM', 0, 2, 'ascii')
  bmp.writeUInt32LE(bmp.length, 2)
  bmp.writeUInt32LE(imageOffset, 10)
  bmp.writeUInt32LE(40, 14)
  bmp.writeInt32LE(outputWidth, 18)
  bmp.writeInt32LE(outputHeight, 22)
  bmp.writeUInt16LE(1, 26)
  bmp.writeUInt16LE(24, 28)
  bmp.writeUInt32LE(pixelBytes, 34)
  bmp.writeInt32LE(2835, 38)
  bmp.writeInt32LE(2835, 42)

  for (let outputY = 0; outputY < outputHeight; outputY += 1) {
    const sourceY = height - 1 - Math.floor(outputY * height / outputHeight)
    const rowOffset = imageOffset + outputY * rowBytes
    for (let outputX = 0; outputX < outputWidth; outputX += 1) {
      const sourceX = Math.floor(outputX * width / outputWidth)
      const [red, green, blue] = rgbAt(source, frame, sourceX, sourceY)
      const pixelOffset = rowOffset + outputX * 3
      bmp[pixelOffset] = blue
      bmp[pixelOffset + 1] = green
      bmp[pixelOffset + 2] = red
    }
  }
  return bmp
}