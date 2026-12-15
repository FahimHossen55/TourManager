import SignupForm from "@/components/signup-form";
import { deployed, signupOpen } from "@/lib/server-db";
export const dynamic = "force-dynamic";
export default function Page() {
  return <SignupForm open={signupOpen} deployed={deployed} />;
}
