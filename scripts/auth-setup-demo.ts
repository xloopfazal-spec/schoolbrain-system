import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { assertDevelopmentDatabase } from "./db-target";
import { getDemoSchoolId } from "./demo-school";
import { hashPassword } from "../src/features/authentication/services/password";
import { newPasswordSchema } from "../src/features/authentication/schemas/credentials";
import { readHidden } from "./auth-hidden-input";

async function main() {
  if (process.env.NODE_ENV === "production" || process.argv.length !== 2) throw new Error("Development only; command-line arguments are not accepted.");
  const url = assertDevelopmentDatabase();
  const allowed = { "ADM-001": "ADMIN", "TCH-001": "TEACHER", "STU-001": "STUDENT", "PAR-081": "PARENT" } as const;
  const rl = createInterface({ input: stdin, output: stdout });
  const selected = (await rl.question("Demo account (ADM-001, TCH-001, STU-001, PAR-081): ")).trim().toUpperCase();
  rl.close();
  if (!(selected in allowed)) throw new Error("Unknown demo account.");
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.toString() }) });
  try {
    const membership = await prisma.schoolMembership.findFirst({ where: { school: { id: getDemoSchoolId(), isActive: true }, schoolLoginId: selected, status: "ACTIVE", user: { status: "ACTIVE" } }, include: { roles: true, credential: true } });
    const role = allowed[selected as keyof typeof allowed];
    if (!membership || !membership.roles.some((entry) => entry.role === role)) throw new Error("Expected active membership and role not found.");
    if (membership.credential) throw new Error("Credential already exists; no changes made.");
    const first = await readHidden("New password: ");
    const second = await readHidden("Confirm password: ");
    if (first !== second || !newPasswordSchema.safeParse(first).success) throw new Error("Passwords differ or do not meet the password policy.");
    await prisma.authCredential.create({ data: { membershipId: membership.id, passwordHash: await hashPassword(first), isActive: true, activatedAt: new Date() } });
    console.log("Demo credential created.");
  } finally { await prisma.$disconnect(); }
}

main().catch(() => { console.error("Demo credential setup failed; check the account, target and password policy."); process.exitCode = 1; });
