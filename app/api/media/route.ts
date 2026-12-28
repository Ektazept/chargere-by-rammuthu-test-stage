import { access } from "@/lib/access";
import { service } from "@/lib/db";
import { acceptable, cleanup, optimize, upload } from "@/lib/uploads";
export async function POST(req: Request) {
  if (!acceptable(req) || !(await access(true))?.can("media"))
    return new Response(null, { status: 403 });
  let path = "";
  try {
    const file = (await req.formData()).get("image");
    if (!(file instanceof File)) throw Error();
    const bytes = await optimize(file);
    path = await upload("media", bytes);
    await service()
      .from("media")
      .insert({
        name: file.name.slice(0, 150),
        path,
        bytes: bytes.length,
        mime: "image/webp",
      })
      .throwOnError();
    return Response.json({ ok: true });
  } catch {
    if (path) await cleanup("media", [path]);
    return new Response(null, { status: 400 });
  }
}
