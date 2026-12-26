import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { assertDevelopmentDatabase } from "../scripts/db-target";
import { seedClasses } from "./seeds/classes";
import { seedEnrollments } from "./seeds/enrollments";
import { ensureFoundation } from "./seeds/foundation";
import { seedGuardians } from "./seeds/guardians";
import { seedSections } from "./seeds/sections";
import { seedStaff } from "./seeds/staff";
import { seedStudents } from "./seeds/students";
import { seedSubjects } from "./seeds/subjects";
import { seedTeacherAssignments } from "./seeds/teacher-assignments";
import { seedTeachers } from "./seeds/teachers";
import { seedUsers } from "./seeds/users";

const databaseUrl = assertDevelopmentDatabase();
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl.toString(), max: 3 }),
});

async function main(): Promise<void> {
  try {
    const foundation = await ensureFoundation(prisma);
    await seedUsers(prisma, foundation.schoolId);
    await seedStaff(prisma, foundation.schoolId);
    await seedTeachers(prisma, foundation.schoolId);
    await seedStudents(prisma, foundation.schoolId);
    await seedClasses(prisma, foundation.schoolId);
    await seedSections(prisma, foundation.schoolId, foundation.academicYearIds);
    await seedSubjects(prisma, foundation.schoolId);
    await seedGuardians(prisma, foundation.schoolId);
    await seedTeacherAssignments(prisma, foundation.schoolId);
    await seedEnrollments(prisma, foundation.schoolId);

    console.log(
      "Development demo seed completed: SchoolBrain Model School and deterministic school records are present.",
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Development demo seed failed.");
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

void main();
