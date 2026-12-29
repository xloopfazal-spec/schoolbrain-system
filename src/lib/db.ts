import "server-only";

import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "@/generated/prisma/client";

const globalForDb = globalThis as typeof globalThis & {
  schoolBrainDb?: PrismaClient;
  schoolBrainDbVersion?: string;
};

const clientSchemaVersion = "email-onboarding-20261231";

let db: PrismaClient | undefined;

export function getDb(): PrismaClient {
  const existing = db ?? globalForDb.schoolBrainDb;
  // Regenerating Prisma during Next.js development can leave an older client
  // cached on globalThis. Replace it when its model delegates are outdated.
  const delegates = existing as unknown as Record<string, unknown> | undefined;
  if (existing && delegates?.authAuditLog && delegates.accountSecurityToken && (process.env.NODE_ENV === "production" || globalForDb.schoolBrainDbVersion === clientSchemaVersion)) return existing;
  if (existing) void existing.$disconnect().catch(() => undefined);

  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is required for database access. Configure it in .env.",
    );
  }

  const adapter = new PrismaPg({
    connectionString,
    max: 5,
    connectionTimeoutMillis: 10_000,
  });
  db = new PrismaClient({ adapter });

  if (process.env.NODE_ENV !== "production") {
    globalForDb.schoolBrainDb = db;
    globalForDb.schoolBrainDbVersion = clientSchemaVersion;
  }

  return db;
}
