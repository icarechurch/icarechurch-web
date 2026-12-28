const migrationUrl = new URL(
  "../../../migrations/mainstream/20261228000001_restrict_analytics_counter_rpc.sql",
  import.meta.url,
);

let migration = "";

try {
  migration = await Deno.readTextFile(migrationUrl);
} catch {
  migration = "";
}

Deno.test("analytics counter RPC is unavailable to client roles", () => {
  const revokeStatement =
    "REVOKE EXECUTE ON FUNCTION public.increment_analytics_counter(TEXT, TEXT) FROM PUBLIC, anon, authenticated";

  if (!migration.includes(revokeStatement)) {
    throw new Error("Analytics counter RPC remains executable by client roles");
  }

  const clientGrantPattern =
    /GRANT\s+EXECUTE\s+ON\s+FUNCTION\s+public\.increment_analytics_counter\(TEXT,\s*TEXT\)\s+TO\s+(?:PUBLIC|anon|authenticated)/i;

  if (clientGrantPattern.test(migration)) {
    throw new Error("Analytics counter RPC must not be granted to client roles");
  }
});
