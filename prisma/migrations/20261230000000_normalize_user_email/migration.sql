-- Existing data was checked before application; do not rewrite user records.
CREATE UNIQUE INDEX "User_email_normalized_key" ON "User" (lower(btrim("email"))) WHERE "email" IS NOT NULL;
ALTER TABLE "User" ADD CONSTRAINT "User_email_canonical_check" CHECK ("email" IS NULL OR "email" = lower(btrim("email")));
