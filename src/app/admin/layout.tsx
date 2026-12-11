import AdminShell from "@/components/admin-shell";
export default function Layout({ children }: { children: React.ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
export const dynamic = "force-dynamic";
