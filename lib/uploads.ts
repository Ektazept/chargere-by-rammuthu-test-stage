import "server-only";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { resolve, join, dirname, sep } from "node:path";
import sharp from "sharp";
import { base } from "./db";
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
type Bucket = "repairs" | "media";
export function filePath(bucket: Bucket, file: string) {
  // Runtime uploads live on the host volume and must stay out of build artifacts.
  const root = resolve(
    /* turbopackIgnore: true */ process.env.UPLOAD_DIR || "uploads",
  );
  if (root === resolve("public") || root.startsWith(resolve("public") + sep))
    throw Error("Use a folder outside public");
  if (
    !/^(?:(?:products|banners|branches|gallery)-)?[0-9a-f-]{36}\.webp$/.test(
      file,
    )
  )
    throw Error("Invalid file name");
  if (
    bucket === "media" &&
    /^(products|banners|branches|gallery)-/.test(file)
  ) {
    const folder = file.split("-")[0];
    return resolve(
      /* turbopackIgnore: true */ process.env.PUBLIC_UPLOAD_DIR ||
        "public/uploads",
      folder,
      file,
    );
  }
  return join(/* turbopackIgnore: true */ root, bucket, file);
}
export async function upload(
  bucket: Bucket,
  data: Buffer,
  folder = "products",
) {
  if (!["products", "banners", "branches", "gallery"].includes(folder))
    throw Error("Invalid folder");
  const file =
    (bucket === "media" ? folder + "-" : "") + crypto.randomUUID() + ".webp";
  const path = filePath(bucket, file);
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  await writeFile(path, data, { mode: 0o600, flag: "wx" });
  return file;
}
export async function cleanup(bucket: Bucket, files: string[]) {
  const result = await Promise.allSettled(
    files.map((file) => unlink(filePath(bucket, file))),
  );
  const failed = result.some(
    (r) => r.status === "rejected" && r.reason?.code !== "ENOENT",
  );
  if (failed) console.error("Review orphaned files in", bucket);
  return !failed;
}
