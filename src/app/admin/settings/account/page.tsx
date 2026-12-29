import {Suspense} from "react";
import {requireRole} from "@/features/authentication/services/authorization";
import {OwnEmail} from "@/features/authentication/components/onboarding-forms";
async function Settings(){await requireRole("ADMIN");return <main className="mx-auto max-w-md p-6"><OwnEmail/></main>}
export default function Page(){return <Suspense><Settings/></Suspense>}
