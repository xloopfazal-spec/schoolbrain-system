import { assertDevelopmentDatabase } from "./db-target";
import { getDb } from "../src/lib/db";
import { cleanupExpiredLoginLimits } from "../src/features/authentication/services/rate-limit";

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Development database only.");
  assertDevelopmentDatabase();
  try { console.log(`Removed ${await cleanupExpiredLoginLimits()} obsolete rate-limit rows.`); }
  finally { await getDb().$disconnect(); }
}
main().catch(() => { console.error("Rate-limit cleanup failed."); process.exitCode = 1; });
