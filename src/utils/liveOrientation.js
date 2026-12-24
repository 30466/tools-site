// A sideways phone capture can be encoded as portrait. Only rotate automatically
// when a narrow white home indicator is visible in a black side margin.
export function phoneRotation(video) {
  if (!video.videoWidth || video.videoWidth >= video.videoHeight) return 0
  const canvas = document.createElement('canvas')
  canvas.width = 240
  canvas.height = 360
  const ctx = canvas.getContext('2d')
  if (!ctx) return 0
  ctx.drawImage(video, 0, 0, 240, 360)
  const pixels = ctx.getImageData(0, 0, 240, 360).data
  const value = (x, y) => pixels[4 * (240 * y + x) + 1]
  for (const side of [-1, 1]) {
    for (let offset = 3; offset < 19; offset++) {
      const x = side < 0 ? offset : 239 - offset
      let bright = 0
      let black = 0
      for (let y = 0; y < 360; y++) {
        if (y >= 140 && y < 220 && value(x, y) > 140) bright++
        if (value(x - 3, y) < 32 && value(x + 3, y) < 32 &&
            (Math.abs(y - 180) < 85 || value(x, y) < 32)) black++
      }
      if (bright >= 72 && black > 330) return side * 90
    }
  }
  return 0
}
