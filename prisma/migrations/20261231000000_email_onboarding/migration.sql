CREATE TABLE "EmailChallenge" (
  "digest" text PRIMARY KEY,
  "purpose" text NOT NULL,
  "email" text NOT NULL,
  "payload" jsonb NOT NULL,
  "expiresAt" timestamptz NOT NULL,
  "used" boolean NOT NULL DEFAULT false
);
CREATE INDEX "EmailChallenge_expiry" ON "EmailChallenge" ("expiresAt");
