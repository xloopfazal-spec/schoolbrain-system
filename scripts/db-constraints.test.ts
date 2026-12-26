import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma } from "../src/generated/prisma/client";
import { assertDevelopmentDatabase } from "./db-target";

const url = assertDevelopmentDatabase();
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: url.toString(), max: 1 }),
});
type Tx = Prisma.TransactionClient;

const date = (year: number, month: number, day: number) =>
  new Date(Date.UTC(year, month - 1, day));

function isConstraintError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const record = error as Record<string, unknown>;
  if (["P2002", "P2003", "P2004"].includes(String(record.code))) return true;
  const meta = record.meta;
  if (typeof meta === "object" && meta !== null) {
    const code = (meta as Record<string, unknown>).code;
    if (["23503", "23505", "23514"].includes(String(code))) return true;
  }
  const message = typeof record.message === "string" ? record.message : "";
  return /23503|23505|23514|_fkey|_key|_check/.test(message);
}

async function school(tx: Tx, name = "Synthetic school") {
  return tx.school.create({
    data: { name, code: `T-${randomUUID()}` },
  });
}

async function academicYear(tx: Tx, schoolId: string, suffix = "A") {
  return tx.academicYear.create({
    data: {
      schoolId,
      name: `Test ${suffix}`,
      startDate: date(2026, 4, 1),
      endDate: date(2027, 3, 31),
    },
  });
}

async function student(tx: Tx, schoolId: string, suffix = "A") {
  return tx.student.create({
    data: {
      schoolId,
      admissionNumber: `A-${randomUUID()}`,
      fullName: `Student ${suffix}`,
      admissionDate: date(2026, 4, 1),
    },
  });
}

async function guardian(tx: Tx, schoolId: string, suffix = "A") {
  return tx.guardian.create({ data: { schoolId, fullName: `Guardian ${suffix}` } });
}

async function section(tx: Tx, schoolId: string, yearId: string, suffix = "A") {
  const schoolClass = await tx.schoolClass.create({
    data: {
      schoolId,
      name: `Grade ${suffix}`,
      code: `G-${suffix}-${randomUUID()}`,
    },
  });
  return tx.section.create({
    data: { schoolId, schoolClassId: schoolClass.id, academicYearId: yearId, name: "A" },
  });
}

async function teacherGraph(tx: Tx, schoolId: string) {
  const staff = await tx.staff.create({
    data: {
      schoolId,
      employeeCode: `E-${randomUUID()}`,
      fullName: "Synthetic Teacher",
      joiningDate: date(2025, 8, 1),
      employmentType: "FULL_TIME",
      designation: "Teacher",
    },
  });
  const teacher = await tx.teacher.create({ data: { schoolId, staffId: staff.id } });
  return { staff, teacher };
}

async function expectRollback(work: (tx: Tx) => Promise<void>): Promise<void> {
  const rollback = new Error("EXPECTED_TEST_ROLLBACK");
  await assert.rejects(
    prisma.$transaction(async (tx) => {
      await work(tx);
      throw rollback;
    }),
    (error: unknown) => error === rollback,
  );
}

test("core school-management constraints and relationships", async (t) => {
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
        const owner = await school(tx);
        await academicYear(tx, owner.id);
        await academicYear(tx, owner.id);
      }),
      isConstraintError,
    );
  });

  await t.test("only one current academic year is allowed per school", async () => {
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        const owner = await school(tx);
        for (const name of ["A", "B"]) {
          await tx.academicYear.create({
            data: {
              schoolId: owner.id,
              name,
              startDate: date(2026, 4, 1),
              endDate: date(2027, 3, 31),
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
        const owner = await school(tx);
        await tx.academicYear.create({
          data: {
            schoolId: owner.id,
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
      prisma.$transaction((tx) => academicYear(tx, randomUUID())),
      isConstraintError,
    );
  });

  await t.test("schools with academic years cannot be deleted", async () => {
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        const owner = await school(tx);
        await academicYear(tx, owner.id);
        await tx.school.delete({ where: { id: owner.id } });
      }),
      isConstraintError,
    );
  });

  await t.test("duplicate school memberships are rejected", async () => {
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        const owner = await school(tx);
        const user = await tx.user.create({ data: { name: "Synthetic identity" } });
        await tx.schoolMembership.create({ data: { schoolId: owner.id, userId: user.id } });
        await tx.schoolMembership.create({ data: { schoolId: owner.id, userId: user.id } });
      }),
      isConstraintError,
    );
  });

  await t.test("duplicate membership roles are rejected", async () => {
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        const owner = await school(tx);
        const user = await tx.user.create({ data: { name: "Synthetic identity" } });
        const membership = await tx.schoolMembership.create({
          data: { schoolId: owner.id, userId: user.id },
        });
        await tx.membershipRole.create({
          data: { schoolId: owner.id, membershipId: membership.id, role: "ADMIN" },
        });
        await tx.membershipRole.create({
          data: { schoolId: owner.id, membershipId: membership.id, role: "ADMIN" },
        });
      }),
      isConstraintError,
    );
  });

  await t.test("one membership can hold multiple distinct roles", async () => {
    await expectRollback(async (tx) => {
      const owner = await school(tx);
      const user = await tx.user.create({ data: { name: "Synthetic identity" } });
      const membership = await tx.schoolMembership.create({
        data: { schoolId: owner.id, userId: user.id },
      });
      await tx.membershipRole.createMany({
        data: ["TEACHER", "ADMIN"].map((role) => ({
          schoolId: owner.id,
          membershipId: membership.id,
          role: role as "TEACHER" | "ADMIN",
        })),
      });
      assert.equal(await tx.membershipRole.count({ where: { membershipId: membership.id } }), 2);
    });
  });

  await t.test("employee codes are unique within a school", async () => {
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        const owner = await school(tx);
        const data = {
          schoolId: owner.id,
          employeeCode: "EMP-1",
          fullName: "Synthetic Employee",
          joiningDate: date(2025, 8, 1),
          employmentType: "FULL_TIME" as const,
          designation: "Office staff",
        };
        await tx.staff.create({ data });
        await tx.staff.create({ data: { ...data, fullName: "Second employee" } });
      }),
      isConstraintError,
    );
  });

  await t.test("admission numbers are unique within a school", async () => {
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        const owner = await school(tx);
        const data = {
          schoolId: owner.id,
          admissionNumber: "ADM-1",
          fullName: "Synthetic Student",
          admissionDate: date(2026, 4, 1),
        };
        await tx.student.create({ data });
        await tx.student.create({ data: { ...data, fullName: "Second student" } });
      }),
      isConstraintError,
    );
  });

  await t.test("a staff member cannot have duplicate teacher profiles", async () => {
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        const owner = await school(tx);
        const { staff } = await teacherGraph(tx, owner.id);
        await tx.teacher.create({ data: { schoolId: owner.id, staffId: staff.id } });
      }),
      isConstraintError,
    );
  });

  await t.test("guardians may link to multiple children and students to multiple guardians", async () => {
    await expectRollback(async (tx) => {
      const owner = await school(tx);
      const parent = await guardian(tx, owner.id);
      const childA = await student(tx, owner.id, "A");
      const childB = await student(tx, owner.id, "B");
      const secondParent = await guardian(tx, owner.id, "B");
      for (const [child, parentRow, relationship] of [
        [childA, parent, "FATHER"],
        [childB, parent, "FATHER"],
        [childA, secondParent, "MOTHER"],
      ] as const) {
        await tx.studentGuardian.create({
          data: {
            schoolId: owner.id,
            studentId: child.id,
            guardianId: parentRow.id,
            relationship,
          },
        });
      }
      assert.equal(await tx.studentGuardian.count({ where: { guardianId: parent.id } }), 2);
      assert.equal(await tx.studentGuardian.count({ where: { studentId: childA.id } }), 2);
    });
  });

  await t.test("duplicate student-guardian relationships are rejected", async () => {
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        const owner = await school(tx);
        const child = await student(tx, owner.id);
        const parent = await guardian(tx, owner.id);
        const data = {
          schoolId: owner.id,
          studentId: child.id,
          guardianId: parent.id,
          relationship: "OTHER" as const,
        };
        await tx.studentGuardian.create({ data });
        await tx.studentGuardian.create({ data });
      }),
      isConstraintError,
    );
  });

  await t.test("at most one guardian link can be primary for a student", async () => {
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        const owner = await school(tx);
        const child = await student(tx, owner.id);
        const parentA = await guardian(tx, owner.id, "A");
        const parentB = await guardian(tx, owner.id, "B");
        for (const parent of [parentA, parentB]) {
          await tx.studentGuardian.create({
            data: {
              schoolId: owner.id,
              studentId: child.id,
              guardianId: parent.id,
              relationship: "OTHER",
              isPrimary: true,
            },
          });
        }
      }),
      isConstraintError,
    );
  });

  await t.test("cross-school guardian relationships are rejected", async () => {
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        const schoolA = await school(tx, "School A");
        const schoolB = await school(tx, "School B");
        const child = await student(tx, schoolA.id);
        const parent = await guardian(tx, schoolB.id);
        await tx.studentGuardian.create({
          data: {
            schoolId: schoolA.id,
            studentId: child.id,
            guardianId: parent.id,
            relationship: "LEGAL_GUARDIAN",
          },
        });
      }),
      isConstraintError,
    );
  });

  await t.test("section names are unique within class and academic year", async () => {
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        const owner = await school(tx);
        const year = await academicYear(tx, owner.id);
        const schoolClass = await tx.schoolClass.create({
          data: { schoolId: owner.id, name: "Grade 7", code: "G7" },
        });
        const data = {
          schoolId: owner.id,
          schoolClassId: schoolClass.id,
          academicYearId: year.id,
          name: "A",
        };
        await tx.section.create({ data });
        await tx.section.create({ data });
      }),
      isConstraintError,
    );
  });

  await t.test("invalid section capacities are rejected", async () => {
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        const owner = await school(tx);
        const year = await academicYear(tx, owner.id);
        const row = await section(tx, owner.id, year.id);
        await tx.section.update({ where: { id: row.id }, data: { capacity: 0 } });
      }),
      isConstraintError,
    );
  });

  await t.test("the same subject can be assigned to a section only once", async () => {
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        const owner = await school(tx);
        const year = await academicYear(tx, owner.id);
        const row = await section(tx, owner.id, year.id);
        const subject = await tx.subject.create({
          data: { schoolId: owner.id, name: "Mathematics", code: "MATH" },
        });
        const data = { schoolId: owner.id, sectionId: row.id, subjectId: subject.id };
        await tx.sectionSubject.create({ data });
        await tx.sectionSubject.create({ data });
      }),
      isConstraintError,
    );
  });

  await t.test("active teacher assignments reject duplicates and allow co-teaching", async () => {
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        const owner = await school(tx);
        const year = await academicYear(tx, owner.id);
        const row = await section(tx, owner.id, year.id);
        const subject = await tx.subject.create({
          data: { schoolId: owner.id, name: "Science", code: "SCI" },
        });
        const sectionSubject = await tx.sectionSubject.create({
          data: { schoolId: owner.id, sectionId: row.id, subjectId: subject.id },
        });
        const { teacher } = await teacherGraph(tx, owner.id);
        const assignment = {
          schoolId: owner.id,
          teacherId: teacher.id,
          sectionSubjectId: sectionSubject.id,
          startDate: date(2026, 4, 1),
        };
        await tx.teacherAssignment.create({ data: assignment });
        await tx.teacherAssignment.create({ data: assignment });
      }),
      isConstraintError,
    );
    await expectRollback(async (tx) => {
      const owner = await school(tx);
      const year = await academicYear(tx, owner.id);
      const row = await section(tx, owner.id, year.id);
      const subject = await tx.subject.create({
        data: { schoolId: owner.id, name: "Art", code: "ART" },
      });
      const sectionSubject = await tx.sectionSubject.create({
        data: { schoolId: owner.id, sectionId: row.id, subjectId: subject.id },
      });
      const { teacher: teacherA } = await teacherGraph(tx, owner.id);
      const { teacher: teacherB } = await teacherGraph(tx, owner.id);
      for (const teacherRow of [teacherA, teacherB]) {
        await tx.teacherAssignment.create({
          data: {
            schoolId: owner.id,
            teacherId: teacherRow.id,
            sectionSubjectId: sectionSubject.id,
            startDate: date(2026, 4, 1),
          },
        });
      }
      assert.equal(await tx.teacherAssignment.count({ where: { sectionSubjectId: sectionSubject.id } }), 2);
    });
  });

  await t.test("teacher assignment date ranges are checked", async () => {
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        const owner = await school(tx);
        const year = await academicYear(tx, owner.id);
        const row = await section(tx, owner.id, year.id);
        const subject = await tx.subject.create({
          data: { schoolId: owner.id, name: "History", code: "HIST" },
        });
        const sectionSubject = await tx.sectionSubject.create({
          data: { schoolId: owner.id, sectionId: row.id, subjectId: subject.id },
        });
        const { teacher } = await teacherGraph(tx, owner.id);
        await tx.teacherAssignment.create({
          data: {
            schoolId: owner.id,
            teacherId: teacher.id,
            sectionSubjectId: sectionSubject.id,
            startDate: date(2026, 8, 1),
            endDate: date(2026, 7, 31),
          },
        });
      }),
      isConstraintError,
    );
  });

  await t.test("active enrollments reject a second class in the same year", async () => {
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        const owner = await school(tx);
        const year = await academicYear(tx, owner.id);
        const sectionA = await section(tx, owner.id, year.id, "A");
        const sectionB = await section(tx, owner.id, year.id, "B");
        const child = await student(tx, owner.id);
        const data = {
          schoolId: owner.id,
          studentId: child.id,
          academicYearId: year.id,
          rollNumber: "1",
          enrollmentDate: date(2026, 4, 1),
        };
        await tx.enrollment.create({ data: { ...data, sectionId: sectionA.id } });
        await tx.enrollment.create({ data: { ...data, sectionId: sectionB.id } });
      }),
      isConstraintError,
    );
  });

  await t.test("active roll numbers are unique within a section", async () => {
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        const owner = await school(tx);
        const year = await academicYear(tx, owner.id);
        const row = await section(tx, owner.id, year.id);
        const common = {
          schoolId: owner.id,
          sectionId: row.id,
          academicYearId: year.id,
          rollNumber: "1",
          enrollmentDate: date(2026, 4, 1),
        };
        const first = await student(tx, owner.id, "A");
        const second = await student(tx, owner.id, "B");
        await tx.enrollment.create({ data: { ...common, studentId: first.id } });
        await tx.enrollment.create({ data: { ...common, studentId: second.id } });
      }),
      isConstraintError,
    );
  });

  await t.test("section transfer history preserves the old enrollment", async () => {
    await expectRollback(async (tx) => {
      const owner = await school(tx);
      const year = await academicYear(tx, owner.id);
      const sectionA = await section(tx, owner.id, year.id, "A");
      const sectionB = await section(tx, owner.id, year.id, "B");
      const child = await student(tx, owner.id);
      const old = await tx.enrollment.create({
        data: {
          schoolId: owner.id,
          studentId: child.id,
          sectionId: sectionA.id,
          academicYearId: year.id,
          rollNumber: "1",
          enrollmentDate: date(2026, 4, 1),
          endDate: date(2026, 8, 15),
          status: "TRANSFERRED",
        },
      });
      await tx.enrollment.create({
        data: {
          schoolId: owner.id,
          studentId: child.id,
          sectionId: sectionB.id,
          academicYearId: year.id,
          rollNumber: "2",
          enrollmentDate: date(2026, 8, 16),
          status: "ACTIVE",
        },
      });
      assert.equal(await tx.enrollment.count({ where: { studentId: child.id } }), 2);
      assert.equal((await tx.enrollment.findUniqueOrThrow({ where: { id: old.id } })).status, "TRANSFERRED");
    });
  });

  await t.test("students with enrollment history cannot be deleted", async () => {
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        const owner = await school(tx);
        const year = await academicYear(tx, owner.id);
        const row = await section(tx, owner.id, year.id);
        const child = await student(tx, owner.id);
        await tx.enrollment.create({
          data: {
            schoolId: owner.id,
            studentId: child.id,
            sectionId: row.id,
            academicYearId: year.id,
            rollNumber: "1",
            enrollmentDate: date(2026, 4, 1),
            status: "COMPLETED",
          },
        });
        await tx.student.delete({ where: { id: child.id } });
      }),
      isConstraintError,
    );
  });

  await t.test("enrollment date ranges are checked", async () => {
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        const owner = await school(tx);
        const year = await academicYear(tx, owner.id);
        const row = await section(tx, owner.id, year.id);
        const child = await student(tx, owner.id);
        await tx.enrollment.create({
          data: {
            schoolId: owner.id,
            studentId: child.id,
            sectionId: row.id,
            academicYearId: year.id,
            rollNumber: "1",
            enrollmentDate: date(2026, 8, 1),
            endDate: date(2026, 7, 31),
          },
        });
      }),
      isConstraintError,
    );
  });

  await t.test("cross-school class and academic-year references are rejected", async () => {
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        const schoolA = await school(tx, "School A");
        const schoolB = await school(tx, "School B");
        const yearA = await academicYear(tx, schoolA.id);
        const classB = await tx.schoolClass.create({
          data: { schoolId: schoolB.id, name: "Grade 1", code: "G1" },
        });
        await tx.section.create({
          data: {
            schoolId: schoolA.id,
            schoolClassId: classB.id,
            academicYearId: yearA.id,
            name: "A",
          },
        });
      }),
      isConstraintError,
    );
  });
});
