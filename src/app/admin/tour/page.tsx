import AdminLedger from "@/components/admin-ledger";
import { workspaceData } from "@/lib/admin-data";
export default async function Page() {
  const data = await workspaceData(false, "tour_settings");
  return <AdminLedger resource="tour_settings" {...data} />;
}
