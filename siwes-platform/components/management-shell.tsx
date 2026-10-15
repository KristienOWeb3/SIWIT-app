"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import "./management-shell.css";

export type ManagementNavItem = { id: string; label: string; icon: string; shortLabel?: string };

function Icon({ name }: { name: string }) {
  return <img className="icon" src={`/icons/${name}.svg`} alt="" width={21} height={21} />;
}

export default function ManagementShell({ context, name, role, initials, items, activeId, onNavigate, intro, actions, children }: {
  context: string;
  name: string;
  role: string;
  initials: string;
  items: ManagementNavItem[];
  activeId: string;
  onNavigate: (id: string) => void;
  intro: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const activeItem = items.find((item) => item.id === activeId) ?? items[0];
  const primaryItems = items.slice(0, 3);
  const moreItems = items.slice(3);
  const date = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", day: "numeric", month: "short", year: "numeric" }).format(new Date());

  function toggleMenu() {
    setMenuOpen(!menuOpen);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function go(id: string) {
    onNavigate(id);
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  return <div className={`app-shell management-shell ${collapsed ? "is-collapsed" : ""} ${menuOpen ? "is-menu" : ""}`}>
    <aside className="sidebar">
      <div className="sidebar-header">
        <button className="identity" onClick={() => go(items[0].id)} title={name}>
          <span className="avatar">{initials}</span>
          <span className="identity-copy"><strong>{name}</strong><small>{role}</small></span>
        </button>
        <button className="collapse" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
          <svg className="sidebar-arrow" aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="m12.5 4.5-5 5.5 5 5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </div>
      <nav className="side-nav" aria-label={`${role} navigation`}>
        {items.map((item) => <button key={item.id} className={!menuOpen && activeId === item.id ? "selected" : ""} onClick={() => go(item.id)} title={item.label} aria-current={!menuOpen && activeId === item.id ? "page" : undefined}><Icon name={item.icon} /><span>{item.label}</span></button>)}
      </nav>
      <div className="side-bottom">
        <div className="management-site-links"><Link href="/"><Icon name="house" /><span>Public portal</span></Link><Link href="/sign-in"><Icon name="user" /><span>Sign out</span></Link></div>
        <div className="role-links" aria-label="Switch demo dashboard"><small>VIEW DEMO AS</small><Link href="/student">Student</Link><Link href="/workplace">Workplace</Link><Link href="/institution">Institution</Link><Link href="/business">Business</Link><Link href="/admin">Admin</Link></div>
      </div>
    </aside>
    <main className="workspace"><div className="workspace-inner">
      <div className="page-title">
        <div className="page-heading"><span className="page-context">{context}</span><div className="title-main"><button className="mobile-trigger" onClick={toggleMenu} aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen}>{menuOpen ? <span aria-hidden="true">×</span> : <span className="menu-lines" aria-hidden="true"><span /><span /><span /></span>}</button><h1>{menuOpen ? "MENU" : activeItem.label.toUpperCase()}</h1></div><p>{intro}</p></div>
        <div className="page-controls"><time>{date}</time></div>
      </div>
      {menuOpen ? <div className="mobile-menu-page"><p>More pages in your {role.toLowerCase()} dashboard.</p><nav aria-label="More dashboard pages">{items.map((item) => <button key={item.id} onClick={() => go(item.id)}><Icon name={item.icon} /><span>{item.label}</span></button>)}</nav>{actions && <div className="management-menu-actions" onClick={(event) => { if (event.target instanceof Element && event.target.closest("button")) setMenuOpen(false); }}>{actions}</div>}<div className="management-menu-links"><Link href="/workplace">Workplace supervisor</Link><Link href="/">Public portal</Link><Link href="/sign-in">Sign out</Link></div></div> : <div className="management-content">{actions && <div className="management-actions">{actions}</div>}{children}</div>}
      <footer className="workspace-footer">SIWIT app · Fictional presentation data saved in this browser</footer>
    </div></main>
    <nav className="mobile-bottom-nav" aria-label={`${role} primary navigation`}>
      <div className="mobile-nav-main">{primaryItems.map((item) => <button key={item.id} onClick={() => go(item.id)} aria-current={!menuOpen && activeId === item.id ? "page" : undefined}><Icon name={item.icon} /><span>{item.shortLabel ?? item.label}</span></button>)}</div>
      {moreItems.length === 1 ? <button className="mobile-nav-extra" onClick={() => go(moreItems[0].id)} aria-current={!menuOpen && activeId === moreItems[0].id ? "page" : undefined}><Icon name={moreItems[0].icon} /><span>{moreItems[0].shortLabel ?? moreItems[0].label}</span></button> : <button className="mobile-nav-extra" onClick={toggleMenu} aria-current={menuOpen ? "page" : undefined} aria-expanded={menuOpen}><Icon name="settings" /><span>More</span></button>}
    </nav>
  </div>;
}
