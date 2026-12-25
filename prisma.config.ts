import { config } from "dotenv";
import { defineConfig } from "prisma/config";

config({ quiet: true });

const directUrl = process.env.DIRECT_URL?.trim();

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  // Schema formatting, validation and client generation work without a database.
  datasource: directUrl ? { url: directUrl } : undefined,
});
