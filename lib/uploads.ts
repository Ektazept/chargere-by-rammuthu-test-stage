import sharp from "sharp";
import { service, base } from "./db";
export function acceptable(req: Request) {
  const size = Number(req.headers.get("content-length"));
  return (
    req.headers.get("origin") === new URL(base).origin &&
    size > 0 &&
    size <= 4200000 &&
    req.headers.get("content-type")?.startsWith("multipart/form-data")
  );
}
export async function optimize(file: File) {
  if (
    !file.size ||
    file.size > 4000000 ||
    !["image/jpeg", "image/png", "image/webp"].includes(file.type)
  )
    throw Error();
  const image = sharp(Buffer.from(await file.arrayBuffer()), {
    limitInputPixels: 25000000,
    failOn: "warning",
  });
  const meta = await image.metadata();
  if ("image/" + meta.format !== file.type || (meta.pages || 1) > 1)
    throw Error();
  const output = await image
    .rotate()
    .resize(2000, 2000, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 85 })
    .toBuffer();
  if (output.length > 4000000) throw Error();
  return output;
}
export async function upload(bucket: "repairs" | "media", data: Buffer) {
  const path = crypto.randomUUID() + ".webp";
  const { error } = await service()
    .storage.from(bucket)
    .upload(path, data, { contentType: "image/webp", upsert: false });
  if (error) throw error;
  return path;
}
export async function cleanup(bucket: "repairs" | "media", paths: string[]) {
  if (!paths.length) return;
  const { error } = await service().storage.from(bucket).remove(paths);
  if (error) console.error("Orphaned storage files require review in", bucket);
}
