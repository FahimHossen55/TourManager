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
  signup = false,
  deployed = false,
}: {
  recovery?: string;
  connected?: boolean;
  signup?: boolean;
  deployed?: boolean;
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
        {!connected && deployed && (
          <div className="setup-note" role="status">
            <b>
              <DatabaseZap size={16} /> Sign-in isn’t available yet
            </b>
            <p>
              This site hasn’t been connected to its database. Administrator access is managed by the site
              owner.
            </p>
          </div>
        )}
        {!connected && !deployed && (
          <div className="setup-note" role="status">
            <b>
              <DatabaseZap size={16} /> Admin sign-in isn’t connected yet
            </b>
            <p>There is no default login. To create your own admin account:</p>
            <ol>
              <li>
                Make sure Docker is running, then run <code>npm run db:start</code>.
              </li>
              <li>
                Restart <code>npm run dev</code>.
              </li>
              <li>
                Open <code>/admin/signup</code> and create your account.
              </li>
            </ol>
            <p>Then sign in here with that email and password.</p>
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
        {signup && mode === "login" && (
          <Link href="/admin/signup" className="text-btn">
            New here? Create an admin account
          </Link>
        )}
        <Link href="/" className="back-link">
          <ArrowLeft size={14} />
          Public dashboard
        </Link>
      </div>
    </main>
  );
}
