import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { assertDevelopmentDatabase } from "./db-target";
import { getDemoSchoolId } from "./demo-school";
import { readHidden } from "./auth-hidden-input";
import { resetDevelopmentCredential } from "./auth-reset-service";

const allowed = { "ADM-001": "ADMIN", "TCH-001": "TEACHER", "STU-001": "STUDENT", "PAR-081": "PARENT" } as const;

async function main() {
  if (process.env.NODE_ENV === "production" || process.argv.length !== 2 || !stdin.isTTY || !stdout.isTTY) throw new Error("Interactive development terminal required; arguments are not accepted.");
  const url = assertDevelopmentDatabase();
  for (const name of ["DATABASE_URL", "DIRECT_URL"] as const) {
    if (new URL(process.env[name] ?? "").searchParams.get("sslmode") !== "verify-full") throw new Error("Both database URLs must use sslmode=verify-full.");
  }
  const rl = createInterface({ input: stdin, output: stdout });
  let selected: string;
  try {
    selected = (await rl.question("Demo account (ADM-001, TCH-001, STU-001, PAR-081): ")).trim().toUpperCase();
    if (!Object.hasOwn(allowed, selected)) throw new Error("Unknown account.");
    const confirmation = await rl.question(`Type RESET ${selected} to confirm session revocation and password replacement: `);
    if (confirmation !== `RESET ${selected}`) throw new Error("Confirmation did not match.");
  } finally { rl.close(); }
  const first = await readHidden("New password: ");
  const second = await readHidden("Confirm password: ");
  if (first !== second) throw new Error("Passwords do not match.");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.toString() }) });
  try {
    const school = await db.school.findUnique({ where: { id: getDemoSchoolId() }, select: { code: true } });
    if (!school) throw new Error("Configured development school not found.");
    await resetDevelopmentCredential(db, { schoolCode: school.code, loginId: selected, role: allowed[selected as keyof typeof allowed] }, first);
    console.log("Development password replaced; previous sessions and unused security codes were revoked.");
  } finally { await db.$disconnect(); }
}

main().catch(() => { console.error("Reset was not completed. Verify the account, confirmation, password policy, database target and connection."); process.exitCode = 1; });
