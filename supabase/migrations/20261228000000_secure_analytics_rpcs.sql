-- Keep analytics RPC access behind caller RLS and authenticated role checks.

ALTER FUNCTION public.get_analytics_summary(INTEGER) SECURITY INVOKER;
ALTER FUNCTION public.get_analytics_overview(INTEGER, INTEGER) SECURITY INVOKER;

REVOKE EXECUTE ON FUNCTION public.get_analytics_summary(INTEGER) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_analytics_overview(INTEGER, INTEGER) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.get_analytics_summary(INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_analytics_overview(INTEGER, INTEGER) TO authenticated;

DROP POLICY IF EXISTS "Admins and moderators can read analytics counters"
  ON public.analytics_counter_shards;
CREATE POLICY "Admins and moderators can read analytics counters"
  ON public.analytics_counter_shards FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'moderator'));
