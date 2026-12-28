import { base, ready, session } from "@/lib/db";
export async function GET(req: Request) {
  const code = new URL(req.url).searchParams.get("code");
  if (
    ready &&
    code &&
    !(await (await session(true)).auth.exchangeCodeForSession(code)).error
  )
    return Response.redirect(base + "/admin/reset");
  return Response.redirect(base + "/admin/login?error=auth");
}
