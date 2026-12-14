const MAX_SIDE = 1600
const MAX_BYTES = 5 * 1024 * 1024

/**
 * Shrink a photo in the browser before upload: faster on mobile data, and the
 * canvas re-encode also drops EXIF (GPS) data. The server re-checks everything.
 */
export async function prepareImage(file: File): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) && !/\.(jpe?g|png|webp)$/i.test(file.name)) {
    throw new Error('Please choose a JPEG, PNG or WebP photo.')
  }
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new Error("Couldn't read this photo. Try a different one.")
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()

  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.85))
  if (!blob) throw new Error("Couldn't process this photo.")
  if (blob.size > MAX_BYTES) throw new Error('The photo is larger than 5 MB.')
  return blob
}
