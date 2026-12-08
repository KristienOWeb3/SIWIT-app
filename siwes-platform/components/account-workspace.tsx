"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { STORAGE_KEY_CONTRACT } from "@/lib/account-contract";
import { loadSession, routeFor, STORAGE_KEY_SESSION, type DemoSession } from "@/lib/demo-auth";

export default function AccountWorkspace({ path, children }: { path: string; children: ReactNode }) {
  const [account, setAccount] = useState<{ saved: boolean; session: DemoSession | null } | null>(null);

  useEffect(() => {
    function refresh() {
      const session = loadSession();
      let saved = !!session;
      try { saved ||= !!localStorage.getItem(STORAGE_KEY_SESSION); } catch { /* Storage can be unavailable. */ }
      setAccount({ saved, session });
    }
    function onStorage(event: StorageEvent) {
      if (event.key === STORAGE_KEY_SESSION || event.key === STORAGE_KEY_CONTRACT) refresh();
    }
    refresh();
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  if (!account) return <main className="loading">Preparing your workspace…</main>;
  if (!account.saved) return children;
  const route = account.session && routeFor(account.session);
  if (route === path || (path === "/business" && (route === "/workplace?view=owner" || route === "/workplace?view=staff"))) return children;
  return (
    <main className="loading">
      {route ? <Link href={route}>Open your account workspace</Link> : <Link href="/sign-in">Sign in again to open your workspace</Link>}
    </main>
  );
}
