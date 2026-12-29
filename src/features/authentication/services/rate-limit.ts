import "server-only";
import { createHmac } from "node:crypto";
import { getDb } from "@/lib/db";

// Hash identifiers before persisting them; the database update is atomic across instances.
export async function consumeLoginLimit(scope: string, identifier: string, limit: number): Promise<boolean> {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("NEXTAUTH_SECRET is missing or too short.");
  const key = createHmac("sha256", secret).update(JSON.stringify([scope, identifier])).digest("hex");
  const rows = await getDb().$queryRaw<Array<{ attempts: number }>>`
    INSERT INTO "LoginRateLimit" ("key", "attempts", "windowStart", "updatedAt")
    VALUES (${key}, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
    ON CONFLICT ("key") DO UPDATE SET
      "attempts" = CASE WHEN "LoginRateLimit"."windowStart" <= CURRENT_TIMESTAMP - INTERVAL '15 minutes'
        THEN 1 ELSE "LoginRateLimit"."attempts" + 1 END,
      "windowStart" = CASE WHEN "LoginRateLimit"."windowStart" <= CURRENT_TIMESTAMP - INTERVAL '15 minutes'
        THEN CURRENT_TIMESTAMP ELSE "LoginRateLimit"."windowStart" END,
      "updatedAt" = CURRENT_TIMESTAMP
    RETURNING "attempts"
  `;
  return rows[0].attempts <= limit;
}

// Keep an ample safety margin beyond the active window to avoid disrupting counters.
export async function cleanupExpiredLoginLimits(keys?: string[]): Promise<number> {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const result = await getDb().loginRateLimit.deleteMany({ where: { updatedAt: { lt: cutoff }, windowStart: { lt: cutoff }, ...(keys ? { key: { in: keys } } : {}) } });
  return result.count;
}
