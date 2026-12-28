import { z } from "zod";
import { createHmac } from "node:crypto";
import { ready, service } from "@/lib/db";
import { acceptable, cleanup, optimize, upload } from "@/lib/uploads";
const short = z.string().trim().min(1).max(120);
const schema = z
  .object({
    name: short,
    phone: z
      .string()
      .regex(/^\+?[\d ()-]{8,22}$/)
      .refine((v) => v.replace(/\D/g, "").length >= 8),
    email: z.union([z.email().max(180), z.literal("")]),
    brand: short,
    model: short,
    issue: z.uuid(),
    branch: z.uuid(),
    contact: z.enum(["Phone", "WhatsApp", "Email"]),
    description: z.string().trim().min(5).max(3000),
    consent: z
      .union([z.literal("true"), z.literal("on")])
      .transform(() => true),
    website: z.literal("").optional(),
  })
  .refine((d) => d.email || d.contact !== "Email");
const reply = (message: string, status = 200) =>
  Response.json({ message }, { status });
async function notify(email: string, id: string) {
  if (!email || !process.env.RESEND_API_KEY || !process.env.MAIL_FROM)
    return "";
  let sent = false;
  try {
    const result = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + process.env.RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.MAIL_FROM,
        to: [email],
        subject: "Repair enquiry received",
        text: "The චාජරේ by RamMuthu received your enquiry. Reference " + id,
      }),
      signal: AbortSignal.timeout(6000),
    });
    sent = result.ok;
  } catch {
    sent = false;
  }
  const { error } = await service()
    .from("repairs")
    .update({ notification: sent ? "Email accepted" : "Email failed" })
    .eq("id", id);
  if (error) console.error("Notification status update failed");
  return sent ? "" : " Confirmation email could not be sent.";
}
export async function POST(req: Request) {
  if (!ready || !process.env.SUPABASE_SERVICE_ROLE_KEY)
    return reply("Please contact a branch directly.", 503);
  if (!acceptable(req)) return reply("Check form origin and upload size.", 400);
  const db = service(),
    attachments: string[] = [];
  const id = crypto.randomUUID();
  let email = "";
  try {
    const ip =
      req.headers.get("x-vercel-forwarded-for")?.split(",")[0] || "local";
    const token = createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY)
      .update(ip)
      .digest("hex");
    const { data: allowed } = await db
      .rpc("admission", { token })
      .throwOnError();
    if (!allowed)
      return reply("Too many attempts. Please try again in an hour.", 429);
    const form = await req.formData(),
      parsed = schema.safeParse(Object.fromEntries(form));
    if (!parsed.success)
      return reply(
        "Check all fields, including your phone number and email if requesting email contact.",
        400,
      );
    const entry = parsed.data;
    delete entry.website;
    email = entry.email;
    const { data: valid } = await db
      .from("content")
      .select("id,kind")
      .eq("active", true)
      .in("id", [entry.branch, entry.issue])
      .throwOnError();
    if (
      !valid.some((x) => x.id === entry.branch && x.kind === "branches") ||
      !valid.some((x) => x.id === entry.issue && x.kind === "issues")
    )
      return reply("Choose a valid branch and issue.", 400);
    const files = form
      .getAll("photos")
      .filter((f): f is File => f instanceof File && f.size > 0);
    if (files.length > 3 || files.reduce((n, f) => n + f.size, 0) > 4000000)
      return reply("Upload at most 3 images under 4 MB total.", 400);
    for (const file of files)
      attachments.push(await upload("repairs", await optimize(file)));
    await db
      .from("repairs")
      .insert({ ...entry, id, attachments })
      .throwOnError();
  } catch {
    await cleanup("repairs", attachments);
    return reply(
      "Submission failed. Check your photos or contact a branch.",
      503,
    );
  }
  return reply(
    "Enquiry received. Save your reference " +
      id +
      "." +
      (await notify(email, id)),
    201,
  );
}
