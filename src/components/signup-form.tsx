"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, UserPlus } from "lucide-react";
import Brand from "@/components/brand";
import ThemeToggle from "@/components/theme-toggle";

export default function SignupForm({ open, deployed }: { open: boolean; deployed: boolean }) {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const { email, password, confirm } = Object.fromEntries(new FormData(e.currentTarget));
    if (password !== confirm) return setMsg("The two passwords don’t match.");
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch("/api/admin-signup", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      const v = await res.json();
      if (!res.ok) throw Error(v.error);
      router.replace("/admin");
      router.refresh();
    } catch (e) {
      setMsg(e instanceof Error && e.message ? e.message : "Connection failed. Try again.");
      setBusy(false);
    }
  }

  return (
    <main className="login-page">
      <div className="login-top">
        <Link href="/" className="brand-link">
          <Brand />
        </Link>
        <ThemeToggle />
      </div>
      <div className="login-card">
        <span className="login-icon">
          <UserPlus size={22} />
        </span>
        <h1>Create an admin account</h1>
        {open ? (
          <>
            <p>
              This account is stored in your local database only. Use it to sign in and manage the tour.
            </p>
            <form className="login-form" onSubmit={submit}>
              <fieldset disabled={busy}>
                <label>
                  Email address
                  <input type="email" name="email" autoComplete="email" required />
                </label>
                <label>
                  Password
                  <input type="password" name="password" minLength={8} maxLength={72} autoComplete="new-password" required />
                  <small>At least 8 characters.</small>
                </label>
                <label>
                  Confirm password
                  <input type="password" name="confirm" minLength={8} maxLength={72} autoComplete="new-password" required />
                </label>
                {msg && (
                  <p className="notice" role="status">
                    {msg}
                  </p>
                )}
                <button className="primary">{busy ? "Creating account…" : "Create account"}</button>
              </fieldset>
            </form>
          </>
        ) : (
          <div className="setup-note" role="status">
            {deployed ? (
              <p>
                Accounts for this site can’t be created here. Ask the site owner to add you as an
                administrator.
              </p>
            ) : (
            <p>
              Admin sign-up only works with a local database. Run <code>npm run db:start</code>, restart{" "}
              <code>npm run dev</code>, and open this page again.
            </p>
            )}
          </div>
        )}
        <Link href="/admin/login" className="back-link">
          <ArrowLeft size={14} />
          Already have an account? Sign in
        </Link>
      </div>
    </main>
  );
}
