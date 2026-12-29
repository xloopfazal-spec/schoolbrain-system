import NextAuth from "next-auth";
import { authOptions } from "@/features/authentication/services/auth-options";

const handler = NextAuth(authOptions);
export { handler as GET, handler as POST };
