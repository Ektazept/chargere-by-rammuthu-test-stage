import { readFile } from "node:fs/promises";
import { access } from "@/lib/access";
import { filePath } from "@/lib/uploads";
import { database, ready } from "@/lib/mongo";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ bucket: string; file: string }> },
) {
  const { bucket, file } = await params;
  const missing = () =>
    new Response(null, {
      status: 404,
      headers: { "Cache-Control": "private, no-store" },
    });
  if (
    !ready ||
    (bucket !== "media" && bucket !== "repairs") ||
    !/^(?:(?:products|banners|branches|gallery)-)?[0-9a-f-]{36}\.webp$/.test(
      file,
    )
  )
    return missing();
  if (bucket === "repairs" && !(await access())?.can("repairs"))
    return missing();
  const record = await database()
    .collection(bucket)
    .findOne(bucket === "repairs" ? { attachments: file } : { path: file }, {
      projection: { _id: 1 },
    });
  if (!record) return missing();
  try {
    const bytes = await readFile(filePath(bucket, file));
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "image/webp",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control":
          bucket === "media" ? "public, max-age=3600" : "private, no-store",
      },
    });
  } catch {
    return missing();
  }
}
