import bcrypt from "bcryptjs";
import { createHash, timingSafeEqual } from "node:crypto";

const longPrefix = "bcrypt-sha384:";
const digest = (value: string) => createHash("sha384").update(value).digest("base64");
export const isLegacy = (value: string) => /^[a-f0-9]{64}$/i.test(value);

export async function hashPassword(password: string) {
  // Avoid bcrypt's 72-byte truncation, including for long Persian passwords.
  if (bcrypt.truncates(password)) return longPrefix + await bcrypt.hash(digest(password), 12);
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string) {
  if (isLegacy(hash)) {
    return timingSafeEqual(createHash("sha256").update(password).digest(), Buffer.from(hash, "hex"));
  }
  if (hash.startsWith(longPrefix)) {
    return bcrypt.compare(digest(password), hash.slice(longPrefix.length));
  }
  return !bcrypt.truncates(password) && bcrypt.compare(password, hash);
}
