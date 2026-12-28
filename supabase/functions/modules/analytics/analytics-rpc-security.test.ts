const migrationUrl = new URL(
  "../../../migrations/mainstream/20261228000000_secure_analytics_rpcs.sql",
  import.meta.url,
);

let migration = "";

try {
  migration = await Deno.readTextFile(migrationUrl);
} catch {
  migration = "";
}

Deno.test("analytics read RPCs preserve caller RLS and admin access", () => {
  const requiredStatements = [
    "ALTER FUNCTION public.get_analytics_summary(INTEGER) SECURITY INVOKER",
    "ALTER FUNCTION public.get_analytics_overview(INTEGER, INTEGER) SECURITY INVOKER",
    "REVOKE EXECUTE ON FUNCTION public.get_analytics_summary(INTEGER) FROM PUBLIC, anon",
    "REVOKE EXECUTE ON FUNCTION public.get_analytics_overview(INTEGER, INTEGER) FROM PUBLIC, anon",
    "GRANT EXECUTE ON FUNCTION public.get_analytics_summary(INTEGER) TO authenticated",
    "GRANT EXECUTE ON FUNCTION public.get_analytics_overview(INTEGER, INTEGER) TO authenticated",
    "CREATE POLICY \"Admins and moderators can read analytics counters\"",
    "ON public.analytics_counter_shards FOR SELECT TO authenticated",
    "public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'moderator')",
  ];

  for (const statement of requiredStatements) {
    if (!migration.includes(statement)) {
      throw new Error(`Analytics security migration is missing: ${statement}`);
    }
  }
});
