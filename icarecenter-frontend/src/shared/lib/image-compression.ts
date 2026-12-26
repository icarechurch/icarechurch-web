export const MIN_COMPRESSED_IMAGE_BYTES = 1024;
export const MAX_COMPRESSED_IMAGE_BYTES = 3 * 1024;

const MAX_INITIAL_DIMENSION = 320;
const MIN_READABLE_DIMENSION = 16;
const MIN_FALLBACK_DIMENSION = 4;
const DIMENSION_SCALE_STEP = 0.75;
const MIN_READABLE_QUALITY = 0.2;
const MIN_FALLBACK_QUALITY = 0.05;
const MAX_QUALITY = 0.85;
const QUALITY_SEARCH_STEPS = 5;

type SupportedImageMimeType = "image/webp" | "image/jpeg";

export type CompressImageOptions = {
  maxBytes?: number;
};

export type ImageDimensions = {
  width: number;
  height: number;
};

/**
 * Computes aspect-ratio-preserving dimensions bounded by maxDimension without upscaling.
 */
export function calculateFitDimensions(
  naturalWidth: number,
  naturalHeight: number,
  maxDimension: number,
): ImageDimensions {
  if (naturalWidth <= 0 || naturalHeight <= 0 || maxDimension <= 0) {
    throw new Error("Image dimensions and maxDimension must be positive");
  }

  const longestSide = Math.max(naturalWidth, naturalHeight);
  if (longestSide <= maxDimension) {
    return {
      width: Math.max(1, Math.round(naturalWidth)),
      height: Math.max(1, Math.round(naturalHeight)),
    };
  }

  const scale = maxDimension / longestSide;
  return {
    width: Math.max(1, Math.round(naturalWidth * scale)),
    height: Math.max(1, Math.round(naturalHeight * scale)),
  };
}

/**
 * Replaces the file extension to match the compressed output MIME type.
 */
export function buildCompressedFileName(
  originalName: string,
  mimeType: string,
): string {
  const extension = mimeType === "image/jpeg" ? "jpg" : "webp";
  const lastDotIndex = originalName.lastIndexOf(".");
  const baseName =
    lastDotIndex > 0 ? originalName.slice(0, lastDotIndex) : originalName;
  return `${baseName || "image"}.${extension}`;
}

function loadImageElement(
  file: File,
): Promise<{ image: HTMLImageElement; cleanup: () => void }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();

    image.onload = () => {
      resolve({
        image,
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };

    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Unable to decode image file for compression"));
    };

    image.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: SupportedImageMimeType,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

async function encodeAtDimensions(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  dimensions: ImageDimensions,
  mimeType: SupportedImageMimeType,
  quality: number,
): Promise<{ blob: Blob; mimeType: SupportedImageMimeType } | null> {
  canvas.width = dimensions.width;
  canvas.height = dimensions.height;

  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Canvas 2D context is unavailable for image compression");
  }

  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.clearRect(0, 0, dimensions.width, dimensions.height);

  if (mimeType === "image/jpeg") {
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, dimensions.width, dimensions.height);
  }

  context.drawImage(image, 0, 0, dimensions.width, dimensions.height);

  const blob = await canvasToBlob(canvas, mimeType, quality);
  if (blob && blob.type === mimeType) {
    return { blob, mimeType };
  }

  if (mimeType === "image/webp") {
    return encodeAtDimensions(
      canvas,
      image,
      dimensions,
      "image/jpeg",
      quality,
    );
  }

  return null;
}

async function findHighestQualityWithinBudget(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  dimensions: ImageDimensions,
  preferredMimeType: SupportedImageMimeType,
  maxBytes: number,
): Promise<{ blob: Blob; mimeType: SupportedImageMimeType } | null> {
  const minProbe = await encodeAtDimensions(
    canvas,
    image,
    dimensions,
    preferredMimeType,
    MIN_READABLE_QUALITY,
  );

  if (!minProbe || minProbe.blob.size > maxBytes) {
    return null;
  }

  const activeMimeType = minProbe.mimeType;
  let bestResult = minProbe;
  let low = MIN_READABLE_QUALITY;
  let high = MAX_QUALITY;

  for (let step = 0; step < QUALITY_SEARCH_STEPS; step += 1) {
    const mid = (low + high) / 2;
    const candidate = await encodeAtDimensions(
      canvas,
      image,
      dimensions,
      activeMimeType,
      mid,
    );

    if (candidate && candidate.blob.size <= maxBytes) {
      bestResult = candidate;
      low = mid;
    } else {
      high = mid;
    }
  }

  return bestResult;
}

function nextSmallerDimension(currentMaxDim: number): number {
  return Math.min(
    currentMaxDim - 1,
    Math.floor(currentMaxDim * DIMENSION_SCALE_STEP),
  );
}

async function compressWithFallbackDimensions(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  naturalWidth: number,
  naturalHeight: number,
  maxBytes: number,
): Promise<Blob | null> {
  let maxDim = MIN_READABLE_DIMENSION;

  while (maxDim >= MIN_FALLBACK_DIMENSION) {
    const dimensions = calculateFitDimensions(
      naturalWidth,
      naturalHeight,
      maxDim,
    );
    const result = await encodeAtDimensions(
      canvas,
      image,
      dimensions,
      "image/webp",
      MIN_FALLBACK_QUALITY,
    );

    if (result && result.blob.size <= maxBytes) {
      return result.blob;
    }

    maxDim -= 2;
  }

  return null;
}

/**
 * Compresses an admin-uploaded image aggressively so it fits within 1-3 KB before upload.
 */
export async function compressImageToTargetSize(
  file: File,
  options?: CompressImageOptions,
): Promise<File> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select an image file");
  }

  const maxBytes = options?.maxBytes ?? MAX_COMPRESSED_IMAGE_BYTES;

  if (file.type === "image/svg+xml" && file.size <= maxBytes) {
    return file;
  }

  if (typeof document === "undefined") {
    throw new Error("Image compression is only supported in the browser");
  }

  const { image, cleanup } = await loadImageElement(file);

  try {
    const naturalWidth = image.naturalWidth || image.width;
    const naturalHeight = image.naturalHeight || image.height;
    const canvas = document.createElement("canvas");
    let currentMaxDim = Math.min(
      MAX_INITIAL_DIMENSION,
      Math.max(naturalWidth, naturalHeight),
    );
    let preferredMimeType: SupportedImageMimeType = "image/webp";
    let compressedBlob: Blob | null = null;

    while (currentMaxDim >= MIN_READABLE_DIMENSION) {
      const dimensions = calculateFitDimensions(
        naturalWidth,
        naturalHeight,
        currentMaxDim,
      );
      const candidate = await findHighestQualityWithinBudget(
        canvas,
        image,
        dimensions,
        preferredMimeType,
        maxBytes,
      );

      if (candidate) {
        preferredMimeType = candidate.mimeType;
        compressedBlob = candidate.blob;
        break;
      }

      currentMaxDim = nextSmallerDimension(currentMaxDim);
    }

    if (!compressedBlob) {
      compressedBlob = await compressWithFallbackDimensions(
        canvas,
        image,
        naturalWidth,
        naturalHeight,
        maxBytes,
      );
    }

    if (!compressedBlob || compressedBlob.size > maxBytes) {
      throw new Error("Unable to compress image to 1-3KB");
    }

    if (file.size <= maxBytes && compressedBlob.size >= file.size) {
      return file;
    }

    return new File(
      [compressedBlob],
      buildCompressedFileName(file.name, compressedBlob.type),
      {
        type: compressedBlob.type,
        lastModified: Date.now(),
      },
    );
  } finally {
    cleanup();
  }
}
