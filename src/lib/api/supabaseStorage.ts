import { getSupabaseBrowserClient } from "./supabaseClient";

function dataUrlToBlob(dataUrl: string): { blob: Blob; contentType: string } {
  const match = dataUrl.match(/^data:(.+?);base64,(.+)$/);
  if (!match) {
    throw new Error("Invalid image data");
  }
  const contentType = match[1];
  const base64 = match[2];
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  return { blob: new Blob([bytes], { type: contentType }), contentType };
}

function extForContentType(contentType: string): string {
  if (contentType === "image/png") return "png";
  if (contentType === "image/webp") return "webp";
  if (contentType === "image/gif") return "gif";
  return "jpg";
}

export interface UploadDataUrlPayload {
  dataUrl: string;
  bucket: string;
  folder: string;
}

export async function uploadProofImageRemote(payload: UploadDataUrlPayload): Promise<string> {
  const sb = getSupabaseBrowserClient();
  const { data: session } = await sb.auth.getSession();
  const userId = session.session?.user?.id;
  if (!userId) throw new Error("Not authenticated");

  const { blob, contentType } = dataUrlToBlob(payload.dataUrl);
  const ext = extForContentType(contentType);
  const filename = `${crypto.randomUUID()}.${ext}`;
  const path = `${payload.folder}/${userId}/${filename}`;

  const { error: uploadError } = await sb.storage
    .from(payload.bucket)
    .upload(path, blob, {
      contentType,
      upsert: false,
    });

  if (uploadError) {
    throw new Error(uploadError.message);
  }

  const { data } = sb.storage.from(payload.bucket).getPublicUrl(path);
  if (!data?.publicUrl) {
    throw new Error("Failed to resolve uploaded file URL");
  }
  return data.publicUrl;
}

