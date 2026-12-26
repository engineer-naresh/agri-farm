import { AdminPaymentSettingsView } from "@/components/AdminPaymentSettingsView";
import { AdminShell } from "@/components/AdminShell";

export default function AdminPaymentSettingsPage() {
  return (
    <AdminShell activeKey="payment-settings">
      <AdminPaymentSettingsView />
    </AdminShell>
  );
}
