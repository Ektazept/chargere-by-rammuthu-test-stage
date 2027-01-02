import "server-only";
import { cookies } from "next/headers";
import { database, digest, ready, token } from "./mongo";
import { base } from "./db";
export const sessionName = "store_session";
export async function access() {
  if (!ready) return null;
  const raw = (await cookies()).get(sessionName)?.value;
  if (!raw) return null;
  const db = database();
  const session = await db
    .collection("sessions")
    .findOne({ id: digest(raw), expires: { $gt: new Date() } });
  if (!session) return null;
  const profile = await db
    .collection("profiles")
    .findOne(
      { id: session.user, active: true, version: session.version },
      { projection: { id: 1, name: 1, role: 1, permissions: 1 } },
    );
  if (!profile) return null;
  const can = (area: string) =>
    profile.role === "Super Admin" ||
    (area !== "profiles" &&
      (profile.role === "Admin" ||
        (profile.role === "Staff" &&
          ["products", "content", "repairs", "media", "logs"].includes(area) &&
          profile.permissions?.includes(area))));
  return { db, profile, can };
}
export async function logout() {
  const jar = await cookies(),
    raw = jar.get(sessionName)?.value;
  if (raw)
    await database()
      .collection("sessions")
      .deleteOne({ id: digest(raw) });
  jar.delete(sessionName);
}
export async function login(user: string, version: number) {
  await logout();
  const raw = token(),
    expires = new Date(Date.now() + 8 * 3600_000);
  await database()
    .collection("sessions")
    .insertOne({ id: digest(raw), user, expires, version });
  (await cookies()).set(sessionName, raw, {
    expires,
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: base.startsWith("https://"),
  });
}
