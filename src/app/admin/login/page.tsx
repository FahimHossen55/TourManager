import LoginForm from "@/components/login-form";
import { configured, deployed, signupOpen } from "@/lib/server-db";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ recovery?: string }>;
}) {
  return (
    <LoginForm
      recovery={(await searchParams).recovery}
      connected={configured}
      signup={signupOpen}
      deployed={deployed}
    />
  );
}
