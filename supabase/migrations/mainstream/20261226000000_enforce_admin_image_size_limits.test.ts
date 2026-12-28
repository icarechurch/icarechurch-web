const migrationUrl = new URL(
  "../20261226000000_enforce_admin_image_size_limits.sql",
  import.meta.url,
);

Deno.test("enforces 3KB storage limit on gallery and non-QR/logo church-images", async () => {
  const sql = await Deno.readTextFile(migrationUrl);
  const normalized = sql.toLowerCase();

  for (
    const expected of [
      "file_size_limit = 3072",
      "where id = 'gallery'",
      "file_size_limit = 5242880",
      "where id = 'church-images'",
      "bucket_id = 'gallery'",
      "bucket_id = 'church-images'",
      "(metadata->>'size')::bigint <= 3072",
      "split_part(name, '/', 1) in ('giving', 'logos')",
      "(metadata->>'size')::bigint <= 5242880",
      "metadata->>'mimetype' in ('image/jpeg', 'image/png', 'image/webp', 'image/gif')",
    ]
  ) {
    if (!normalized.includes(expected)) {
      throw new Error(`Migration is missing expected fragment: ${expected}`);
    }
  }
});
