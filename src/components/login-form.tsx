"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, DatabaseZap, LockKeyhole } from "lucide-react";
import Brand from "@/components/brand";
import ThemeToggle from "@/components/theme-toggle";
export default function Login({
  recovery,
  connected = true,
}: {
  recovery?: string;
  connected?: boolean;
}) {
  const router = useRouter();
  const [mode, setMode] = useState(recovery === "ready" ? "password" : "login"),
    [msg, setMsg] = useState(
      recovery === "expired"
        ? "This recovery link has expired. Request a new link."
        : "",
    ),
    [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMsg("");
    const values = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        body: JSON.stringify({ ...values, action: mode }),
      });
      const v = await res.json();
      if (!res.ok) throw Error(v.error);
      if (mode === "reset")
        setMsg(
          "If this address is registered, a recovery link will arrive by email.",
        );
      else router.replace("/admin");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Connection failed. Try again.");
    } finally {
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
          <LockKeyhole size={22} />
        </span>
        <h1>
          {mode === "reset"
            ? "Reset password"
            : mode === "password"
              ? "Choose a new password"
              : "Administrator sign in"}
        </h1>
        <p>
          {mode === "reset"
            ? "Enter your administrator email to request a recovery link."
            : "Manage the tour’s shared fund and financial records."}
        </p>
        {!connected && (
          <div className="setup-note" role="status">
            <b>
              <DatabaseZap size={16} /> Admin sign-in isn’t connected yet
            </b>
            <p>
              There is no default login. The admin account lives in your own
              Supabase project:
            </p>
            <ol>
              <li>
                Create a free project at supabase.com, then add your admin user
                under <i>Authentication → Users</i> (tick Auto Confirm).
              </li>
              <li>
                Put that email in <code>supabase/setup.sql</code> and run the
                file in the Supabase <i>SQL Editor</i>.
              </li>
              <li>
                Run <code>npm run setup</code>, paste the project URL and anon
                key, and restart the app.
              </li>
            </ol>
            <p>Then sign in here with the email and password you chose.</p>
          </div>
        )}
        <form key={mode} className="login-form" onSubmit={submit}>
          <fieldset disabled={!connected}>
          {mode !== "password" && (
            <label>
              Email address
              <input type="email" name="email" autoComplete="email" required />
            </label>
          )}
          {mode !== "reset" && (
            <label>
              {mode === "password" ? "New password" : "Password"}
              <input
                type="password"
                name="password"
                minLength={mode === "password" ? 8 : 1}
                autoComplete={
                  mode === "password" ? "new-password" : "current-password"
                }
                required
              />
            </label>
          )}
          {msg && (
            <p className="notice" role="status">
              {msg}
            </p>
          )}
          <button className="primary" disabled={busy || !connected}>
            {busy
              ? "Please wait…"
              : mode === "reset"
                ? "Send recovery email"
                : mode === "password"
                  ? "Save password"
                  : "Sign in"}
          </button>
          </fieldset>
        </form>
        <button
          className="text-btn"
          onClick={() => {
            setMode(mode === "login" ? "reset" : "login");
            setMsg("");
          }}
        >
          {mode === "login" ? "Forgot password?" : "Back to sign in"}
        </button>
        <Link href="/" className="back-link">
          <ArrowLeft size={14} />
          Public dashboard
        </Link>
      </div>
    </main>
  );
}
