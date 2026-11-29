// Re-encodes an image in its own format, so the file can be replaced at the
// same path and every saved link keeps working.
import sharp from "sharp";

export const QUALITY_LEVELS = { high: 85, medium: 75, low: 60 };
export const RESIZE_LIMIT = 2560;
// Smaller gains are not worth losing image quality for.
export const MIN_SAVING = 0.1;

const ENCODERS = {
  jpeg: (image, quality) => image.jpeg({ quality, mozjpeg: true }),
  png: (image, quality) =>
    image.png({ quality, compressionLevel: 9, palette: true }),
  webp: (image, quality) => image.webp({ quality }),
};

export class UnsupportedImageError extends Error {}

export async function compressImage(input, { quality, resize }) {
  let metadata;
  try {
    metadata = await sharp(input).metadata();
  } catch {
    throw new UnsupportedImageError("This file is not a readable image.");
  }

  const encode = ENCODERS[metadata.format];
  if (!encode) {
    throw new UnsupportedImageError(
      "Only JPEG, PNG and WebP images can be compressed."
    );
  }
  if (metadata.pages > 1) {
    throw new UnsupportedImageError("Animated images cannot be compressed.");
  }

  // rotate() applies the camera orientation before that tag is stripped.
  let image = sharp(input).rotate().keepIccProfile();
  if (resize) {
    image = image.resize({
      width: RESIZE_LIMIT,
      height: RESIZE_LIMIT,
      fit: "inside",
      withoutEnlargement: true,
    });
  }

  const { data, info } = await encode(image, QUALITY_LEVELS[quality]).toBuffer({
    resolveWithObject: true,
  });

  return {
    buffer: data,
    contentType: `image/${metadata.format}`,
    width: info.width,
    height: info.height,
    worthReplacing: data.length <= input.length * (1 - MIN_SAVING),
  };
}
