import { describe, expect, it } from 'vitest'
import { encodeCameraPreviewBmp } from './cameraPreview'

describe('temporary camera preview encoding', () => {
  it('encodes RGB frames as browser-displayable, bottom-up BMP images', () => {
    const bmp = encodeCameraPreviewBmp({
      buffer: Buffer.from([255, 0, 0, 0, 255, 0]),
      width: 2,
      height: 1,
      stride: 6,
      pixelFormat: 0,
    })

    expect(bmp.subarray(0, 2).toString('ascii')).toBe('BM')
    expect(bmp.readInt32LE(18)).toBe(2)
    expect(bmp.readInt32LE(22)).toBe(1)
    expect([...bmp.subarray(54, 62)]).toEqual([0, 0, 255, 0, 255, 0, 0, 0])
  })

  it('converts NV12 grayscale frames and downsizes wide camera frames', () => {
    const gray = encodeCameraPreviewBmp({
      buffer: Buffer.from([16, 16, 16, 16, 128, 128]),
      width: 2,
      height: 2,
      stride: 2,
      pixelFormat: 4,
    })
    expect([...gray.subarray(54)]).toEqual(Array(16).fill(0))

    const wide = encodeCameraPreviewBmp({
      buffer: Buffer.alloc(640 * 2 * 3),
      width: 640,
      height: 2,
      stride: 640 * 3,
      pixelFormat: 0,
    })
    expect(wide.readInt32LE(18)).toBe(320)
    expect(wide.readInt32LE(22)).toBe(1)
  })

  it('rejects invalid formats and incomplete frames', () => {
    expect(() => encodeCameraPreviewBmp({ buffer: Buffer.alloc(3), width: 1, height: 1, stride: 3, pixelFormat: 7 })).toThrow('Unsupported camera preview format')
    expect(() => encodeCameraPreviewBmp({ buffer: Buffer.alloc(2), width: 1, height: 1, stride: 3, pixelFormat: 0 })).toThrow('incomplete')
  })
})