/** LIVO ECO: optimize newly uploaded JPEGs only; never modifies stored files. */
export async function optimizeRoomPhoto(original: File): Promise<File> {
  if (original.type !== "image/jpeg" || original.size < 150 * 1024) return original;
  let bitmap: ImageBitmap | undefined;
  let canvas: HTMLCanvasElement | undefined;
  try {
    if (typeof createImageBitmap !== "function" || typeof document === "undefined") return original;
    bitmap = await createImageBitmap(original, { imageOrientation: "from-image" });
    if (!bitmap.width || !bitmap.height) return original;
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) return original;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const output = await new Promise<Blob | null>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Image encoding timed out")), 12000);
      try {
        canvas!.toBlob(blob => { clearTimeout(timeout); resolve(blob); }, "image/webp", 0.82);
      } catch (error) { clearTimeout(timeout); reject(error); }
    });
    // Some browsers silently return PNG for unsupported encoders. Keep original in that case.
    if (!output || output.type !== "image/webp" || !output.size || output.size >= original.size * 0.9) return original;
    return new File([output], original.name.replace(/\.[^.]+$/, "") + ".webp", {
      type: "image/webp", lastModified: original.lastModified,
    });
  } catch {
    return original;
  } finally {
    bitmap?.close();
    if (canvas) { canvas.width = 0; canvas.height = 0; }
  }
}
