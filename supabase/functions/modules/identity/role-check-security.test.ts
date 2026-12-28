const migrationUrl = new URL(
  "../../../migrations/mainstream/20261228000002_limit_role_check_scope.sql",
  import.meta.url,
);

let migration = "";

try {
  migration = await Deno.readTextFile(migrationUrl);
} catch {
  migration = "";
}

Deno.test("role checks cannot inspect another user's roles", () => {
  const requiredStatements = [
    "CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)",
    "WHERE user_id = auth.uid()",
    "AND user_id = _user_id",
    "REVOKE EXECUTE ON FUNCTION public.has_role(UUID, public.app_role) FROM PUBLIC, anon",
    "GRANT EXECUTE ON FUNCTION public.has_role(UUID, public.app_role) TO authenticated",
  ];

  for (const statement of requiredStatements) {
    if (!migration.includes(statement)) {
      throw new Error(`Role check security migration is missing: ${statement}`);
    }
  }
});
