"use client";

import Link from "next/link";
import { Fragment, useState, type ReactNode } from "react";
import "./management-shell.css";
import "@/app/redesign-layout.css";
import SampleBar from "./sample-bar";

export type ManagementNavItem = { id: string; label: string; icon: string; shortLabel?: string; group?: string };

function Icon({ name }: { name: string }) {
  return <img className="icon" src={`/icons/${name}.svg`} alt="" width={21} height={21} />;
}

/** Business and admin workspace shell: dark side rail with the organisation card,
 *  text navigation and the account at the foot; page title across the top. */
export default function ManagementShell({ context, name, role, initials, items, activeId, onNavigate, org, sideExtra, headerAction, actions, children }: {
  context: string;
  name: string;
  role: string;
  initials: string;
  items: ManagementNavItem[];
  activeId: string;
  onNavigate: (id: string) => void;
  /** Kept for callers; the redesigned header has no intro line. */
  intro?: string;
  /** Organisation card at the top of the side rail. */
  org?: { name: string; lines: string[] };
  /** Extra block under the navigation, such as the Advanced box. */
  sideExtra?: ReactNode;
  headerAction?: ReactNode;
  /** Demo-only controls, shown quietly at the foot of the page. */
  actions?: ReactNode;
  children: ReactNode;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const activeItem = items.find((item) => item.id === activeId) ?? items[0];
  const tabs = items.length > 4 ? items.slice(0, 3) : items;
  const hasMore = items.length > 4;

  function toggleMenu() {
    setMenuOpen(!menuOpen);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function go(id: string) {
    onNavigate(id);
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  const selected = (id: string) => !menuOpen && activeId === id;

  return <div className={`app-shell management-shell rd-shell rd-mshell ${menuOpen ? "is-menu" : ""}`}>
    <aside className="rd-side no-print" aria-label={`${role} menu`}>
      <Link href="/" className="rd-brand"><span className="rd-brand-mark" aria-hidden="true">S</span>SIWIT</Link>
      <div className="rd-org"><strong>{org?.name ?? name}</strong>{(org?.lines ?? [role]).map((line) => <small key={line}>{line}</small>)}</div>
      <nav className="rd-side-nav" aria-label={`${role} navigation`}>
        {items.map((item, index) => <Fragment key={item.id}>{item.group && item.group !== items[index - 1]?.group && <span className="rd-nav-label">{item.group}</span>}<button className={selected(item.id) ? "selected" : ""} aria-current={selected(item.id) ? "page" : undefined} onClick={() => go(item.id)}>{item.label}</button></Fragment>)}
      </nav>
      {sideExtra}
      <div className="rd-side-foot">
        <details className="rd-demo"><summary>View demo as</summary><div><Link href="/student">Student</Link><Link href="/workplace">Workplace</Link><Link href="/institution">Institution</Link><Link href="/business">Business</Link><Link href="/admin">Admin</Link><Link href="/sign-in">Sign out</Link></div></details>
        <div className="rd-account"><span className="avatar">{initials}</span><span><strong>{name}</strong><small>{role}</small></span></div>
      </div>
    </aside>
    <main className="workspace"><div className="workspace-inner">
      <SampleBar />
      <header className="rd-topbar">
        <button className="mobile-trigger rd-menu-btn" onClick={toggleMenu} aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen}>{menuOpen ? <span aria-hidden="true">×</span> : <span className="menu-lines" aria-hidden="true"><span /><span /><span /></span>}</button>
        <div className="rd-topbar-copy"><span className="rd-topbar-context">{context}</span><h1>{menuOpen ? "Menu" : activeItem.label.replace(/ · \d+$/, "")}</h1></div>
        {headerAction && <div className="rd-topbar-actions">{headerAction}</div>}
      </header>
      {menuOpen ? <div className="mobile-menu-page"><nav aria-label="All dashboard pages">{items.map((item) => <button key={item.id} onClick={() => go(item.id)}><Icon name={item.icon} /><span>{item.label}</span></button>)}</nav>{sideExtra && <div className="rd-menu-extra">{sideExtra}</div>}<div className="management-menu-links"><Link href="/">Public site</Link><Link href="/sign-in">Sign out</Link></div></div> : <div className="management-content">{children}{actions && <details className="rd-demo-strip no-print"><summary>Demo controls</summary><div>{actions}</div></details>}</div>}
    </div></main>
    <nav className="mobile-bottom-nav rd-tabbar no-print" aria-label={`${role} primary navigation`} style={{ ["--tabs" as string]: tabs.length + (hasMore ? 1 : 0) }}>
      {tabs.map((item) => <button key={item.id} onClick={() => go(item.id)} aria-current={selected(item.id) ? "page" : undefined}><Icon name={item.icon} /><span>{item.shortLabel ?? item.label}</span></button>)}
      {hasMore && <button onClick={toggleMenu} aria-current={menuOpen ? "page" : undefined} aria-expanded={menuOpen}><Icon name="settings" /><span>More</span></button>}
    </nav>
  </div>;
}
