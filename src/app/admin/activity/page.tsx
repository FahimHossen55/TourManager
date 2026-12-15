import AdminLedger from "@/components/admin-ledger";
import { workspaceData } from "@/lib/admin-data";
export default async function Page() {
  const data = await workspaceData(false, "activity_events");
  return <AdminLedger resource="activity_events" {...data} />;
}
