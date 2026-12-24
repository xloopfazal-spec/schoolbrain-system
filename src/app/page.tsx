import {
  BookOpen,
  GraduationCap,
  School,
  ShieldCheck,
  Users,
} from "lucide-react";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { siteConfig } from "@/config/site";

const portals = [
  {
    title: "Principal",
    description:
      "Manage students, teachers, academic records and school finances.",
    icon: ShieldCheck,
    iconStyle: "bg-indigo-100 text-indigo-700",
  },
  {
    title: "Teacher",
    description:
      "Manage attendance, homework, examinations and student progress.",
    icon: BookOpen,
    iconStyle: "bg-emerald-100 text-emerald-700",
  },
  {
    title: "Student",
    description:
      "Access homework, timetables, examination results and learning materials.",
    icon: GraduationCap,
    iconStyle: "bg-amber-100 text-amber-700",
  },
  {
    title: "Parent",
    description:
      "Follow your children's attendance, academic performance and fee records.",
    icon: Users,
    iconStyle: "bg-sky-100 text-sky-700",
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-950">

      {/* Application header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-6 py-5">

          <div className="flex size-11 items-center justify-center rounded-xl bg-indigo-600">
            <School className="size-6 text-white" />
          </div>

          <div>
            <h1 className="text-xl font-bold tracking-tight">
              {siteConfig.name}
            </h1>

            <p className="text-xs text-slate-500">
              School Management System
            </p>
          </div>

        </div>
      </header>

      {/* Main content */}
      <main className="mx-auto max-w-6xl px-6 py-16">

        <section className="mb-12 max-w-3xl">

          <p className="mb-3 text-sm font-semibold text-indigo-600">
            SCHOOL MANAGEMENT
          </p>

          <h2 className="text-4xl font-bold tracking-tight sm:text-5xl">
            Welcome to{" "}
            <span className="text-indigo-600">
              {siteConfig.name}
            </span>
          </h2>

          <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-600">
            A shared platform for managing school operations,
            teaching, learning and communication with families.
          </p>

        </section>

        {/* Portal overview */}
        <section>

          <h3 className="mb-5 text-xl font-semibold">
            School portals
          </h3>

          <div className="grid gap-5 sm:grid-cols-2">

            {portals.map((portal) => {
              const Icon = portal.icon;

              return (
                <Card
                  key={portal.title}
                  className="border-slate-200 bg-white shadow-sm"
                >
                  <CardHeader>

                    <div
                      className={`mb-3 flex size-12 items-center justify-center rounded-xl ${portal.iconStyle}`}
                    >
                      <Icon className="size-6" />
                    </div>

                    <CardTitle className="text-xl text-slate-900">
                      {portal.title} Portal
                    </CardTitle>

                  </CardHeader>

                  <CardContent>

                    <p className="leading-7 text-slate-600">
                      {portal.description}
                    </p>

                  </CardContent>
                </Card>
              );
            })}

          </div>

        </section>

      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white">

        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-3 px-6 py-5 text-sm text-slate-500">

          <span>{siteConfig.name}</span>

          <span>Version {siteConfig.version}</span>

        </div>

      </footer>

    </div>
  );
}