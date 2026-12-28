import { session, ready } from "./db";
export async function access(write = false) {
  if (!ready) return null;
  const db = await session(write);
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) return null;
  const { data: profile, error } = await db
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .eq("active", true)
    .maybeSingle();
  if (error) throw error;
  if (!profile) return null;
  const can = (area: string) =>
    profile.role === "Super Admin" ||
    (area !== "profiles" &&
      (profile.role === "Admin" ||
        (["products", "content", "repairs", "media", "logs"].includes(area) &&
          profile.permissions?.includes(area))));
  return { db, profile, can };
}
