import { config } from "dotenv";
import { readFileSync } from "node:fs";

config({ quiet: true });

const target = {
  projectId: "misty-cherry-14811193",
  branchName: "development",
  branchId: "br-damp-lab-bij6wsth",
  database: "neondb",
  endpointId: "ep-withered-lab-birz8bmv",
};

export function assertDevelopmentDatabase(): URL {
  const urlValue = process.env.DATABASE_URL?.trim();
  if (!urlValue) throw new Error("DATABASE_URL is required.");

  let url: URL;
  try {
    url = new URL(urlValue);
  } catch {
    throw new Error("DATABASE_URL is not a valid PostgreSQL URL.");
  }

  const database = decodeURIComponent(url.pathname.replace(/^\//, ""));
  const host = url.hostname.toLowerCase();
  const endpointMatches = new RegExp(`^${target.endpointId}(?:-pooler)?\\.`).test(host);
  const branchMatches =
    process.env.NEON_BRANCH_ID === target.branchId &&
    process.env.NEON_BRANCH === target.branchName;
  let neonConfig: { projectId?: string; branch?: string };
  try {
    neonConfig = JSON.parse(readFileSync(".neon", "utf8")) as {
      projectId?: string;
      branch?: string;
    };
  } catch {
    throw new Error(
      "Database operation blocked: .neon target configuration is missing or invalid.",
    );
  }

  if (
    neonConfig.projectId !== target.projectId ||
    neonConfig.branch !== target.branchName ||
    !branchMatches ||
    database !== target.database ||
    !endpointMatches
  ) {
    throw new Error(
      "Database operation blocked: configured target is not the verified SchoolBrain development database.",
    );
  }

  return url;
}

export function safeConnectionSummary(): string {
  const url = assertDevelopmentDatabase();
  return `${url.hostname} / ${decodeURIComponent(url.pathname.slice(1))}`;
}
