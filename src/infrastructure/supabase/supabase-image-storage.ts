import type { ImageStorage } from "@/application/ports/image-storage";
import { MAX_IMAGE_BYTES, extensionFor, imageFileProblem } from "@/domain/image/image";
import { supabase } from "./supabase-client";
import { raise } from "./supabase-errors";

export const IMAGE_BUCKET = "product-images";

export function createSupabaseImageStorage(): ImageStorage {
  return {
    async upload(file) {
      const problem = imageFileProblem(file, MAX_IMAGE_BYTES);
      if (problem) throw new Error(problem);
      const path = `${crypto.randomUUID()}.${extensionFor(file.type)}`;
      const bucket = supabase().storage.from(IMAGE_BUCKET);
      const { error } = await bucket.upload(path, file, {
        contentType: file.type,
        cacheControl: "31536000",
        upsert: false,
      });
      raise(error);
      return bucket.getPublicUrl(path).data.publicUrl;
    },
  };
}
