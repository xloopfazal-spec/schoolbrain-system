"use client";
import {useState} from "react";
import Link from "next/link";
import {requestRecovery} from "@/features/authentication/actions/onboarding";
export default function Recovery(){const [message,set]=useState("");return <form className="school-form" action={async data=>{try{set(await requestRecovery(data))}catch{set("Please try again later.")}}}><h2>Reset your password</h2><label>Registered email<input name="email" type="email" required/></label><button className="school-primary">Request reset link</button><p role="status">{message}</p><small>If you have no personal email, contact your school administrator.</small><Link href="/login">Return to sign in</Link></form>}
