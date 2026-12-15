import AdminLedger from "@/components/admin-ledger";
import { workspaceData } from "@/lib/admin-data";
export default async function Page() {
  const data = await workspaceData(true, "payments");
  return <AdminLedger resource="payments" {...data} />;
}
