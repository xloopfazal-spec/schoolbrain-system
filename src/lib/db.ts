import "server-only";

import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "@/generated/prisma/client";

const globalForDb = globalThis as typeof globalThis & {
  schoolBrainDb?: PrismaClient;
};

let db: PrismaClient | undefined;

export function getDb(): PrismaClient {
  const existing = db ?? globalForDb.schoolBrainDb;
  if (existing) return existing;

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
  }

  return db;
}
