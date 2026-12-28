-- The counter mutator is called only by the analytics trigger function.
-- Keep direct PostgREST callers from forging aggregate analytics totals.
REVOKE EXECUTE ON FUNCTION public.increment_analytics_counter(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
