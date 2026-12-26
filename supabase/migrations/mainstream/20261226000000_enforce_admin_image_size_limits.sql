-- Migration: Enforce 3KB server-side size limit for compressed admin images
-- Date: 2026-12-26
--
-- Keeps client-compressed uploads (gallery, events, ministries, pastors, etc.)
-- strictly bounded to 3KB (3072 bytes) at the Supabase Storage layer while
-- allowing GCash QR codes (giving/*) and logos (logos/*) up to 5MB, and adds
-- MIME type allowlist enforcement to church-images alongside gallery.

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Bucket-level limits
-- ─────────────────────────────────────────────────────────────────────────────
UPDATE storage.buckets
SET
  file_size_limit = 3072,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
WHERE id = 'gallery';

UPDATE storage.buckets
SET
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
WHERE id = 'church-images';

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. gallery bucket: enforce <= 3KB on INSERT and UPDATE
-- ─────────────────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Admins and Moderators can upload to gallery bucket" ON storage.objects;

CREATE POLICY "Admins and Moderators can upload to gallery bucket"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'gallery'
    AND (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'moderator'))
    AND metadata->>'mimetype' IN ('image/jpeg', 'image/png', 'image/webp', 'image/gif')
    AND (metadata->>'size') ~ '^\d+$'
    AND (metadata->>'size')::bigint <= 3072
  );

DROP POLICY IF EXISTS "Admins and Moderators can update gallery bucket" ON storage.objects;

CREATE POLICY "Admins and Moderators can update gallery bucket"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'gallery'
    AND (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'moderator'))
  )
  WITH CHECK (
    bucket_id = 'gallery'
    AND (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'moderator'))
    AND metadata->>'mimetype' IN ('image/jpeg', 'image/png', 'image/webp', 'image/gif')
    AND (metadata->>'size') ~ '^\d+$'
    AND (metadata->>'size')::bigint <= 3072
  );

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. church-images bucket: enforce <= 3KB except giving/* and logos/* (<= 5MB)
-- ─────────────────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "Admins and Moderators can upload church images" ON storage.objects;

CREATE POLICY "Admins and Moderators can upload church images"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'church-images'
    AND (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'moderator'))
    AND metadata->>'mimetype' IN ('image/jpeg', 'image/png', 'image/webp', 'image/gif')
    AND name NOT LIKE '%..%'
    AND (metadata->>'size') ~ '^\d+$'
    AND (
      (
        position('/' IN name) > 0
        AND split_part(name, '/', 1) IN ('giving', 'logos')
        AND (metadata->>'size')::bigint <= 5242880
      )
      OR (metadata->>'size')::bigint <= 3072
    )
  );

DROP POLICY IF EXISTS "Admins and Moderators can update church images" ON storage.objects;

CREATE POLICY "Admins and Moderators can update church images"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'church-images'
    AND (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'moderator'))
  )
  WITH CHECK (
    bucket_id = 'church-images'
    AND (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'moderator'))
    AND metadata->>'mimetype' IN ('image/jpeg', 'image/png', 'image/webp', 'image/gif')
    AND name NOT LIKE '%..%'
    AND (metadata->>'size') ~ '^\d+$'
    AND (
      (
        position('/' IN name) > 0
        AND split_part(name, '/', 1) IN ('giving', 'logos')
        AND (metadata->>'size')::bigint <= 5242880
      )
      OR (metadata->>'size')::bigint <= 3072
    )
  );
