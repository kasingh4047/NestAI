/**
 * Prepares a room photo for upload: applies the camera's EXIF rotation, scales it down to at most
 * `maxSide` pixels and re-encodes it as JPEG. This keeps uploads small and drops photo metadata
 * (such as GPS location) before the file leaves the browser. The server validates it again.
 */
export async function prepareImageForUpload(file, maxSide = 1536) {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  const blob = await new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not process the photo."))), "image/jpeg", 0.9));
  return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
}
