import { randomInt } from "node:crypto";

export function generateTrackingCode(): string {
  const year = new Date().getFullYear();
  const random = randomInt(100000, 1000000);
  return `KB-${year}-${random}`;
}
