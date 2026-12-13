const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder()

export function utf8ToBytes(value: string): Uint8Array {
  return textEncoder.encode(value)
}

export function bytesToUtf8(bytes: Uint8Array): string {
  return textDecoder.decode(bytes)
}

/** Copies `bytes` into a fresh `ArrayBuffer`-backed array, the shape WebCrypto `BufferSource` wants. */
export function toArrayBufferBytes(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(bytes.byteLength)

  copy.set(bytes)

  return copy
}
