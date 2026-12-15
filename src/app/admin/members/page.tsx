import AdminLedger from "@/components/admin-ledger";
import { workspaceData } from "@/lib/admin-data";
export default async function Page() {
  const data = await workspaceData(false, "members");
  return <AdminLedger resource="members" {...data} />;
}
