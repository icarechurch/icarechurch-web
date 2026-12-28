-- Stop ordinary authenticated users from poisoning the staff activity log.
DROP POLICY IF EXISTS "Authenticated users can insert logs" ON public.activity_logs;
DROP POLICY IF EXISTS "Admin and moderator users can insert own activity logs" ON public.activity_logs;

CREATE POLICY "Admin and moderator users can insert own activity logs"
  ON public.activity_logs FOR INSERT TO authenticated
  WITH CHECK (
    (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'moderator'))
    AND (user_id IS NULL OR user_id = auth.uid())
    AND (user_email IS NULL OR user_email = auth.jwt() ->> 'email')
  );
