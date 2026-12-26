const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

function hasPngOrJpegMagicBytes(bytes: Uint8Array): boolean {
  const isPng =
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a;
  const isJpeg =
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff;
  return isPng || isJpeg;
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Could not read image file."));
    };
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.readAsDataURL(file);
  });
}

function decodeImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(
        new Error(
          "Could not decode image file. Please select a valid PNG, JPEG, or WebP screenshot."
        )
      );
    img.src = src;
  });
}

/**
 * Validates file size (<= 10 MB, no minimum) and inspects ACTUAL magic bytes
 * (not just filename extension). If the file is WebP/AVIF/GIF/BMP or has a
 * mismatched extension, re-encodes it via <canvas> into real PNG or JPEG bytes.
 */
export async function normalizeImageForUpload(
  file: File
): Promise<{ name: string; dataUrl: string }> {
  if (file.type && !file.type.startsWith("image/")) {
    throw new Error("Please select an image file (PNG, JPEG, or WebP).");
  }
  if (file.size === 0) {
    throw new Error("The selected image file is empty.");
  }
  if (file.size > MAX_IMAGE_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    throw new Error(`Image is ${sizeMb} MB — must not exceed 10 MB.`);
  }

  const headBuf = await file.slice(0, 12).arrayBuffer();
  const headBytes = new Uint8Array(headBuf);
  const rawDataUrl = await readAsDataUrl(file);

  // Only pass through untouched when the ACTUAL file bytes are PNG or JPEG
  if (hasPngOrJpegMagicBytes(headBytes)) {
    const isPng = headBytes[0] === 0x89;
    const realMime = isPng ? "image/png" : "image/jpeg";
    const base64Part = rawDataUrl.split(",")[1] ?? "";
    const normalizedDataUrl = `data:${realMime};base64,${base64Part}`;
    return { name: file.name, dataUrl: normalizedDataUrl };
  }

  // Otherwise (e.g., WebP/AVIF/BMP/GIF saved with .jpg or .png extension), convert via <canvas>
  const img = await decodeImage(rawDataUrl);
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not process image in browser. Please upload a PNG or JPEG.");
  }
  ctx.drawImage(img, 0, 0);

  let outDataUrl = canvas.toDataURL("image/png");
  let ext = ".png";
  if ((outDataUrl.length * 3) / 4 > MAX_IMAGE_BYTES) {
    outDataUrl = canvas.toDataURL("image/jpeg", 0.88);
    ext = ".jpg";
  }
  if ((outDataUrl.length * 3) / 4 > MAX_IMAGE_BYTES) {
    outDataUrl = canvas.toDataURL("image/jpeg", 0.7);
    ext = ".jpg";
  }
  const baseName = file.name.replace(/\.[^.]+$/, "") || "screenshot";
  return { name: `${baseName}${ext}`, dataUrl: outDataUrl };
}
