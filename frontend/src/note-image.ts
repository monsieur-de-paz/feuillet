import { imageSource } from "./MediaLightbox";

const raster = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"];
export const noteImageFormats = raster.join(",");
const inlineRaster = /^data:image\/(?:png|webp);base64,[a-z\d+/]+=*$/i;

export function noteImageSource(value: unknown) {
  if (typeof value !== "string" || !value.trim()) return "";
  return inlineRaster.test(value) ? value : imageSource(value);
}

export async function prepareNoteImage(file: File): Promise<string> {
  if (!raster.includes(file.type)) throw new Error("Choisis une image JPEG, PNG, WebP, AVIF ou GIF.");
  if (file.size > 12 * 1024 * 1024) throw new Error("Choisis une image de 12 Mo maximum.");
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 48_000_000) {
      throw new Error("Les dimensions de cette image sont trop grandes.");
    }
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Ce navigateur ne peut pas traiter l’image.");
    const scale = Math.min(1, 1440 / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/webp", 0.83));
    if (!blob) throw new Error("Impossible de préparer cette image.");
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("Impossible de lire l’image préparée."));
      reader.readAsDataURL(blob);
    });
    if (!inlineRaster.test(data)) throw new Error("Impossible de convertir cette image.");
    return data;
  } finally {
    URL.revokeObjectURL(url);
  }
}
