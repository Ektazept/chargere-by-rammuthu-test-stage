import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
const derive = promisify(scrypt);
export async function hashPassword(
  password,
  salt = randomBytes(24).toString("hex"),
) {
  const key = await derive(password, salt, 64);
  return salt + ":" + key.toString("hex");
}
export async function verifyPassword(password, stored) {
  const calculated = await hashPassword(password, stored?.split(":")[0]);
  return Boolean(
    stored &&
    stored.length === calculated.length &&
    timingSafeEqual(Buffer.from(stored), Buffer.from(calculated)),
  );
}
