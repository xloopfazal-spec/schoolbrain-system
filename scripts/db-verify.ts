import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { assertDevelopmentDatabase } from "./db-target";

const url = assertDevelopmentDatabase();
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: url.toString(), max: 1 }),
});

async function main(): Promise<void> {
  try {
    const school = await prisma.school.findUnique({
      where: { code: "SBMS-001" },
      include: { academicYears: { orderBy: { startDate: "asc" } } },
    });

    if (!school) throw new Error("Development school SBMS-001 was not found.");
    const currentYears = school.academicYears.filter((year) => year.isCurrent);
    const expectedDates = [
      ["2024-2025", "2024-04-01", "2025-03-31"],
      ["2025-2026", "2025-04-01", "2026-03-31"],
      ["2026-2027", "2026-04-01", "2027-03-31"],
    ];
    const dateStorageValid = expectedDates.every(([name, start, end]) => {
      const year = school.academicYears.find((item) => item.name === name);
      return (
        year?.startDate.toISOString().slice(0, 10) === start &&
        year.endDate.toISOString().slice(0, 10) === end
      );
    });
    const relationshipsValid = school.academicYears.every(
      (year) => year.schoolId === school.id,
    );
    const currentYear = currentYears[0]?.name ?? "none";
    const status =
      school.name === "SchoolBrain Model School" &&
      school.city === "Karachi" &&
      school.currency === "PKR" &&
      school.timeZone === "Asia/Karachi" &&
      school.academicYears.length === 3 &&
      currentYears.length === 1 &&
      currentYear === "2026-2027" &&
      dateStorageValid &&
      relationshipsValid;

    console.log("Database connection: verified development database");
    console.log(`School: ${school.name}`);
    console.log(`School code: ${school.code}`);
    console.log(`City: ${school.city}`);
    console.log(`Currency: ${school.currency.trim()}`);
    console.log(`Academic years: ${school.academicYears.length}`);
    console.log(`Current academic year: ${currentYear}`);
    console.log(`Academic-year dates: ${dateStorageValid ? "verified" : "failed"}`);
    console.log(
      `School-year relationships: ${relationshipsValid ? "verified" : "failed"}`,
    );
    if (!status)
      throw new Error("Seeded development records do not match the expected values.");
  } catch (error) {
    console.error(
      error instanceof Error ? error.message : "Database verification failed.",
    );
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

void main();
