import { config } from "dotenv";
import pg from "pg";

config({ quiet: true });

const { Client } = pg;

async function checkConnection(variable) {
  const connectionString = process.env[variable]?.trim();
  if (!connectionString) {
    console.error(`${variable} is missing. Set it privately in .env.`);
    return false;
  }

  let client;
  try {
    client = new Client({
      connectionString,
      connectionTimeoutMillis: 10_000,
      query_timeout: 10_000,
    });
    await client.connect();
    await client.query("SELECT 1");
    console.log(`${variable} connection passed.`);
    return true;
  } catch {
    console.error(
      `${variable} connection failed. Check the development endpoint, credentials, TLS settings, and network access.`,
    );
    return false;
  } finally {
    await client?.end();
  }
}

try {
  const pooled = await checkConnection("DATABASE_URL");
  const direct = await checkConnection("DIRECT_URL");
  if (!pooled || !direct) process.exitCode = 1;
} catch {
  console.error("Database check could not complete cleanly.");
  process.exitCode = 1;
}
