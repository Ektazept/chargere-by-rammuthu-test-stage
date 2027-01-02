"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { base } from "./db";
import { admit, database, digest, ready, token } from "./mongo";
import { access, login, logout } from "./access";
import { hashPassword, verifyPassword } from "./password.mjs";

async function recover(email: string) {
  const db = database(),
    raw = token();
  const profile = await db.collection("profiles").findOneAndUpdate(
    { email, active: true },
    {
      $set: {
        resetHash: digest(raw),
        resetExpires: new Date(Date.now() + 900000),
      },
    },
  );
  if (!profile) return;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + process.env.RESEND_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.MAIL_FROM,
      to: [email],
      subject: "Reset your staff password",
      text:
        "Use this link within 15 minutes to reset your password: " +
        base +
        "/admin/reset?token=" +
        raw,
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw Error("Recovery email failed");
}
export async function authenticate(data: FormData) {
  if (!ready) redirect("/admin/login?error=setup");
  const action = data.get("action"),
    password = String(data.get("password") || "");
  if (action === "logout") {
    await logout();
    redirect("/admin/login");
  }
  const db = database(),
    ip =
      (await headers()).get("x-vercel-forwarded-for")?.split(",")[0] || "local";
  if (action === "update") {
    const raw = String(data.get("token") || "");
    const staff = raw ? null : await access();
    if (!raw && !staff) redirect("/admin/login");
    if (password.length < 12 || password.length > 128)
      redirect("/admin/login?error=password");
    const filter = raw
      ? {
          resetHash: digest(raw),
          resetExpires: { $gt: new Date() },
          active: true,
        }
      : { id: staff!.profile.id, active: true };
    const updated = await db.collection("profiles").updateOne(filter, {
      $set: { passwordHash: await hashPassword(password) },
      $unset: { resetHash: "", resetExpires: "" },
      $inc: { version: 1 },
    });
    if (!updated.matchedCount) redirect("/admin/login?error=expired");
    await logout();
    redirect("/admin/login?changed=1");
  }
  const email = z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email())
    .safeParse(data.get("email"));
  if (!email.success) redirect("/admin/login?error=email");
  const reset = action === "recover";
  if (
    !(await admit("auth:" + ip, 60, 900)) ||
    !(await admit(
      (reset ? "recover:" : "login:") + email.data,
      reset ? 3 : 10,
      900,
    ))
  )
    redirect("/admin/login?error=limited");
  if (reset) {
    if (!process.env.RESEND_API_KEY || !process.env.MAIL_FROM)
      redirect("/admin/login?error=mail");
    try {
      await recover(email.data);
    } catch {
      console.error("Staff recovery email failed");
    }
    redirect("/admin/login?sent=1");
  }
  if (!password || password.length > 128)
    redirect("/admin/login?error=password");
  const profile = await db
    .collection("profiles")
    .findOne({ email: email.data });
  if (
    !(await verifyPassword(password, profile?.passwordHash)) ||
    !profile?.active
  )
    redirect("/admin/login?error=credentials");
  await login(profile.id, profile.version);
  redirect("/admin");
}
