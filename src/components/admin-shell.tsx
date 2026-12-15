"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Activity,
  LayoutDashboard,
  ReceiptText,
  Users,
  Settings,
  FileText,
  Wallet,
  LogOut,
  Menu,
  ArrowUpRight,
} from "lucide-react";
import Brand from "./brand";
import ThemeToggle from "./theme-toggle";
const links = [
  ["", "Overview", LayoutDashboard],
  ["tour", "Tour settings", Settings],
  ["members", "Members", Users],
  ["expenses", "Expenses", ReceiptText],
  ["payments", "Payments", Wallet],
  ["reports", "Reports & exports", FileText],
  ["activity", "Activity", Activity],
] as const;
export default function AdminShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const path = usePathname(),
    [open, setOpen] = useState(false),
    [error, setError] = useState("");
  if (path === "/admin/login" || path === "/admin/signup") return children;
  return (
    <div className="workspace">
      {open && (
        <button
          className="shade"
          aria-label="Close menu"
          onClick={() => setOpen(false)}
        />
      )}
      <aside className={"side " + (open ? "opened" : "")}>
        <Link className="brand-link" href="/admin" onClick={() => setOpen(false)}>
          <Brand />
        </Link>
        <div className="side-rule" />
        <div className="side-label">ADMIN WORKSPACE</div>
        <nav>
          {links.map(([slug, label, Icon]) => {
            const href = "/admin" + (slug ? "/" + slug : "");
            return (
              <Link
                className={path === href ? "selected" : ""}
                aria-current={path === href ? "page" : undefined}
                key={href}
                href={href}
                onClick={() => setOpen(false)}
              >
                <Icon size={18} />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="side-bottom">
          <div className="side-rule" />
          <button
            className="admin-link"
            onClick={async () => {
              try {
                const r = await fetch("/api/auth", {
                  method: "POST",
                  body: JSON.stringify({ action: "logout" }),
                });
                if (!r.ok) throw Error();
                // Full page load: drops every cached admin page from the browser.
                window.location.replace("/admin/login");
              } catch {
                setError("Sign-out failed. Please try again.");
              }
            }}
          >
            <LogOut size={17} />
            Sign out
          </button>
        </div>
      </aside>
      <div className="main-wrap">
        <header className="topbar">
          <button
            className="mobile-menu icon-button"
            aria-label="Open menu"
            onClick={() => setOpen(true)}
          >
            <Menu size={20} />
          </button>
          <div className="crumb">Admin workspace</div>
          <div className="top-actions">
            <ThemeToggle />
            <Link href="/" className="share">
              Public dashboard <ArrowUpRight size={15} />
            </Link>
          </div>
        </header>
        <main className="canvas admin-content">
          {error && <p role="alert">{error}</p>}
          {children}
        </main>
      </div>
    </div>
  );
}
