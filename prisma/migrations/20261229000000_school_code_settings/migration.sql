ALTER TABLE "AuthAuditLog" ADD COLUMN "previousValue" TEXT, ADD COLUMN "newValue" TEXT;

-- Prevent school-code collisions regardless of letter case, including concurrent writes.
CREATE UNIQUE INDEX "School_code_case_insensitive_key" ON "School" (lower("code"));
