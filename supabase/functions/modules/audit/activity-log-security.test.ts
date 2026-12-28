const migrationUrl = new URL(
  "../../../migrations/mainstream/20261228000003_restrict_activity_log_inserts.sql",
  import.meta.url,
);

let migration = "";

try {
  migration = await Deno.readTextFile(migrationUrl);
} catch {
  migration = "";
}

Deno.test("activity log inserts are limited to staff and the caller identity", () => {
  const requiredStatements = [
    'DROP POLICY IF EXISTS "Authenticated users can insert logs" ON public.activity_logs',
    'CREATE POLICY "Admin and moderator users can insert own activity logs"',
    "ON public.activity_logs FOR INSERT TO authenticated",
    "public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'moderator')",
    "user_id IS NULL OR user_id = auth.uid()",
    "user_email IS NULL OR user_email = auth.jwt() ->> 'email'",
  ];

  for (const statement of requiredStatements) {
    if (!migration.includes(statement)) {
      throw new Error(`Activity log security migration is missing: ${statement}`);
    }
  }
});
