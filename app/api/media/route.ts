import { access } from "@/lib/access";
import { atomic, audit } from "@/lib/mongo";
import { acceptable, cleanup, optimize, upload } from "@/lib/uploads";
export async function POST(req: Request) {
  const staff = await access();
  if (!acceptable(req) || !staff?.can("media"))
    return new Response(null, { status: 403 });
  let path = "";
  try {
    const form = await req.formData(),
      file = form.get("image"),
      folder = String(form.get("folder") || "products");
    if (!(file instanceof File)) throw Error();
    const bytes = await optimize(file);
    path = await upload("media", bytes, folder);
    const row = {
      id: crypto.randomUUID(),
      name: file.name.slice(0, 150),
      path,
      folder,
      bytes: bytes.length,
      mime: "image/webp",
      created_at: new Date().toISOString(),
    };
    await atomic(async (db, session) => {
      await db.collection("media").insertOne(row, { session });
      await audit(db, session, staff.profile.id, "media", null, row);
    });
    return Response.json({ ok: true });
  } catch {
    if (path) await cleanup("media", [path]);
    return new Response(null, { status: 400 });
  }
}
