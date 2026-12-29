import "server-only";
import { redirect } from "next/navigation";
import { getCurrentMembership } from "@/features/authentication/services/authorization";
import { getDb } from "@/lib/db";
import type { UserRole } from "@/config/roles";

export async function getPortalData(role: UserRole) {
  const membership = await getCurrentMembership();
  if (!membership) redirect("/login");
  if (!membership.roles.some((entry) => entry.role === role)) redirect("/unauthorized");
  const db = getDb(), schoolId = membership.schoolId;
  const [school, user, year] = await Promise.all([
    db.school.findUniqueOrThrow({ where: { id: schoolId }, select: { name: true } }),
    db.user.findUniqueOrThrow({ where: { id: membership.userId }, select: { name: true } }),
    db.academicYear.findFirst({ where: { schoolId, isCurrent: true }, select: { id: true, name: true } }),
  ]);
  const base = { school: school.name, name: user.name, year: year?.name ?? "Not set", role };
  if (role === "ADMIN") {
    const [students, teachers, guardians, sections] = await Promise.all([
      db.student.count({ where: { schoolId, status: "ACTIVE" } }), db.teacher.count({ where: { schoolId } }),
      db.guardian.count({ where: { schoolId, isActive: true } }), year ? db.section.count({ where: { schoolId, academicYearId: year.id, isActive: true } }) : 0,
    ]);
    return { ...base, kind: "ADMIN" as const, stats: [ { label: "Active students", value: students }, { label: "Teachers", value: teachers }, { label: "Active guardians", value: guardians }, { label: "Current sections", value: sections } ] };
  }
  if (role === "TEACHER") {
    const teacher = await db.teacher.findFirst({ where: { schoolId, staff: { membershipId: membership.id } }, select: { id: true } });
    const teaching = teacher && year ? await db.teacherAssignment.findMany({
      where: { schoolId, teacherId: teacher.id, status: "ACTIVE", sectionSubject: { section: { academicYearId: year.id } } },
      select: { sectionSubject: { select: { subject: { select: { name: true } }, section: { select: { id: true, name: true, schoolClass: { select: { name: true } } } } } } },
    }) : [];
    const assignments = teaching.map(({ sectionSubject: item }) => ({ sectionId: item.section.id, section: `${item.section.schoolClass.name} · ${item.section.name}`, subject: item.subject.name }));
    const students = assignments.length ? await db.enrollment.findMany({ where: { schoolId, status: "ACTIVE", sectionId: { in: assignments.map((x) => x.sectionId) } }, distinct: ["studentId"], select: { studentId: true } }) : [];
    return { ...base, kind: "TEACHER" as const, assignments, studentCount: students.length };
  }
  if (role === "STUDENT") {
    const student = await db.student.findFirst({ where: { schoolId, membershipId: membership.id }, select: { id: true, fullName: true, admissionNumber: true } });
    const enrollment = student && year ? await db.enrollment.findFirst({
      where: { schoolId, studentId: student.id, academicYearId: year.id, status: "ACTIVE" },
      select: { section: { select: { name: true, schoolClass: { select: { name: true } }, subjects: { select: { subject: { select: { name: true } } } } } } },
    }) : null;
    return { ...base, kind: "STUDENT" as const, student: student ? { name: student.fullName, admission: student.admissionNumber, className: enrollment ? `${enrollment.section.schoolClass.name} · ${enrollment.section.name}` : "No current enrollment", subjects: enrollment?.section.subjects.map((x) => x.subject.name).sort() ?? [] } : null };
  }
  const guardian = await db.guardian.findFirst({ where: { schoolId, membershipId: membership.id, isActive: true }, select: { students: { where: { hasPortalAccess: true }, select: { canViewAcademic: true, student: { select: { id: true, fullName: true } } } } } });
  const academicIds = guardian?.students.filter((link) => link.canViewAcademic).map((link) => link.student.id) ?? [];
  const enrollments = academicIds.length && year ? await db.enrollment.findMany({ where: { schoolId, studentId: { in: academicIds }, status: "ACTIVE", academicYearId: year.id }, select: { studentId: true, section: { select: { name: true, schoolClass: { select: { name: true } } } } } }) : [];
  const children = guardian?.students.map((link) => { const enrollment = enrollments.find((item) => item.studentId === link.student.id); return { id: link.student.id, name: link.student.fullName, canViewAcademic: link.canViewAcademic, className: enrollment ? `${enrollment.section.schoolClass.name} · ${enrollment.section.name}` : null }; }) ?? [];
  return { ...base, year: children.some((child) => child.canViewAcademic) ? base.year : "Not available", kind: "PARENT" as const, children };
}
