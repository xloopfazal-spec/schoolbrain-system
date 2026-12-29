CREATE TYPE "AccountTokenPurpose" AS ENUM ('ACTIVATION', 'PASSWORD_RESET');

CREATE TABLE "AccountSecurityToken" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "membershipId" UUID NOT NULL,
    "issuedById" UUID NOT NULL,
    "purpose" "AccountTokenPurpose" NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "consumedAt" TIMESTAMPTZ(3),
    "revokedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AccountSecurityToken_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AuthAuditLog" (
    "id" UUID NOT NULL,
    "correlationId" UUID,
    "schoolId" UUID,
    "actorMembershipId" UUID,
    "targetMembershipId" UUID,
    "event" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuthAuditLog_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AccountSecurityToken_tokenHash_key" ON "AccountSecurityToken"("tokenHash");
CREATE INDEX "AccountSecurityToken_schoolId_membershipId_purpose_idx" ON "AccountSecurityToken"("schoolId", "membershipId", "purpose");
CREATE INDEX "AccountSecurityToken_expiresAt_idx" ON "AccountSecurityToken"("expiresAt");
CREATE INDEX "AuthAuditLog_schoolId_createdAt_idx" ON "AuthAuditLog"("schoolId", "createdAt");
CREATE INDEX "AuthAuditLog_targetMembershipId_createdAt_idx" ON "AuthAuditLog"("targetMembershipId", "createdAt");
ALTER TABLE "AccountSecurityToken" ADD CONSTRAINT "AccountSecurityToken_schoolId_membershipId_fkey" FOREIGN KEY ("schoolId", "membershipId") REFERENCES "SchoolMembership"("schoolId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AccountSecurityToken" ADD CONSTRAINT "AccountSecurityToken_schoolId_issuedById_fkey" FOREIGN KEY ("schoolId", "issuedById") REFERENCES "SchoolMembership"("schoolId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
