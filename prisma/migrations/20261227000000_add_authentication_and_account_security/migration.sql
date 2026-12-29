CREATE TABLE "AuthCredential" (
    "id" UUID NOT NULL,
    "membershipId" UUID NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "sessionVersion" INTEGER NOT NULL DEFAULT 0,
    "passwordChangedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "activatedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "AuthCredential_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AuthCredential_sessionVersion_nonnegative" CHECK ("sessionVersion" >= 0)
);

CREATE TABLE "LoginRateLimit" (
    "key" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "windowStart" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "LoginRateLimit_pkey" PRIMARY KEY ("key"),
    CONSTRAINT "LoginRateLimit_attempts_nonnegative" CHECK ("attempts" >= 0)
);

CREATE UNIQUE INDEX "AuthCredential_membershipId_key" ON "AuthCredential"("membershipId");
CREATE INDEX "LoginRateLimit_updatedAt_idx" ON "LoginRateLimit"("updatedAt");
ALTER TABLE "AuthCredential" ADD CONSTRAINT "AuthCredential_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "SchoolMembership"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
