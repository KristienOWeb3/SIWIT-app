import Dashboard from "../dashboard";
import AccountWorkspace from "@/components/account-workspace";

export default async function InstitutionPage({ searchParams }: { searchParams: Promise<{ view?: string | string[] }> }) {
  const { view } = await searchParams;
  const path = view === "owner" || view === "staff" ? `/institution?view=${view}` : "/institution";
  return <AccountWorkspace path={path}><Dashboard role="institution" /></AccountWorkspace>;
}
