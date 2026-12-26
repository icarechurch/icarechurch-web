import { supabase } from "@/infrastructure/supabase/client";
import { compressImageToTargetSize } from "@/shared/lib/image-compression";

const UNCOMPRESSED_IMAGE_FOLDERS = new Set(["giving", "logos"]);

export type UploadImageParams = {
  file: File;
  bucket: string;
  folder?: string;
  compress?: boolean;
};

export type UploadImageResult = {
  publicUrl: string;
  fileName: string;
};

export const storageService = {
  async uploadImage(params: UploadImageParams): Promise<UploadImageResult> {
    const shouldCompress =
      params.compress ?? !UNCOMPRESSED_IMAGE_FOLDERS.has(params.folder ?? "");
    const fileToUpload = shouldCompress
      ? await compressImageToTargetSize(params.file)
      : params.file;

    const fileExt = fileToUpload.name.split(".").pop() || "webp";
    const fileName = params.folder
      ? `${params.folder}/${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`
      : `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;

    const { error: uploadError } = await supabase.storage
      .from(params.bucket)
      .upload(fileName, fileToUpload, {
        contentType: fileToUpload.type || undefined,
      });

    if (uploadError) {
      throw uploadError;
    }

    const {
      data: { publicUrl },
    } = supabase.storage.from(params.bucket).getPublicUrl(fileName);

    return { publicUrl, fileName };
  },

  async deleteFile(bucket: string, fileName: string): Promise<void> {
    const { error } = await supabase.storage.from(bucket).remove([fileName]);

    if (error) {
      throw error;
    }
  },

  getPublicUrl(bucket: string, fileName: string): string {
    const {
      data: { publicUrl },
    } = supabase.storage.from(bucket).getPublicUrl(fileName);
    return publicUrl;
  },
};
