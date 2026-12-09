/** Which image format a file really is, from its first bytes. Only PNG, JPEG and WebP count. */
export function imageKind(bytes: Uint8Array): { type: string; ext: string } | null {
  const at = (i: number) => bytes[i]
  if (bytes.length >= 8 && at(0) === 0x89 && at(1) === 0x50 && at(2) === 0x4e && at(3) === 0x47)
    return { type: 'image/png', ext: 'png' }
  if (bytes.length >= 3 && at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff)
    return { type: 'image/jpeg', ext: 'jpg' }
  if (
    bytes.length >= 12 &&
    at(0) === 0x52 && at(1) === 0x49 && at(2) === 0x46 && at(3) === 0x46 && // RIFF
    at(8) === 0x57 && at(9) === 0x45 && at(10) === 0x42 && at(11) === 0x50 // WEBP
  )
    return { type: 'image/webp', ext: 'webp' }
  return null
}
