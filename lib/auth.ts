"use server";
import { base, session, ready } from "./db";
import { access } from "./access";
import { redirect } from "next/navigation";
import { z } from "zod";
export async function authenticate(data: FormData) {
  if (!ready) redirect("/admin/login?error=setup");
  const db = await session(true),
    action = data.get("action");
  if (action === "logout") {
    const { error } = await db.auth.signOut({ scope: "local" });
    redirect(error ? "/admin/login?error=auth" : "/admin/login");
  }
  const password = String(data.get("password") || "");
  if (action === "update") {
    if (!(await access()) || password.length < 12 || password.length > 128)
      redirect("/admin/login?error=auth");
    const { error } = await db.auth.updateUser({ password });
    redirect(error ? "/admin/reset?error=auth" : "/admin");
  }
  const email = z.email().safeParse(data.get("email"));
  if (!email.success) redirect("/admin/login?error=auth");
  if (action === "recover") {
    const { error } = await db.auth.resetPasswordForEmail(email.data, {
      redirectTo: base + "/api/auth",
    });
    redirect(error ? "/admin/login?error=auth" : "/admin/login?sent=1");
  }
  if (!password || password.length > 128) redirect("/admin/login?error=auth");
  const result = await db.auth.signInWithPassword({
    email: email.data,
    password,
  });
  if (result.error) redirect("/admin/login?error=auth");
  if (!(await access())) {
    await db.auth.signOut({ scope: "local" });
    redirect("/admin/login?error=auth");
  }
  redirect("/admin");
}
