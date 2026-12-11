import "./tour-dashboard.css";
import Dashboard from "@/components/dashboard";
import { publicDashboard, configured } from "@/lib/server-db";
import { emptySnapshot, dhakaDay } from "@/lib/dashboard";
export const dynamic = "force-dynamic";
export default async function Page() {
  const initial = await publicDashboard().catch(() => ({
    data: emptySnapshot,
    demo: !configured,
    error: true,
  }));
  return (
    <Dashboard
      initial={initial.data}
      demo={initial.demo}
      failed={"error" in initial}
      today={dhakaDay()}
    />
  );
}
