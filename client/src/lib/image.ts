/**
 * Shrink a camera photo before upload: max 1280px on the long edge, JPEG ~0.65.
 * Typical phone photos go from 3–5 MB to about 100–200 KB, which saves the student's
 * data; the server reads them at Gemini's "medium" detail, which this size still fills.
 */
export async function compressImage(file: File, maxEdge = 1280, quality = 0.65): Promise<Blob> {
  const bitmap = await loadBitmap(file)
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height))
  const w = Math.round(bitmap.width * scale)
  const h = Math.round(bitmap.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(bitmap, 0, 0, w, h)
  if ('close' in bitmap) bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't process that photo. Please try another one."))), 'image/jpeg', quality),
  )
}

async function loadBitmap(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) {
    try {
      // Respect the phone's EXIF rotation.
      return await createImageBitmap(file, { imageOrientation: 'from-image' })
    } catch {
      /* fall back to <img> (e.g. older Android browsers) */
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return img
  } catch {
    throw new Error("Couldn't open that photo. Please take a new picture.")
  } finally {
    URL.revokeObjectURL(url)
  }
}
