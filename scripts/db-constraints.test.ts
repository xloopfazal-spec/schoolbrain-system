import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { assertDevelopmentDatabase } from "./db-target";

const url = assertDevelopmentDatabase();
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: url.toString(), max: 1 }),
});

const date = (year: number, month: number, day: number) =>
  new Date(Date.UTC(year, month - 1, day));

function isConstraintError(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return false;
  }
  if (["P2002", "P2003", "P2004"].includes(String(error.code))) return true;
  if (
    "message" in error &&
    typeof error.message === "string" &&
    error.message.includes("23514") &&
    error.message.includes("AcademicYear_end_after_start_check")
  ) {
    return true;
  }
  if ("meta" in error && typeof error.meta === "object" && error.meta !== null) {
    return "code" in error.meta && String(error.meta.code) === "23514";
  }
  return false;
}

test("database constraints reject invalid records and protect parent schools", async (t) => {
  t.after(async () => prisma.$disconnect());

  await t.test("duplicate school codes are rejected", async () => {
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        const code = `T-${randomUUID()}`;
        await tx.school.create({ data: { name: "Duplicate A", code } });
        await tx.school.create({ data: { name: "Duplicate B", code } });
      }),
      isConstraintError,
    );
  });

  await t.test("duplicate academic-year names per school are rejected", async () => {
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        const school = await tx.school.create({
          data: { name: "Year duplicate", code: `T-${randomUUID()}` },
        });
        const data = {
          schoolId: school.id,
          name: "Test year",
          startDate: date(2026, 4, 1),
          endDate: date(2027, 3, 31),
        };
        await tx.academicYear.create({ data });
        await tx.academicYear.create({ data });
      }),
      isConstraintError,
    );
  });

  await t.test("multiple current years per school are rejected", async () => {
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        const school = await tx.school.create({
          data: { name: "Current year", code: `T-${randomUUID()}` },
        });
        for (const [name, startYear] of [
          ["A", 2025],
          ["B", 2026],
        ] as const) {
          await tx.academicYear.create({
            data: {
              schoolId: school.id,
              name,
              startDate: date(startYear, 4, 1),
              endDate: date(startYear + 1, 3, 31),
              isCurrent: true,
            },
          });
        }
      }),
      isConstraintError,
    );
  });

  await t.test("invalid academic-year ranges are rejected", async () => {
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        const school = await tx.school.create({
          data: { name: "Invalid dates", code: `T-${randomUUID()}` },
        });
        await tx.academicYear.create({
          data: {
            schoolId: school.id,
            name: "Invalid",
            startDate: date(2027, 4, 1),
            endDate: date(2027, 3, 31),
          },
        });
      }),
      isConstraintError,
    );
  });

  await t.test("nonexistent school references are rejected", async () => {
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        await tx.academicYear.create({
          data: {
            schoolId: randomUUID(),
            name: "Orphan",
            startDate: date(2026, 4, 1),
            endDate: date(2027, 3, 31),
          },
        });
      }),
      isConstraintError,
    );
  });

  await t.test("a school with academic years cannot be deleted", async () => {
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        const school = await tx.school.create({
          data: { name: "Protected school", code: `T-${randomUUID()}` },
        });
        await tx.academicYear.create({
          data: {
            schoolId: school.id,
            name: "Protected year",
            startDate: date(2026, 4, 1),
            endDate: date(2027, 3, 31),
          },
        });
        await tx.school.delete({ where: { id: school.id } });
      }),
      isConstraintError,
    );
  });
});
