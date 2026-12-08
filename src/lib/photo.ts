// Shrink a camera-roll photo in the browser before keeping/uploading it (target ≈ 200 KB or less).
const MAX_SIDE = 1280
const TARGET_BYTES = 200 * 1024

export async function compressPhoto(file: File): Promise<string> {
  const img = await loadImage(file)
  let side = MAX_SIDE
  let quality = 0.8
  for (let attempt = 0; attempt < 8; attempt++) {
    const scale = Math.min(1, side / Math.max(img.width, img.height))
    const w = Math.max(1, Math.round(img.width * scale))
    const h = Math.max(1, Math.round(img.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    canvas.getContext('2d')!.drawImage(img, 0, 0, w, h)
    const dataUrl = canvas.toDataURL('image/jpeg', quality)
    const bytes = Math.round((dataUrl.length - 'data:image/jpeg;base64,'.length) * 0.75)
    if (bytes <= TARGET_BYTES) return dataUrl
    if (quality > 0.55) quality -= 0.1
    else side = Math.round(side * 0.8)
  }
  throw new Error("That photo couldn't be shrunk enough. Try a different one.")
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error("That file doesn't look like a photo."))
    }
    img.src = url
  })
}
