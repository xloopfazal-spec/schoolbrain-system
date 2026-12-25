BEGIN;

CREATE TABLE "public"."School" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "address" TEXT,
    "city" TEXT,
    "country" TEXT NOT NULL DEFAULT 'Pakistan',
    "timeZone" TEXT NOT NULL DEFAULT 'Asia/Karachi',
    "currency" CHAR(3) NOT NULL DEFAULT 'PKR',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "School_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "public"."AcademicYear" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "isCurrent" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "AcademicYear_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AcademicYear_schoolId_fkey"
        FOREIGN KEY ("schoolId") REFERENCES "public"."School" ("id")
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AcademicYear_end_after_start_check" CHECK ("endDate" > "startDate")
);

CREATE UNIQUE INDEX "School_code_key" ON "public"."School" ("code");
CREATE UNIQUE INDEX "AcademicYear_schoolId_name_key"
    ON "public"."AcademicYear" ("schoolId", "name");

-- Permit at most one current academic year in each school.
CREATE UNIQUE INDEX "AcademicYear_one_current_per_school_key"
    ON "public"."AcademicYear" ("schoolId") WHERE "isCurrent";

COMMIT;
