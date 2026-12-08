import BusinessDashboard from "@/components/business-dashboard";
import AccountWorkspace from "@/components/account-workspace";

export default function BusinessPage() {
  return <AccountWorkspace path="/business"><BusinessDashboard /></AccountWorkspace>;
}
