import Dashboard from "../dashboard";
import BusinessDashboard from "@/components/business-dashboard";
import AccountWorkspace from "@/components/account-workspace";

export default async function WorkplacePage({ searchParams }: { searchParams: Promise<{ view?: string | string[] }> }) {
  const { view } = await searchParams;
  if (view === "owner" || view === "staff") {
    return <AccountWorkspace path={`/workplace?view=${view}`}><BusinessDashboard /></AccountWorkspace>;
  }
  return <AccountWorkspace path="/workplace?view=supervisor"><Dashboard role="supervisor" /></AccountWorkspace>;
}
