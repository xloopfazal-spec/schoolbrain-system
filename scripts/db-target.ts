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
  const urls = [
    ["DATABASE_URL", process.env.DATABASE_URL?.trim()],
    ["DIRECT_URL", process.env.DIRECT_URL?.trim()],
  ] as const;
  const parsed = urls.map(([name, value]) => {
    if (!value) throw new Error(`${name} is required for database operations.`);
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw new Error(`${name} is not a valid PostgreSQL URL.`);
    }
    const database = decodeURIComponent(url.pathname.replace(/^\//, ""));
    const host = url.hostname.toLowerCase();
    const endpointDomain = "c-5.ap-southeast-1.aws.neon.tech";
    const endpointMatches = host === `${target.endpointId}.${endpointDomain}` ||
      host === `${target.endpointId}-pooler.${endpointDomain}`;
    if (database !== target.database || !endpointMatches) {
      throw new Error(
        `Database operation blocked: ${name} does not target the verified SchoolBrain development endpoint and database.`,
      );
    }
    return url;
  });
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
    parsed.length !== 2
  ) {
    throw new Error(
      "Database operation blocked: configured target is not the verified SchoolBrain development database.",
    );
  }

  return parsed[0];
}

export function safeConnectionSummary(): string {
  const url = assertDevelopmentDatabase();
  return `${url.hostname} / ${decodeURIComponent(url.pathname.slice(1))}`;
}
