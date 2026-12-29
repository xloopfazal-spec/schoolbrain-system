import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { assertDevelopmentDatabase } from "./db-target";
import { getDemoSchoolId } from "./demo-school";
import { readHidden } from "./auth-hidden-input";
import { getDb } from "../src/lib/db";
import { validateLogin } from "../src/features/authentication/services/login";

async function main() {
  if (process.env.NODE_ENV === "production" || process.argv.length !== 2 || !stdin.isTTY || !stdout.isTTY) throw new Error("Interactive development terminal required.");
  assertDevelopmentDatabase();
  for (const name of ["DATABASE_URL", "DIRECT_URL"] as const) if (new URL(process.env[name] ?? "").searchParams.get("sslmode") !== "verify-full") throw new Error("Secure database connection required.");
  const rl = createInterface({ input: stdin, output: stdout });
  let loginId: string;
  try { loginId = (await rl.question("Demo account (ADM-001, TCH-001, STU-001, PAR-081): ")).trim().toUpperCase(); }
  finally { rl.close(); }
  if (!["ADM-001", "TCH-001", "STU-001", "PAR-081"].includes(loginId)) throw new Error("Account is not allowlisted.");
  const password = await readHidden("Password: ");
  const db = getDb();
  try {
    const school = await db.school.findUnique({ where: { id: getDemoSchoolId() }, select: { code: true } });
    if (!school) throw new Error("Development school not found.");
    const result = await validateLogin({ schoolCode: school.code, userId: loginId, password });
    console.log(result ? "Credentials accepted by the normal login checks." : "Credentials were not accepted. Check the details or wait if the account is rate-limited.");
    if (!result) process.exitCode = 1;
  } finally { await db.$disconnect(); }
}
main().catch(() => { console.error("Credential verification could not complete."); process.exitCode = 1; });
