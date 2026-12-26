import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildCompressedFileName,
  calculateFitDimensions,
  compressImageToTargetSize,
  MAX_COMPRESSED_IMAGE_BYTES,
  MIN_COMPRESSED_IMAGE_BYTES,
} from "./image-compression.ts";

test("uses 1KB-3KB compression bounds", () => {
  assert.equal(MIN_COMPRESSED_IMAGE_BYTES, 1024);
  assert.equal(MAX_COMPRESSED_IMAGE_BYTES, 3072);
});

test("calculateFitDimensions preserves aspect ratio without upscaling", () => {
  assert.deepEqual(calculateFitDimensions(1600, 900, 320), {
    width: 320,
    height: 180,
  });
  assert.deepEqual(calculateFitDimensions(900, 1600, 320), {
    width: 180,
    height: 320,
  });
  assert.deepEqual(calculateFitDimensions(200, 150, 320), {
    width: 200,
    height: 150,
  });
  assert.throws(() => calculateFitDimensions(0, 100, 320));
});

test("buildCompressedFileName normalizes extension for compressed mime types", () => {
  assert.equal(
    buildCompressedFileName("sunday-service.png", "image/webp"),
    "sunday-service.webp",
  );
  assert.equal(
    buildCompressedFileName("pastor.portrait.jpeg", "image/jpeg"),
    "pastor.portrait.jpg",
  );
  assert.equal(
    buildCompressedFileName("photo", "image/webp"),
    "photo.webp",
  );
});

test("compressImageToTargetSize rejects non-image files", async () => {
  const textFile = new File(["hello"], "notes.txt", { type: "text/plain" });
  await assert.rejects(
    () => compressImageToTargetSize(textFile),
    /Please select an image file/,
  );
});
