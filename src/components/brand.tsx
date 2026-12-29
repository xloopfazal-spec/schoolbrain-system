import Link from "next/link";
import { BookOpen } from "lucide-react";

export function Brand({ inverse = false }: { inverse?: boolean }) {
  return <Link href="/" aria-label="SchoolBrain AI home" className={`inline-flex items-center gap-3 ${inverse ? "text-white" : "text-slate-900"}`}>
    <span className={`flex size-10 items-center justify-center rounded-xl ${inverse ? "bg-white/15" : "bg-indigo-600"}`}><BookOpen className="size-5 text-white" strokeWidth={2.2} /></span>
    <span className="text-lg font-semibold tracking-tight">SchoolBrain <span className={inverse ? "text-indigo-200" : "text-indigo-600"}>AI</span></span>
  </Link>;
}
