"use client";

import { DAILY_ENTRY_MAX_CHARS } from "@/lib/entry-limits";
import { addDays, buildWeek, weekNumber, DAY_STATUS_LABEL, mondayOf, totalWeeks, WEEK_STATUS_LABEL, weeksSoFar, type TrainingWeek, type WeekStatus } from "@/lib/training-weeks";
import "./redesign-layout.css";
import Link from "next/link";
import { Fragment, useEffect, useMemo, useState, type ChangeEvent, type ReactNode } from "react";
import { initialDemoState, loadDemoState, missingEvidenceWeeks, reduceDemo, saveDemoState, studentAnnouncements, type DemoAction, type DemoEntry, type DemoState } from "@/lib/demo";
import { inviteAccount, loadAccounts, loadSession, revokeAccount, saveAccounts, STORAGE_KEY_SESSION, type AccountAccess, type DemoAccount } from "@/lib/demo-auth";
import { duplicateEvidenceWeek } from "@/lib/evidence";
import { loadContractState, STORAGE_KEY_CONTRACT, type AccountContractState } from "@/lib/account-contract";
import { acceptSupervisionCode, canSupervisorReviewDate, createSupervisionCode, currentDemoPlacement, declineSupervisionCode, hashSupervisionCode, listSupervisionTargets, previewSupervisionCode, revokeSupervisionCode, type SupervisionPreview } from "@/lib/supervision";
import LogbookDocument from "./logbook-document";
import SignaturePad from "./signature-pad";
import { StudentReviewWaiting, SupervisorWhatsAppPanel } from "@/components/whatsapp-review-panel";
import SampleBar from "@/components/sample-bar";

type Role = "student" | "supervisor" | "institution";
type Section = "dashboard" | "workplaces" | "center" | "logbook" | "attendance" | "reviews" | "students" | "reports" | "billing" | "profile" | "guide" | "roster" | "announcements" | "presentation" | "team" | "menu";
type NavItem = { id: Section; label: string; icon: string; group?: string };
type Upload = { name: string; dataUrl: string; date?: string };
const nav: Record<Role, NavItem[]> = {
  // Phone first: four tabs. Notices and profile open from the header.
  student: [
    { id: "dashboard", label: "Home", icon: "house" }, { id: "center", label: "Placement", icon: "location-pin" },
    { id: "logbook", label: "Logbook", icon: "book-open" }, { id: "reports", label: "Completion", icon: "clipboard" },
  ],
  supervisor: [
    // Phone first: three tabs. Account pages open from the menu.
    { id: "dashboard", label: "To review", icon: "clipboard" }, { id: "students", label: "Students", icon: "users" },
    { id: "center", label: "Add student", icon: "user" }, { id: "team", label: "Account and review messages", icon: "settings" },
  ],
  institution: [
    { id: "dashboard", label: "Training progress", icon: "chart" }, { id: "students", label: "Students", icon: "users" }, { id: "announcements", label: "Notices", icon: "bell" },
    { id: "roster", label: "Roster", icon: "user", group: "SETTINGS" }, { id: "team", label: "Staff and access", icon: "settings", group: "SETTINGS" }, { id: "billing", label: "Billing", icon: "wallet", group: "SETTINGS" },
  ],
};
const roleName: Record<Role, string> = { student: "Amara Okafor", supervisor: "Workplace", institution: "Palmgrove University" };
const roleSub: Record<Role, string> = { student: "", supervisor: "Workplace", institution: "Institution" };
const roleAvatar: Record<Role, string> = { student: "AO", supervisor: "WS", institution: "CU" };
const profileKey: Record<Role, string> = { student: "siwapp-student-photo-v1", supervisor: "siwapp-business-logo-v1", institution: "siwapp-institution-logo-v1" };

function todayInLagos() {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}
function pretty(date?: string) {
  if (!date) return "Pending";
  const parsed = new Date(`${date}T12:00:00Z`);
  return Number.isNaN(parsed.getTime()) ? date : parsed.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
function shortDate(date?: string) {
  if (!date) return "";
  const parsed = new Date(`${date}T12:00:00Z`);
  return Number.isNaN(parsed.getTime()) ? date : parsed.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}
function longDay(date: string) {
  const parsed = new Date(`${date}T12:00:00Z`);
  return Number.isNaN(parsed.getTime()) ? date : parsed.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
}
function weekdayName(date: string) {
  const parsed = new Date(`${date}T12:00:00Z`);
  return Number.isNaN(parsed.getTime()) ? date : parsed.toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });
}
function weekRange(start: string) { const end = addDays(start, 4); return start.slice(0, 7) === end.slice(0, 7) ? `${Number(start.slice(8))}–${shortDate(end)}` : `${shortDate(start)}–${shortDate(end)}`; }
function initialsOf(name: string) { return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join(""); }
const weekTone: Record<WeekStatus, string> = { signed: "is-done", waiting: "", returned: "is-attention", in_progress: "is-quiet", not_started: "is-later" };
function WeekPill({ week }: { week: TrainingWeek }) { return <span className={`rd-pill ${weekTone[week.status]}`}>{WEEK_STATUS_LABEL[week.status]}</span>; }
function StepMark({ tone }: { tone: "done" | "attention" | "waiting" | "later" }) { return <span className="rd-step-mark" aria-hidden="true">{tone === "done" ? "✓" : tone === "attention" ? "!" : ""}</span>; }
function weekStart(date: string) {
  const day = new Date(`${date}T00:00:00Z`); day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7)); return day.toISOString().slice(0, 10);
}
function Icon({ name, size = 21 }: { name: string; size?: number }) { return <img className="icon" src={`/icons/${name}.svg`} alt="" width={size} height={size} />; }
function MenuIcon() { return <span className="menu-lines" aria-hidden="true"><span /><span /><span /></span>; }
function SidebarArrow() { return <svg className="sidebar-arrow" aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="m12.5 4.5-5 5.5 5 5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>; }
function Badge({ value }: { value: string }) {
  const tone = ["active", "approved", "confirmed", "complete", "paid"].includes(value) ? "success" : ["pending", "desired", "accepted", "submitted", "draft"].includes(value) ? "waiting" : ["open", "disputed", "needs_changes", "inactive"].includes(value) ? "alert" : "neutral";
  return <span className={`badge ${tone}`}>{value.replaceAll("_", " ")}</span>;
}
function Empty({ title, children }: { title: string; children?: ReactNode }) { return <div className="empty-state"><Icon name="document" size={36} /><strong>{title}</strong><span>{children}</span></div>; }
function Panel({ title, eyebrow, action, children, className = "" }: { title?: string; eyebrow?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`panel ${className}`}><div className="panel-top"><div>{eyebrow && <span className="eyebrow">{eyebrow}</span>}{title && <h2>{title}</h2>}</div>{action}</div>{children}</section>;
}
function Avatar({ src, fallback, size = "normal" }: { src?: string; fallback: string; size?: "normal" | "large" }) {
  return <span className={`avatar ${size === "large" ? "large" : ""}`}>{src ? <img src={src} alt="" /> : fallback}</span>;
}
function DemoSwitcher({ role, onGuide }: { role: Role; onGuide: () => void }) {
  const dashboards: { role: Role; label: string; description: string; href: string; icon: string }[] = [
    { role: "student", label: "Student", description: "Daily training record", href: "/student", icon: "user" },
    { role: "supervisor", label: "Workplace", description: "Student reviews", href: "/workplace", icon: "briefcase" },
    { role: "institution", label: "Institution", description: "School oversight", href: "/institution", icon: "school" },
  ];
  return <Panel title="Explore the three dashboards" eyebrow="DEMO ONLY" className="demo-dashboard-panel">
    <p className="lead">Switch roles to present the complete training flow. This does not change a real account.</p>
    <nav className="demo-switcher" aria-label="Switch demo dashboard">{dashboards.map((item) => <Link key={item.role} href={item.href} aria-current={role === item.role ? "page" : undefined}><Icon name={item.icon} size={23} /><span><strong>{item.label}</strong><small>{item.description}</small></span>{role === item.role && <b>Current</b>}</Link>)}</nav>
    <button className="text-link demo-guide-link" onClick={onGuide}>Open demo guide</button>
  </Panel>;
}

export default function Dashboard({ role }: { role: Role }) {
  const [state, setState] = useState<DemoState | null>(null);
  const [section, setSection] = useState<Section>("dashboard");
  const [collapsed, setCollapsed] = useState(false);
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [stateFilter, setStateFilter] = useState("All states");
  const [entryDate, setEntryDate] = useState("");
  const [summary, setSummary] = useState("");
  const [skills, setSkills] = useState("");
  const [feedback, setFeedback] = useState("");
  const [weeklyDrafts, setWeeklyDrafts] = useState<Partial<Record<string, { name: string; comment: string; signature: string }>>>({});
  const [signingWeek, setSigningWeek] = useState<string | null>(null);
  const [institutionExportReady, setInstitutionExportReady] = useState(false);
  const [institutionViewing, setInstitutionViewing] = useState(false);
  const [contract, setContract] = useState<AccountContractState | null>(null);
  const [actorEmail, setActorEmail] = useState("");
  const [targetKey, setTargetKey] = useState("");
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState("");
  const [scheduledDays, setScheduledDays] = useState(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]);
  const [consent, setConsent] = useState(false);
  const [previousEndsOn, setPreviousEndsOn] = useState("");
  const [schoolPermission, setSchoolPermission] = useState(false);
  const [generatedCode, setGeneratedCode] = useState("");
  const [enteredSupervisionCode, setEnteredSupervisionCode] = useState("");
  const [supervisionPreview, setSupervisionPreview] = useState<SupervisionPreview | null>(null);
  const [previewHash, setPreviewHash] = useState("");
  const [codeBusy, setCodeBusy] = useState(false);
  const [rosterEmail, setRosterEmail] = useState("");
  const [rosterNumber, setRosterNumber] = useState("");
  const [rosterDepartment, setRosterDepartment] = useState("");
  const [completionCode, setCompletionCode] = useState("");
  const [completionEntered, setCompletionEntered] = useState("");
  const [studentPreview, setStudentPreview] = useState("Amara Okafor");
  const [announcementTitle, setAnnouncementTitle] = useState("");
  const [announcementBody, setAnnouncementBody] = useState("");
  const [announcementAuthor, setAnnouncementAuthor] = useState("");
  const [supervisorPhoto, setSupervisorPhoto] = useState("");
  const [slidePhotoConsent, setSlidePhotoConsent] = useState(false);
  const [photos, setPhotos] = useState<Record<Role, string>>({ student: "", supervisor: "", institution: "" });
  const [evidence, setEvidence] = useState<Upload[]>([]);
  const [evidenceDate, setEvidenceDate] = useState("");
  const [evidenceLoaded, setEvidenceLoaded] = useState(false);
  const [lastReadNotificationId, setLastReadNotificationId] = useState("");
  const [accounts, setAccounts] = useState<DemoAccount[]>([]);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [signedInAccess, setSignedInAccess] = useState<AccountAccess | null>(null);
  const [signedInBranch, setSignedInBranch] = useState("");
  const [placementStep, setPlacementStep] = useState<1 | 2>(1);
  const [changingPlacement, setChangingPlacement] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [reviewWeekKey, setReviewWeekKey] = useState("");
  const [progressQuery, setProgressQuery] = useState("");
  const [progressFilter, setProgressFilter] = useState("all");
  const [recordEmail, setRecordEmail] = useState("");

  useEffect(() => {
    const savedState = loadDemoState(); const today = todayInLagos();
    setState(savedState); setEntryDate(today); setEvidenceDate(today); setPeriodStart(today);
    setContract(loadContractState()); setActorEmail(currentActor(savedState));
    try {
      setPhotos({ student: localStorage.getItem(profileKey.student) ?? "", supervisor: localStorage.getItem(profileKey.supervisor) ?? "", institution: localStorage.getItem(profileKey.institution) ?? "" });
      const saved = JSON.parse(localStorage.getItem("siwapp-demo-evidence-v1") ?? "[]");
      if (Array.isArray(saved)) setEvidence(saved);
      setCollapsed(localStorage.getItem("siwapp-sidebar-collapsed") === "true");
      setSupervisorPhoto(localStorage.getItem("siwapp-supervisor-personal-photo-v1") ?? "");
      setSlidePhotoConsent(localStorage.getItem("siwapp-supervisor-slide-consent-v1") === "true");
      setAccounts(loadAccounts());
      const notificationKey = `siwit-last-read-school-notice-${role}`;
      const lastRead = localStorage.getItem(notificationKey);
      setLastReadNotificationId(lastRead ?? "");
      const session = loadSession();
      const roleMatches =
        session?.role === role ||
        session?.dashboardRole === role ||
        (role === "institution" && (
          session?.role === "institution_owner" ||
          session?.role === "staff_access_manager" ||
          session?.role === "reviewer" ||
          session?.role === "roster_manager" ||
          session?.role === "billing_manager" ||
          session?.role === "visiting_officer" ||
          session?.role === "announcement_publisher" ||
          session?.role === "template_editor" ||
          session?.role === "institution"
        )) ||
        (role === "supervisor" && (
          session?.role === "business_owner" ||
          session?.role === "workplace_supervisor" ||
          session?.role === "district_access_manager" ||
          session?.role === "location_access_manager" ||
          session?.role === "branch_access_manager" ||
          session?.role === "operations_staff" ||
          session?.role === "intake_manager" ||
          session?.role === "supervisor"
        ));
      if (roleMatches) { setSignedInAccess(session.access ?? null); setSignedInBranch(session.branch ?? ""); }
    } catch { /* Browser storage may be unavailable. */ }
    setEvidenceLoaded(true);
  }, []);
  useEffect(() => {
    function refresh() {
      const latest = loadDemoState(); setState(latest); setContract(loadContractState()); setActorEmail(currentActor(latest));
      setSupervisionPreview(null); setPreviewHash(""); setGeneratedCode("");
    }
    function storage(event: StorageEvent) {
      if (event.key === "siwes-platform-fictional-demo-v1" || event.key === STORAGE_KEY_CONTRACT || event.key === "siwapp-demo-session-v1") refresh();
    }
    window.addEventListener("storage", storage);
    return () => window.removeEventListener("storage", storage);
  }, [role]);
  useEffect(() => { if (state) saveDemoState(state); }, [state]);
  useEffect(() => { if (!evidenceLoaded) return; try { localStorage.setItem("siwapp-demo-evidence-v1", JSON.stringify(evidence)); } catch { setNotice("Browser storage is full. Your latest images may be visible only until this tab closes."); } }, [evidence, evidenceLoaded]);
  useEffect(() => { try { localStorage.setItem("siwapp-sidebar-collapsed", String(collapsed)); } catch { /* Optional preference. */ } }, [collapsed]);
  useEffect(() => { if (accounts.length) saveAccounts(accounts); }, [accounts]);
  useEffect(() => {
    if (!institutionExportReady || role !== "institution" || state?.completion.status !== "complete") return;
    let cancelled = false;
    const finish = () => setInstitutionExportReady(false);
    window.addEventListener("afterprint", finish);
    document.fonts.ready.then(() => requestAnimationFrame(async () => {
      await Promise.all(Array.from(document.querySelectorAll<HTMLImageElement>(".completed-report-export img")).map((image) => image.decode().catch(() => {})));
      if (!cancelled) window.print();
    }));
    return () => { cancelled = true; window.removeEventListener("afterprint", finish); };
  }, [institutionExportReady, role, state?.completion.status]);
  useEffect(() => {
    if (!state || !accounts.length) return;
    const missing = state.studentRoster.filter((student) => !accounts.some((account) => account.email === student.email.toLowerCase()));
    if (missing.length) setAccounts((current) => missing.reduce((list, student) => inviteAccount(list, { email: student.email, role: "student", name: student.email, access: "student" }), current));
  }, [state?.studentRoster, accounts]);

  const today = todayInLagos();
  const placement = state ? currentDemoPlacement(state, today) : undefined;
  const selected = state?.workplaces.find((item) => item.id === placement?.workplaceId);
  const active = placement?.status === "active";
  const trainingRecorded = active || placement?.status === "ended";
  const canRecordDate = (date: string) => date <= today && [placement, ...(state?.centerHistory ?? [])].some((record) => {
    if (!record?.workplaceId || record.status === "scheduled") return false;
    const end = record.periodEnd ?? ("endedAt" in record ? record.endedAt : undefined);
    return (!record.periodStart || date >= record.periodStart) && (!end || date <= end);
  });
  const targets = contract ? listSupervisionTargets(contract) : [];
  const target = targets.find((item) => `${item.businessId}:${item.siteId}:${item.supervisorEmail}` === targetKey);
  const supervisorTargets = targets.filter((item) => item.supervisorEmail === actorEmail);
  const supervisorName = supervisorTargets[0]?.supervisorName ?? contract?.memberships.find((item) => item.active && item.userEmail === actorEmail)?.userName ?? "Supervisor";
  const canReadDate = (date: string) => role !== "supervisor" || !!state && !!contract && canSupervisorReviewDate(state, contract, actorEmail, date);
  const paid = !!state && state.entitlement.status === "active" && !!state.entitlement.expiresAt && state.entitlement.expiresAt > today;
  const pendingChecks = state?.checkIns.filter((item) => item.status === "pending" && canReadDate(item.date)) ?? [];
  const submitted = state?.entries.filter((item) => item.status === "submitted" && canReadDate(item.date)) ?? [];
  const approved = state?.entries.filter((item) => item.status === "approved" && canReadDate(item.date)) ?? [];
  const hasUnreadNotifications = !!state?.announcements.length && state.announcements[0].id !== lastReadNotificationId;
  function openSchoolNotices() {
    const latest = state?.announcements[0]?.id ?? "";
    setLastReadNotificationId(latest);
    try { localStorage.setItem(`siwit-last-read-school-notice-${role}`, latest); } catch { /* In-memory read state still works. */ }
    go("announcements");
  }
  const currentEntry = state?.entries.find((item) => item.date === entryDate);
  const todayCheck = state?.checkIns.find((item) => item.date === today);
  const states = useMemo(() => ["All states", ...new Set(state?.workplaces.map((item) => item.state) ?? [])], [state]);
  const filtered = state?.workplaces.filter((item) => (stateFilter === "All states" || item.state === stateFilter) &&
    [item.name, item.city, item.state, item.sector].join(" ").toLowerCase().includes(query.toLowerCase())) ?? [];
  const hasChosenCenter = state?.placement.status !== "none" && !!state?.placement.workplaceId;
  const hasTrainingCenter = !!placement?.workplaceId;
  const sideItems: NavItem[] = nav[role];
  const mobileSections: Section[] = role === "student" ? ["dashboard", "center", "logbook", "reports"] : role === "supervisor" ? ["dashboard", "students", "center"] : ["dashboard", "students", "announcements", "roster"];
  const mobileItems = mobileSections.map((id) => sideItems.find((item) => item.id === id)!).filter(Boolean).map((item) => ({ ...item, mobileLabel: role === "student" || role === "supervisor" ? item.label : ({ roster: "Roster", announcements: "Notices", students: "Students", dashboard: "Progress" } as Partial<Record<Section, string>>)[item.id] ?? item.label }));
  const moreItems = role === "student" ? [] : sideItems.filter((item) => !mobileSections.includes(item.id));
  const studentHeading: Partial<Record<Section, string>> = { dashboard: `Hello, ${state?.student.name.split(" ")[0] ?? ""}`, center: "Placement", workplaces: "Find a training centre", logbook: "Logbook", reports: "Completion", announcements: "School notices", profile: "Profile" };
  const legacyHeading = section === "dashboard" ? `${role === "supervisor" ? "WORKPLACE" : role.toUpperCase()} DASHBOARD` : ({ workplaces: "FIND TRAINING CENTERS", center: role === "supervisor" ? "ADD SUPERVISEE" : "MY TRAINING CENTER", logbook: "LOGBOOK & ATTENDANCE", attendance: "ATTENDANCE", reviews: "REVIEW WORK & ATTENDANCE", students: role === "supervisor" ? "MY STUDENTS" : "STUDENTS", reports: role === "student" ? "REPORT & PRESENTATION" : "STUDENT ASSESSMENT", billing: "INSTITUTION BILLING", profile: "MY PROFILE", guide: "PRESENTATION GUIDE", roster: "ADD STUDENT INFORMATION", announcements: role === "institution" ? "ANNOUNCEMENTS" : "SCHOOL NOTICES", presentation: "REPORT & PRESENTATION", team: role === "institution" ? "STAFF ACCESS" : "WORKPLACE ACCESS", menu: "MENU" } as Record<Section, string>)[section];
  const supervisorHeading: Partial<Record<Section, string>> = { dashboard: "To review", students: "Students", center: "Add student", reviews: "Weekly review", team: "Account", reports: "Final assessment", profile: "Profile", menu: "Menu", guide: "Demo guide" };
  const institutionHeading: Partial<Record<Section, string>> = { dashboard: "Training progress", students: "Students", announcements: "Notices", roster: "Roster", team: "Staff and access", billing: "Billing", profile: "Profile", menu: "Menu", guide: "Demo guide" };
  const heading = role === "student" ? studentHeading[section] ?? legacyHeading : role === "supervisor" ? supervisorHeading[section] ?? legacyHeading : institutionHeading[section] ?? legacyHeading;

  function go(next: Section) {
    if (role === "institution" && (next === "logbook" || next === "reports")) return;
    if (role !== "student" && next === "logbook") return;
    if (role === "student" && next === "announcements") {
      const latest = state?.announcements[0]?.id ?? "";
      setLastReadNotificationId(latest);
      try { localStorage.setItem(`siwit-last-read-school-notice-${role}`, latest); } catch { /* Read state remains in memory. */ }
    }
    setSection(next); setInstitutionViewing(false); setRecordEmail(""); setNotice(""); window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function updateWeeklyDraft(start: string, field: "name" | "comment" | "signature", value: string) {
    const [week, assignment] = start.split("|");
    const prior = state?.weeklyReviews.find((item) => item.weekStart === week && item.assignmentId === (assignment || undefined));
    setWeeklyDrafts((current) => ({ ...current, [start]: { ...(current[start] ?? { name: prior?.supervisorName ?? supervisorName, comment: prior?.feedback ?? "", signature: "" }), [field]: value } }));
  }
  function downloadInstitutionReport() {
    if (role === "institution" && state?.completion.status === "complete") {
      setNotice("Choose Save as PDF in the print window to download the completed report.");
      setInstitutionExportReady(true);
    }
  }
  function act(action: DemoAction, success: string) {
    if (!state) return false;
    if (role === "supervisor" && ["REVIEW_ENTRY", "CONFIRM_CHECKIN", "REVIEW_WEEK"].includes(action.type)) {
      const reviewWeek = action.type === "REVIEW_WEEK" ? action.weekStart : undefined;
      const dates = reviewWeek ? state.entries.filter((entry) => weekStart(entry.date) === reviewWeek && (action.type !== "REVIEW_WEEK" || entry.assignmentId === action.assignmentId)).map((entry) => entry.date) : "date" in action && action.date ? [action.date] : [];
      if (!dates.length || dates.some((date) => !canSupervisorReviewDate(state, loadContractState(), currentActor(state), date))) { setNotice("Your current account is not authorised to review this student's work for these dates."); return false; }
      if (action.type === "REVIEW_WEEK" && !action.completeLegacySignature) action = { ...action, supervisorName };
    }
    const next = reduceDemo(state, action);
    if (next === state) { setNotice("This action is unavailable. Check your connection, training dates and required information."); return false; }
    setState(next); setNotice(success); return true;
  }
  function currentActor(record: DemoState) {
    try {
      const session = loadSession();
      if (localStorage.getItem(STORAGE_KEY_SESSION)) {
        if (role === "supervisor") return session?.role === "workplace_supervisor" ? session.email : "";
        return session?.dashboardRole === role ? session.email : "";
      }
    } catch { return ""; }
    // Explicit fictional perspectives are available only when there is no signed-in session.
    return role === "supervisor" ? "enugu-sup@example.test" : role === "student" ? record.student.email : "";
  }
  function commitConnection(record: DemoState) { saveDemoState(record); setState(record); setContract(loadContractState()); }
  async function generateConnection() {
    if (!state || !target || !consent || codeBusy) return;
    setCodeBusy(true); setGeneratedCode("");
    try {
      const latest = loadDemoState(); const snapshot = JSON.stringify(latest);
      const result = await createSupervisionCode(latest, loadContractState(), currentActor(latest), {
        businessId: target.businessId, siteId: target.siteId, supervisorEmail: target.supervisorEmail, periodStart, periodEnd, scheduledDays, consent: true,
        ...(latest.placement.workplaceId ? { transfer: { previousEndsOn, schoolPermissionConfirmed: schoolPermission as true } } : {}),
      });
      if (JSON.stringify(loadDemoState()) !== snapshot) { setNotice("Your training record changed while generating the code. Review the connection and try again."); return; }
      if (!result.ok) { setNotice(result.error ?? "Code could not be generated."); return; }
      commitConnection(result.state); setGeneratedCode(result.code ?? ""); setPlacementStep(1); setChangingPlacement(false); setNotice("Share this code only with your named supervisor. It expires in 24 hours and can be accepted once.");
    } catch { setNotice("Code generation is unavailable. Please try again."); }
    finally { setCodeBusy(false); }
  }
  async function checkConnection() {
    if (codeBusy || !enteredSupervisionCode.trim()) return;
    setCodeBusy(true); setSupervisionPreview(null); setPreviewHash("");
    try {
      const hash = await hashSupervisionCode(enteredSupervisionCode);
      const latest = loadDemoState(); const result = previewSupervisionCode(latest, loadContractState(), currentActor(latest), hash);
      commitConnection(result.state);
      if (!result.ok || !result.preview) { setNotice(result.error ?? "Code unavailable."); return; }
      setSupervisionPreview(result.preview); setPreviewHash(hash); setNotice(result.alreadyAccepted ? "This student is already connected to you." : "Check the student and agreed training details before accepting.");
    } catch { setNotice("Code verification is unavailable. Please try again."); }
    finally { setCodeBusy(false); }
  }
  function finishConnection(accept: boolean) {
    if (!previewHash || !supervisionPreview) return;
    const latest = loadDemoState(); const latestContract = loadContractState(); const actor = currentActor(latest);
    const result = accept ? acceptSupervisionCode(latest, latestContract, actor, previewHash) : declineSupervisionCode(latest, latestContract, actor, previewHash);
    if (!result.ok) { setNotice(result.error ?? "Code unavailable."); setSupervisionPreview(null); setPreviewHash(""); return; }
    commitConnection(result.state); setEnteredSupervisionCode(""); setSupervisionPreview(null); setPreviewHash("");
    setNotice(accept ? result.alreadyAccepted ? "This student was already added. No duplicate placement was created." : "Student added to your supervisees. The student has received the workplace, supervisor and training dates." : "Connection declined. The student can generate a new code when another placement is agreed.");
  }
  function upload(event: ChangeEvent<HTMLInputElement>, kind: Role | "evidence", forDate?: string) {
    const file = event.target.files?.[0]; event.target.value = ""; if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 750_000) { if (kind === "evidence") setPhotoError("Choose a JPG, PNG or WebP image under 750 KB."); else setNotice("Choose a JPG, PNG or WebP image under 750 KB."); return; }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") return;
      if (kind === "evidence") {
        const date = forDate || evidenceDate || today;
        const candidate = { name: file.name, dataUrl: reader.result, date };
        const trainingStart = [...state?.entries.map((entry) => entry.date) ?? [], ...evidence.map((item) => item.date ?? ""), date].filter(Boolean).sort()[0] ?? date;
        const previousWeek = duplicateEvidenceWeek(evidence.map((item) => ({ ...item, date: item.date ?? date })), candidate, trainingStart);
        if (previousWeek !== null) { setPhotoError(`${file.name} was already used in week ${previousWeek}. Choose a photo taken this week.`); return; }
        setPhotoError("");
        setEvidence((current) => [...current, candidate]);
        setNotice(/gemini|grok|dall.?e|midjourney/i.test(file.name) ? "Photo added, but its filename may need review. If it is a diagram of real work, explain the work and keep an editable source. Excalidraw is linked below." : "Work photo added to this browser.");
      }
      else { setPhotos((current) => ({ ...current, [kind]: reader.result as string })); try { localStorage.setItem(profileKey[kind], reader.result); } catch { setNotice("Image is visible now but could not be saved to browser storage."); return; } setNotice(`${kind === "student" ? "Passport photograph" : "Logo"} saved in this browser.`); }
    };
    reader.readAsDataURL(file);
  }
  function uploadPersonalPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; event.target.value = ""; if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 750_000) { setNotice("Choose a JPG, PNG or WebP image under 750 KB."); return; }
    const reader = new FileReader(); reader.onload = () => { if (typeof reader.result !== "string") return; setSupervisorPhoto(reader.result); try { localStorage.setItem("siwapp-supervisor-personal-photo-v1", reader.result); } catch {} setNotice("Personal photo saved in this browser."); }; reader.readAsDataURL(file);
  }
  function reportText() { return [...(state?.entries ?? [])].filter((entry) => entry.status !== "draft").sort((a, b) => a.date.localeCompare(b.date)).map((entry) => `${pretty(entry.date)} — ${entry.summary}${entry.skills ? ` Skills: ${entry.skills}.` : ""}`).join("\n\n") || "No submitted logbook entries yet."; }
  function openEntry(entry: DemoEntry) { setEntryDate(entry.date); setSummary(entry.summary); setSkills(entry.skills); go("logbook"); }
  function addTeamMember() {
    const address = inviteEmail.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(address) || !inviteName.trim()) { setNotice("Enter a name and a valid personal email."); return; }
    if (role !== "institution") return;
    setAccounts((current) => inviteAccount(current, { email: address, name: inviteName.trim(), role: "institution", access: "staff" }));
    setInviteEmail(""); setInviteName("");
    setNotice("Demo access added. The person can now sign in with that email and an on-screen code.");
  }

  if (!state) return <div className="loading">Preparing your dashboard…</div>;
  if (role === "supervisor" && !actorEmail) return <main className="loading"><Link href="/sign-in">Sign in with a workplace supervisor account</Link></main>;
  const imageWeeksMissing = missingEvidenceWeeks(state.entries, evidence.map((item) => item.date ?? ""));
  const pendingInvitation = state.supervisionInvitations?.find((item) => item.status === "issued" && item.studentEmail === state.student.email);

  // ---------- Week-by-week view shared by the redesigned student, supervisor and school layouts ----------
  const thisMonday = mondayOf(today);
  const thisWeek = buildWeek(state, placement, thisMonday, today);
  const recordWeeks = weeksSoFar(state, placement, today);
  const weeksInTraining = totalWeeks(placement);
  const signedWeeks = recordWeeks.filter((week) => week.status === "signed").length;
  const lastWeek = recordWeeks.filter((week) => week.start < thisMonday).at(-1);
  const supervisorShort = placement?.supervisorName ?? "your supervisor";
  const supervisorFirst = placement?.supervisorName?.split(" ")[0] ?? "your supervisor";
  const businessName = placement?.snapshot?.businessName ?? selected?.name ?? "";
  const weekHasPhoto = (monday: string) => evidence.some((item) => !!item.date && mondayOf(item.date) === monday);
  const studentGap = thisWeek.days.find((day) => day.status === "returned") ?? thisWeek.days.find((day) => day.status === "missing") ?? thisWeek.days.find((day) => day.status === "today");
  const studentDraft = thisWeek.days.find((day) => day.status === "draft");
  const latestNotice = studentAnnouncements(state)[0];
  function openDay(date: string) {
    const entry = state?.entries.find((item) => item.date === date);
    setEntryDate(date); setEvidenceDate(date); setSummary(entry?.summary ?? ""); setSkills(entry?.skills ?? ""); setPhotoError("");
    go("logbook");
  }
  function saveDay(submit: boolean) {
    if (!state) return;
    const saved = reduceDemo(state, { type: "SAVE_ENTRY", date: entryDate, summary, skills });
    const base = saved === state ? state : saved;
    if (!submit) { if (saved === state) { setNotice("This day can't be saved. Check the date is inside your training period."); return; } setState(saved); setNotice(`${weekdayName(entryDate)} saved as a draft.`); return; }
    const submitted = reduceDemo(base, { type: "SUBMIT_ENTRY", date: entryDate });
    if (submitted === base) { setNotice("This day can't be sent yet. Write what you worked on, then try again."); return; }
    setState(submitted); setNotice(`${weekdayName(entryDate)} sent. ${supervisorFirst === "your supervisor" ? "Your supervisor" : supervisorFirst} confirms your attendance when signing the week.`);
  }
  const studentLead: { eyebrow: string; title: string; body: string; action: string; onAction: () => void } = (() => {
    if (state.completion.status === "complete") return { eyebrow: "TRAINING COMPLETE", title: "Your logbook is ready", body: "Print it or save it as a PDF. Your school decides how the final logbook is submitted.", action: "Open completion", onAction: () => go("reports") };
    if (!placement?.workplaceId && pendingInvitation) return { eyebrow: "MY PLACEMENT", title: "Your code is waiting for acceptance", body: "Your named supervisor accepts the code you shared. You'll see the placement here as soon as they do.", action: "View placement", onAction: () => go("center") };
    if (!placement?.workplaceId) return { eyebrow: "GET STARTED", title: "Connect your placement", body: "Agree the training site, supervisor, dates and workdays with the workplace. Then create a one-time supervision code.", action: "Connect a placement", onAction: () => go("center") };
    if (placement.status === "scheduled") return { eyebrow: "MY PLACEMENT", title: `Training starts ${shortDate(placement.periodStart)}`, body: `${businessName} · ${supervisorShort}. You can record work from your first day.`, action: "View placement", onAction: () => go("center") };
    if (placement.status === "ended") return { eyebrow: "TRAINING ENDED", title: "Your training period has ended", body: "Your recorded work is kept. See what is still owed before you can submit.", action: "Open completion", onAction: () => go("reports") };
    const eyebrow = `WEEK ${thisWeek.number}${weeksInTraining ? ` OF ${weeksInTraining}` : ""} · ${weekRange(thisMonday)}`;
    const photoNote = weekHasPhoto(thisMonday) ? "" : " and one work photo";
    if (studentGap?.status === "returned") return { eyebrow, title: `${weekdayName(studentGap.date)} was returned`, body: `${supervisorShort} asked for changes. Update the entry and send it again.`, action: `Fix ${weekdayName(studentGap.date)} ${shortDate(studentGap.date)}`, onAction: () => openDay(studentGap.date) };
    if (studentGap) return { eyebrow, title: studentGap.status === "today" ? "Record today's work" : `${weekdayName(studentGap.date)} isn't recorded yet`, body: `Add ${studentGap.status === "today" ? "today" : weekdayName(studentGap.date)}'s work${photoNote}. Week ${thisWeek.number} then goes to ${supervisorShort} for sign-off.`, action: `Record ${weekdayName(studentGap.date)} ${shortDate(studentGap.date)}`, onAction: () => openDay(studentGap.date) };
    if (studentDraft) return { eyebrow, title: `${weekdayName(studentDraft.date)} is still a draft`, body: `Send it so ${supervisorShort} can sign week ${thisWeek.number}.`, action: `Send ${weekdayName(studentDraft.date)}`, onAction: () => openDay(studentDraft.date) };
    if (thisWeek.entries.length && !weekHasPhoto(thisMonday)) return { eyebrow, title: "Add this week's work photo", body: "One photo taken this week is needed before the week is complete.", action: "Add a photo", onAction: () => openDay(thisWeek.entries.at(-1)!.date) };
    const next = thisWeek.days.find((day) => day.status === "next");
    return { eyebrow, title: "You're up to date", body: next ? `Your next workday is ${longDay(next.date)}.` : `Week ${thisWeek.number} is recorded.`, action: "Open week", onAction: () => openDay(thisWeek.entries.at(-1)?.date ?? today) };
  })();
  const centerNote = role === "supervisor" ? "Enter the one-time code shared by a student who agrees to train with you." : placement?.status === "scheduled" ? `Your placement is confirmed. Training starts on ${pretty(placement.periodStart)}.` : active ? `Your supervisor is ${placement?.supervisorName ?? "recorded in your existing training record"}. Keep your daily record up to date.` : placement?.status === "ended" ? "Your agreed training period has ended. Your recorded work is preserved." : pendingInvitation ? "Your code is ready for your named supervisor to accept. Training has not started." : "Agree a placement with the workplace, then share your supervision code with the authorised supervisor.";
  const linkedPlacements = [state.placement, state.scheduledPlacement, ...(state.centerHistory ?? [])].filter((item) => item?.supervisorEmail === actorEmail && !!contract && canSupervisorReviewDate(state, contract, actorEmail, item.periodStart ?? today));
  const hasSupervisee = linkedPlacements.length > 0;
  const ownPlacement = linkedPlacements[0] as DemoState["placement"] | undefined;
  const reviewSegments = [...new Set(approved.map((entry) => `${weekStart(entry.date)}|${entry.assignmentId ?? ""}`))].map((key) => { const [start, assignment] = key.split("|"); return { key, start, assignmentId: assignment || undefined }; });
  const connectionDetails = <div className="data-list"><div><span>Student</span><strong>{state.student.name}</strong></div><div><span>Workplace</span><strong>{placement?.snapshot?.businessName ?? selected?.name ?? "Not connected"}</strong></div><div><span>Training site</span><strong>{placement?.location?.label ?? "Not connected"}</strong></div><div><span>Address</span><strong>{placement?.location?.address ?? "Not connected"}</strong></div><div><span>Supervisor</span><strong>{placement?.supervisorName ?? "Not connected"}</strong></div><div><span>Training period</span><strong>{placement?.periodStart ? `${pretty(placement.periodStart)} – ${pretty(placement.periodEnd)}` : "Not supplied"}</strong></div><div><span>Agreed work days</span><strong>{placement?.scheduledDays?.join(", ") || "Not supplied"}</strong></div></div>;
  const addSuperviseeForm = <div className="form-block"><p>Ask the student to share their supervision code. You accept the placement and become their named supervisor together.</p><p className="hint">{supervisorTargets.length ? `${supervisorName} · ${supervisorTargets.map((item) => `${item.businessName}, ${item.siteName}`).join("; ")}` : "This account needs an active supervisor role and permission to accept students at a verified training site."}</p><label>Supervision code<input autoComplete="off" spellCheck={false} maxLength={64} value={enteredSupervisionCode} onChange={(event) => { setEnteredSupervisionCode(event.target.value); setSupervisionPreview(null); setPreviewHash(""); }} placeholder="Code shared by the student" /></label><button className="button dark" disabled={!supervisorTargets.length || !enteredSupervisionCode.trim() || codeBusy} onClick={checkConnection}>{codeBusy ? "Checking…" : "Check code"}</button>{supervisionPreview && <div className="detail-record"><div><h3>{supervisionPreview.studentName}</h3><p>{supervisionPreview.institutionName} · {supervisionPreview.course}</p><p>{supervisionPreview.businessName} · {supervisionPreview.siteName}</p><small>{supervisionPreview.address}</small><p>{pretty(supervisionPreview.periodStart)} – {pretty(supervisionPreview.periodEnd)}</p><small>{supervisionPreview.scheduledDays.join(", ")} · Supervisor: {supervisionPreview.supervisorName}</small><div className="button-row"><button className="button dark" onClick={() => finishConnection(true)}>Accept and add supervisee</button><button className="button outline" onClick={() => finishConnection(false)}>Decline connection</button></div></div></div>}</div>;
  const connectionValid = !!target && !!periodStart && !!periodEnd && periodEnd >= periodStart && scheduledDays.length > 0 && (!placement?.workplaceId || (!!previousEndsOn && schoolPermission));
  const studentConnectionForm = <div className="rd-column" style={{ maxWidth: "none" }}>
    {pendingInvitation && <section className="rd-card">
      <div className="rd-card-head"><h3>Code waiting for acceptance</h3><span className="rd-pill">Waiting</span></div>
      <p>Expires {new Date(pendingInvitation.expiresAt).toLocaleString("en-NG", { timeZone: "Africa/Lagos" })}. {generatedCode ? "" : "The code is only shown once. Replace it if you no longer have it."}</p>
      {generatedCode && <label className="rd-field" style={{ marginTop: 14 }}>Your one-time supervision code<small>Share it only with your named supervisor.</small><input value={generatedCode} readOnly autoComplete="off" /></label>}
      <div className="rd-actions" style={{ marginTop: 14 }}>
        {generatedCode && <button className="rd-primary" onClick={async () => { try { await navigator.clipboard.writeText(generatedCode); setNotice("Code copied. Share it only with your named supervisor."); } catch { setNotice("Select the code and copy it manually."); } }}>Copy code</button>}
        <button className="rd-secondary" onClick={() => { const latest = loadDemoState(); const result = revokeSupervisionCode(latest, currentActor(latest), pendingInvitation.id); if (result.ok) { commitConnection(result.state); setGeneratedCode(""); setPlacementStep(1); setNotice("Code cancelled. Your existing placement is unchanged."); } else setNotice(result.error ?? "Code unavailable."); }}>Cancel code</button>
      </div>
    </section>}
    {placementStep === 1 ? <section className="rd-card">
      <span className="rd-eyebrow">{placement?.workplaceId ? "CHANGE TRAINING CENTRE · " : ""}STEP 1 OF 2</span>
      <h3 style={{ margin: "6px 0 16px" }}>What did you agree with the workplace?</h3>
      <div className="rd-column" style={{ maxWidth: "none", gap: 14 }}>
        <label className="rd-field">Training site and named supervisor
          <select value={targetKey} onChange={(event) => { setTargetKey(event.target.value); setConsent(false); setGeneratedCode(""); }}><option value="">Choose your agreed supervisor</option>{targets.map((item) => { const key = `${item.businessId}:${item.siteId}:${item.supervisorEmail}`; return <option key={key} value={key}>{item.businessName} · {item.siteName} · {item.supervisorName}</option>; })}</select>
          {!targets.length && <small>Your workplace needs a verified business account and an invited supervisor before you can connect.</small>}
        </label>
        <div className="rd-grid-even">
          <label className="rd-field">Start date<input type="date" value={periodStart} onChange={(event) => setPeriodStart(event.target.value)} /></label>
          <label className="rd-field">End date<input type="date" min={periodStart} value={periodEnd} onChange={(event) => setPeriodEnd(event.target.value)} /></label>
        </div>
        <fieldset className="rd-field" style={{ border: 0, padding: 0, margin: 0 }}><legend style={{ marginBottom: 8 }}>Workdays</legend>
          <div className="rd-daytabs is-toggle">{["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((day) => <button type="button" key={day} className={`rd-daytab ${scheduledDays.includes(day) ? "is-saved" : "is-off"}`} aria-pressed={scheduledDays.includes(day)} onClick={() => setScheduledDays((current) => current.includes(day) ? current.filter((item) => item !== day) : [...current, day])}>{day.slice(0, 3)}</button>)}</div>
        </fieldset>
        {!!placement?.workplaceId && <>
          <p className="rd-error" style={{ background: "var(--paper-soft)", borderColor: "var(--line)", color: "var(--muted)" }}>Your current placement and saved work stay in place while this change is pending. Earlier entries and signatures are kept.</p>
          <label className="rd-field">Last agreed day at your current workplace<input type="date" max={periodStart} value={previousEndsOn} onChange={(event) => setPreviousEndsOn(event.target.value)} /></label>
          <label className="consent-row" style={{ marginTop: 0 }}><input type="checkbox" checked={schoolPermission} onChange={(event) => setSchoolPermission(event.target.checked)} />I have the written permission my school requires to change my attachment.</label>
        </>}
        <button className="rd-primary is-block" disabled={!connectionValid || state.completion.status === "complete"} onClick={() => { setConsent(false); setPlacementStep(2); }}>Continue</button>
      </div>
    </section> : <section className="rd-card">
      <button className="rd-back" onClick={() => setPlacementStep(1)}>‹ Back</button>
      <span className="rd-eyebrow" style={{ marginTop: 10 }}>STEP 2 OF 2</span>
      <h3 style={{ margin: "6px 0 16px" }}>Check what you agreed</h3>
      <div className="rd-facts">
        <div><span>Training site</span><strong>{target?.businessName}</strong><small style={{ color: "var(--muted)", fontSize: 12 }}>{target?.siteName} · {target?.address}</small></div>
        <div><span>Supervisor</span><strong>{target?.supervisorName}</strong></div>
        <div><span>Dates</span><strong>{shortDate(periodStart)} – {pretty(periodEnd)}</strong></div>
        <div><span>Workdays</span><strong>{scheduledDays.map((day) => day.slice(0, 3)).join(", ")}</strong></div>
      </div>
      <label className="consent-row"><input type="checkbox" checked={consent} disabled={!target} onChange={(event) => setConsent(event.target.checked)} />I agreed these details with the workplace. {target?.supervisorName ?? "My supervisor"} may review my logbook and attendance for these dates.</label>
      <button className="rd-primary is-block" style={{ marginTop: 16 }} disabled={!connectionValid || !consent || codeBusy || state.completion.status === "complete"} onClick={generateConnection}>{codeBusy ? "Creating…" : pendingInvitation ? "Replace supervision code" : "Create supervision code"}</button>
      <p style={{ marginTop: 12 }}>Details wrong? Fix them with the workplace first. <button className="rd-link" onClick={() => go("workplaces")}>Choose a different training centre</button></p>
    </section>}
  </div>;
  const attendanceReview = <Panel title="Attendance from daily entries" eyebrow="SUPERVISOR REVIEW" className="integrated-attendance"><p className="lead">Each submitted work entry includes an attendance claim for the same date.</p><div className="record-list">{state.checkIns.filter((item) => canReadDate(item.date)).map((item) => <div className="record" key={item.date}><div><strong>{pretty(item.date)}</strong><small>Student’s own words: “{state.entries.find((entry) => entry.date === item.date)?.summary ?? "No matching work entry"}”</small></div><Badge value={item.status} />{item.status === "pending" && <div className="record-actions"><button className="button dark" onClick={() => act({ type: "CONFIRM_CHECKIN", date: item.date, status: "confirmed" }, "Attendance confirmed.")}>Confirm</button><button className="button outline" onClick={() => act({ type: "CONFIRM_CHECKIN", date: item.date, status: "disputed" }, "Attendance disputed.")}>Dispute</button></div>}</div>)}{!state.checkIns.some((item) => canReadDate(item.date)) && <Empty title="No attendance to review">Student attendance appears when an entry is submitted.</Empty>}</div></Panel>;
  const rosterPanel = <div className="content-grid"><Panel title="Add student information" eyebrow="INSTITUTION"><p className="lead">Add each student's email, registration number and department for this IT year. Only an email on the list can pass the student sign-in demo.</p><div className="form-block"><label>Student email<input type="email" value={rosterEmail} onChange={(event) => setRosterEmail(event.target.value)} placeholder="student@example.test" /></label><label>Registration or matric number<input value={rosterNumber} onChange={(event) => setRosterNumber(event.target.value)} placeholder="DEMO/CE/2026/002" /></label><label>Department<input value={rosterDepartment} onChange={(event) => setRosterDepartment(event.target.value)} placeholder="Computer Engineering" /></label><button className="button dark" disabled={!rosterEmail.trim() || !rosterNumber.trim() || !rosterDepartment.trim()} onClick={() => { if (act({ type: "ADD_STUDENT", email: rosterEmail, matricNumber: rosterNumber, department: rosterDepartment }, "Student added to this year's demo list.")) { setRosterEmail(""); setRosterNumber(""); setRosterDepartment(""); } }}>Add student</button></div></Panel><Panel title="This year's student list" eyebrow={`${state.studentRoster.length} ${state.studentRoster.length === 1 ? "STUDENT" : "STUDENTS"}`}><div className="record-list">{state.studentRoster.map((item) => <div className="record" key={item.email}><div><strong>{item.email}</strong><small>{item.matricNumber} · {item.department}</small></div></div>)}</div></Panel></div>;
  const completionControl = state.completion.status === "complete" ? <Badge value="complete" /> : !completionCode ? <button className="button dark" disabled={!trainingRecorded || imageWeeksMissing.length > 0 || !state.weeklyReviews.some((item) => item.status === "approved")} onClick={() => { const next = String(Math.floor(100000 + Math.random() * 900000)); setCompletionCode(next); setNotice(`Demo completion code: ${next}. A live app would email this to ${state.student.email}.`); }}>Confirm training is done</button> : <div className="form-block"><p>Demo code: {completionCode}. Enter it to confirm you are done with IT.</p><label>Completion code<input inputMode="numeric" maxLength={6} value={completionEntered} onChange={(event) => setCompletionEntered(event.target.value.replace(/\D/g, ""))} /></label><button className="button dark" disabled={completionEntered !== completionCode} onClick={() => { if (act({ type: "MARK_COMPLETE", report: reportText() }, "Your logbook is ready for printing.")) { setCompletionCode(""); setCompletionEntered(""); } }}>Confirm completion</button></div>;
  const supervisedStudents = hasSupervisee ? [{ name: state.student.name, email: state.student.email, institution: state.student.institution, course: state.student.course, detail: "Named supervision assignment" }] : [];
  const supervisorRecord = { ...state, placement: ownPlacement ?? state.placement, entries: state.entries.filter((item) => canReadDate(item.date)), checkIns: state.checkIns.filter((item) => canReadDate(item.date)), weeklyReviews: state.weeklyReviews.filter((review) => state.entries.some((item) => weekStart(item.date) === review.weekStart && item.assignmentId === review.assignmentId && canReadDate(item.date))) };
  // ---------- Supervisor: weeks waiting for this named supervisor, oldest first ----------
  const supervisorWeeks = [...new Set(supervisorRecord.entries.filter((entry) => entry.status !== "draft").map((entry) => `${weekStart(entry.date)}|${entry.assignmentId ?? ""}`))].map((key) => {
    const [start, assignment] = key.split("|");
    const assignmentId = assignment || undefined;
    const entries = supervisorRecord.entries.filter((entry) => entry.status !== "draft" && weekStart(entry.date) === start && (entry.assignmentId ?? "") === (assignment ?? "")).sort((a, b) => a.date.localeCompare(b.date));
    const review = state.weeklyReviews.find((item) => item.weekStart === start && item.assignmentId === assignmentId);
    const signed = !!review?.signature && !!review.reviewedAt && !!review.supervisorName;
    const toCheck = entries.filter((entry) => entry.status === "submitted").length;
    const returned = entries.some((entry) => entry.status === "needs_changes");
    const readyToSign = !signed && entries.length > 0 && entries.every((entry) => entry.status === "approved" || entry.status === "submitted");
    const overdue = !signed && addDays(start, 11) < today;
    return { key, start, assignmentId, entries, review, signed, toCheck, returned, readyToSign, overdue, number: weekNumber(ownPlacement?.periodStart, start) };
  }).sort((a, b) => a.start.localeCompare(b.start));
  const supervisorQueue = supervisorWeeks.filter((week) => !week.signed && (week.toCheck > 0 || week.readyToSign));
  const studentFirst = state.student.name.split(" ")[0];
  function superviseDay(date: string, approve: boolean, note?: string) {
    if (!state) return;
    if (!canSupervisorReviewDate(state, loadContractState(), currentActor(state), date)) { setNotice("Your current account is not authorised to review this student's work for this date."); return; }
    let next = reduceDemo(state, { type: "REVIEW_ENTRY", date, status: approve ? "approved" : "needs_changes", feedback: note });
    if (approve) next = reduceDemo(next, { type: "CONFIRM_CHECKIN", date, status: "confirmed" });
    if (next === state) { setNotice("This day can't be changed. It may already be confirmed."); return; }
    setState(next); setNotice(approve ? `${weekdayName(date)} confirmed.` : `${weekdayName(date)} returned to ${studentFirst}.`);
  }
  function returnWeek(week: (typeof supervisorWeeks)[number], note: string) {
    if (!state) return;
    let next = state;
    for (const entry of week.entries.filter((item) => item.status === "submitted")) next = reduceDemo(next, { type: "REVIEW_ENTRY", date: entry.date, status: "needs_changes", feedback: note });
    if (next === state) { setNotice("Nothing to return. Confirmed days stay confirmed."); return; }
    setState(next); setNotice(`Week ${week.number} returned to ${studentFirst}.`);
  }
  function signWeek(week: (typeof supervisorWeeks)[number], remark: string, name: string, signature: string) {
    if (!state) return false;
    const latestContract = loadContractState(); const actor = currentActor(state);
    if (week.entries.some((entry) => !canSupervisorReviewDate(state, latestContract, actor, entry.date))) { setNotice("Your current account is not authorised to sign this student's work for these dates."); return false; }
    let next = state;
    // Signing confirms the days still waiting and their attendance, then records the weekly remark.
    for (const entry of week.entries.filter((item) => item.status === "submitted")) {
      next = reduceDemo(next, { type: "REVIEW_ENTRY", date: entry.date, status: "approved" });
      next = reduceDemo(next, { type: "CONFIRM_CHECKIN", date: entry.date, status: "confirmed" });
    }
    const signed = reduceDemo(next, { type: "REVIEW_WEEK", weekStart: week.start, assignmentId: week.assignmentId, status: week.review?.status ?? "approved", feedback: remark, supervisorName: name, signature, completeLegacySignature: !!week.review });
    if (signed === next) { setNotice("This week can't be signed yet. Check every day is confirmed and your remark is added."); return false; }
    setState(signed); setNotice(`Week ${week.number} signed. ${studentFirst} can see your remark.`); return true;
  }
  const codeCard = <section className="rd-card">
    <h3>Starting with a new student?</h3>
    <p style={{ margin: "6px 0 14px" }}>Enter the code they shared. You'll see the agreed details before accepting.</p>
    {!supervisorTargets.length && <p className="rd-error" style={{ marginBottom: 12 }}>This account needs permission to accept students at a verified training site. Ask your business owner.</p>}
    <div className="rd-split" style={{ alignItems: "stretch" }}>
      <label className="rd-field" style={{ flex: 1 }}><span className="sr-only" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden" }}>Supervision code</span><input aria-label="Supervision code" autoComplete="off" spellCheck={false} maxLength={64} value={enteredSupervisionCode} onChange={(event) => { setEnteredSupervisionCode(event.target.value); setSupervisionPreview(null); setPreviewHash(""); }} placeholder="e.g. K7Q 4M2" /></label>
      <button className="rd-secondary" disabled={!supervisorTargets.length || !enteredSupervisionCode.trim() || codeBusy} onClick={checkConnection}>{codeBusy ? "Checking…" : "Check code"}</button>
    </div>
    {supervisionPreview && <div style={{ marginTop: 16, borderTop: "1px solid var(--line)", paddingTop: 16 }}>
      <span className="rd-eyebrow">CHECK THE AGREED DETAILS</span>
      <div className="rd-record-head" style={{ margin: "10px 0 14px" }}><span className="rd-initials">{initialsOf(supervisionPreview.studentName)}</span><div><h3>{supervisionPreview.studentName}</h3><p style={{ margin: 0 }}>{supervisionPreview.institutionName} · {supervisionPreview.course}</p></div></div>
      <div className="rd-facts">
        <div><span>Training site</span><strong>{supervisionPreview.businessName}</strong><small style={{ color: "var(--muted)", fontSize: 12 }}>{supervisionPreview.siteName} · {supervisionPreview.address}</small></div>
        <div><span>Supervisor</span><strong>{supervisionPreview.supervisorName}</strong></div>
        <div><span>Dates</span><strong>{shortDate(supervisionPreview.periodStart)} – {pretty(supervisionPreview.periodEnd)}</strong></div>
        <div><span>Workdays</span><strong>{supervisionPreview.scheduledDays.map((day) => day.slice(0, 3)).join(", ")}</strong></div>
      </div>
      <div className="rd-actions" style={{ marginTop: 16 }}><button className="rd-secondary" onClick={() => finishConnection(false)}>Decline</button><button className="rd-primary" onClick={() => finishConnection(true)}>Accept {supervisionPreview.studentName.split(" ")[0]}</button></div>
    </div>}
  </section>;
  // ---------- Institution: one row per rostered student, sorted by who acts next ----------
  type ProgressRow = { email: string; name: string; matric: string; department: string; site: string; siteNote?: string; signed: string; who: string; whoDetail: string; actor: "office" | "student" | "supervisor" | "none"; status: string; tone: string; placed: boolean; upToDate: boolean; sample: boolean };
  const sampleWaiting = recordWeeks.filter((week) => week.status === "waiting");
  const sampleReturned = recordWeeks.find((week) => week.status === "returned");
  const sampleGapWeek = recordWeeks.find((week) => week.days.some((day) => day.status === "missing"));
  const progressRows: ProgressRow[] = state.studentRoster.map((student) => {
    const sample = student.email === state.student.email;
    const base = { email: student.email, name: sample ? state.student.name : student.email, matric: student.matricNumber, department: student.department, sample };
    if (!sample || (!placement?.workplaceId && !pendingInvitation)) return { ...base, site: "None yet", signed: "–", who: "Your office", whoDetail: "follow up", actor: "office", status: "Not placed", tone: "is-attention", placed: false, upToDate: false };
    if (!placement?.workplaceId && pendingInvitation) return { ...base, site: "Code shared", signed: "–", who: "Supervisor", whoDetail: "accept code", actor: "supervisor", status: "Code waiting", tone: "is-later", placed: false, upToDate: false };
    const site = `${businessName}${placement?.location?.label ? `, ${placement.location.label}` : ""}`;
    const signed = `${signedWeeks} of ${weeksInTraining || recordWeeks.length}`;
    if (state.completion.status === "complete") return { ...base, site, signed, who: "Your office", whoDetail: "report ready", actor: "office", status: "Complete", tone: "is-done", placed: true, upToDate: true };
    if (placement?.status === "scheduled") return { ...base, site, signed, who: state.student.name.split(" ")[0], whoDetail: `starts ${shortDate(placement.periodStart)}`, actor: "student", status: "Scheduled", tone: "is-later", placed: true, upToDate: true };
    if (sampleReturned) return { ...base, site, signed, who: state.student.name.split(" ")[0], whoDetail: `week ${sampleReturned.number} returned`, actor: "student", status: "Returned", tone: "is-attention", placed: true, upToDate: false };
    if (sampleWaiting.length) return { ...base, site, signed, who: placement?.supervisorName ?? "Supervisor", whoDetail: `week ${sampleWaiting[0].number}`, actor: "supervisor", status: "Waiting for sign-off", tone: "", placed: true, upToDate: !sampleGapWeek };
    return { ...base, site, signed, who: state.student.name.split(" ")[0], whoDetail: `week ${thisWeek.number} in progress`, actor: "student", status: sampleGapWeek ? "Days missing" : "Up to date", tone: sampleGapWeek ? "is-attention" : "is-done", placed: true, upToDate: !sampleGapWeek };
  });
  const actorOrder = { office: 0, student: 1, supervisor: 2, none: 3 };
  const visibleRows = progressRows
    .filter((row) => progressFilter === "all" || (progressFilter === "unplaced" ? !row.placed : progressFilter === "placed" ? row.placed : row.actor === progressFilter))
    .filter((row) => [row.name, row.matric, row.site, row.email].join(" ").toLowerCase().includes(progressQuery.toLowerCase()))
    .sort((a, b) => actorOrder[a.actor] - actorOrder[b.actor]);
  const unplacedCount = progressRows.filter((row) => !row.placed).length;
  const openRecord = (row: ProgressRow) => { if (!row.sample) { setNotice("This student hasn't connected a placement yet. Their training record starts when a supervisor accepts their code."); return; } setRecordEmail(row.email); setInstitutionViewing(false); setSection("students"); window.scrollTo({ top: 0 }); };
  const progressTable = <section className="rd-card is-flush">
    <div className="rd-filters">
      <label className="rd-field is-grow">Search<input value={progressQuery} onChange={(event) => setProgressQuery(event.target.value)} placeholder="Name, matric number or workplace" /></label>
      <label className="rd-field">Show<select value={progressFilter} onChange={(event) => setProgressFilter(event.target.value)}><option value="all">Everyone</option><option value="office">Your office acts next</option><option value="student">Student acts next</option><option value="supervisor">Supervisor acts next</option><option value="unplaced">Not placed</option><option value="placed">Placed</option></select></label>
    </div>
    <div className="rd-table-wrap"><table className="rd-table">
      <thead><tr><th>Student</th><th>Training site</th><th>Signed</th><th>Who acts next</th><th>Status</th></tr></thead>
      <tbody>{visibleRows.map((row) => <tr key={row.email}>
        <td><button className="rd-link" onClick={() => openRecord(row)}>{row.name}</button><small>{row.matric}</small></td>
        <td>{row.site}{row.siteNote && <small>{row.siteNote}</small>}</td>
        <td>{row.signed}</td>
        <td><strong>{row.who}</strong> · {row.whoDetail}</td>
        <td><span className={`rd-pill ${row.tone}`}>{row.status}</span></td>
      </tr>)}
      {!visibleRows.length && <tr><td colSpan={5} style={{ color: "var(--muted)" }}>No students match these filters.</td></tr>}</tbody>
    </table></div>
    <div className="rd-table-foot"><span>Showing {visibleRows.length} of {progressRows.length} · sorted by who acts next</span><span>{paid ? `Subscription active until ${pretty(state.entitlement.expiresAt)}` : "Subscription not active"}</span></div>
  </section>;
  const announcementPanel = <div className="content-grid">{role === "institution" && <Panel title="Post an announcement" eyebrow="INSTITUTION NOTICES"><p className="lead">Use this for resume dates or other instructions for students doing IT. The student sees the notice as coming from {state.student.institution}; staff attribution stays in the institution record.</p><div className="form-block"><label>Staff member posting<input value={announcementAuthor} onChange={(event) => setAnnouncementAuthor(event.target.value)} placeholder="Name of the school staff member" /></label><label>Title<input maxLength={120} value={announcementTitle} onChange={(event) => setAnnouncementTitle(event.target.value)} placeholder="e.g. Training resumes Monday" /></label><label>Message<textarea maxLength={2000} value={announcementBody} onChange={(event) => setAnnouncementBody(event.target.value)} placeholder="Write the details students need" /></label><button className="button dark" disabled={!announcementTitle.trim() || !announcementBody.trim() || !announcementAuthor.trim()} onClick={() => { if (act({ type: "POST_ANNOUNCEMENT", title: announcementTitle, body: announcementBody, postedBy: announcementAuthor }, "Announcement posted to the student demo.")) { setAnnouncementTitle(""); setAnnouncementBody(""); } }}>Post announcement</button></div></Panel>}<Panel title={role === "institution" ? "Posting history" : "From your school"} eyebrow={`${state.announcements.length} NOTICES`}><div className="record-list">{(role === "institution" ? state.announcements : studentAnnouncements(state)).map((item) => <article className="record" key={item.id}><div><strong>{item.title}</strong><p>{item.body}</p><small>{pretty(item.date)} · {role === "institution" && "postedBy" in item ? `Posted by ${item.postedBy}` : state.student.institution}</small></div></article>)}{!state.announcements.length && <Empty title="No announcements yet">School notices will appear here.</Empty>}</div></Panel></div>;
  const personalPhotoPanel = <Panel title="Your personal photograph" eyebrow="SUPERVISOR PROFILE"><div className="profile-preview"><Avatar src={supervisorPhoto} fallback="WS" size="large" /><div><strong>Personal email account photo</strong><p>This photo is separate from the business logo.</p></div></div><label className="upload-control">Upload personal photo<input type="file" accept="image/png,image/jpeg,image/webp" onChange={uploadPersonalPhoto} /></label><label className="consent-row"><input type="checkbox" checked={slidePhotoConsent} onChange={(event) => { setSlidePhotoConsent(event.target.checked); try { localStorage.setItem("siwapp-supervisor-slide-consent-v1", String(event.target.checked)); } catch {} }} /> Allow this photo in the student's future presentation deck</label><p className="hint">The current demo stores this choice in this browser. A live app will record consent before using the photo.</p></Panel>;
  const canManageTeam = signedInAccess === null || signedInAccess === "owner" || signedInAccess === "manager";
  const teamAccounts = accounts.filter((account) => account.role === role && account.access !== "student" && (signedInAccess !== "manager" || account.branch === signedInBranch));
  const teamPanel = role === "supervisor" ? <div className="content-grid"><Panel title="Your supervisor account" eyebrow="WORKPLACE AUTHORITY"><div className="data-list"><div><span>Name</span><strong>{supervisorName}</strong></div><div><span>Personal email</span><strong>{actorEmail || "Sign in required"}</strong></div>{supervisorTargets.map((item) => <div key={`${item.businessId}:${item.siteId}`}><span>Authorised training site</span><strong>{item.businessName} · {item.siteName}</strong></div>)}</div><p className="lead">A verified business owner invites a named supervisor for each approved training site.</p>{signedInAccess === null && <Link className="button dark" href="/business">Open business account</Link>}</Panel><Panel title="How your account is verified" eyebrow="NAMED SUPERVISOR"><p>Email verification confirms access to your mailbox. Your supervisor authority comes from the verified business and your current permission for its training site.</p><p>A student code connects a consenting student to you. It does not grant supervisor authority.</p><Link className="button outline" href="/sign-in">Sign in with your own email</Link></Panel></div> : <div className="content-grid">
    <Panel title="Add school staff" eyebrow="OWNER CONTROL"><p className="lead">The institution's main account adds staff emails. Staff sign in directly with their own address.</p>{canManageTeam ? <div className="form-block"><label>Full name<input value={inviteName} onChange={(event) => setInviteName(event.target.value)} placeholder="Staff member's name" /></label><label>Personal email<input type="email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} placeholder="person@example.test" /></label><button className="button dark" onClick={addTeamMember}>Add email access</button></div> : <p className="hint">Only authorised institution staff can change account access.</p>}</Panel>
    <Panel title="People with access" eyebrow="BROWSER-LOCAL DEMO"><div className="record-list">{teamAccounts.map((account) => <div className="record" key={account.email}><div><strong>{account.name}</strong><small>{account.email} · {account.access}{account.branch ? ` · ${account.branch}` : ""} · {account.active ? "Active" : "Revoked"}</small></div>{account.active && account.access !== "owner" && canManageTeam && <button className="button outline" onClick={() => { setAccounts((current) => revokeAccount(current, account.email)); setNotice(`${account.email} can no longer sign in to this demo.`); }}>Revoke</button>}</div>)}</div><p className="hint">In the live service, the main account will oversee invitations and revocations. Branch managers will only change their own branch.</p></Panel>
  </div>;
  const presentationPanel = <div className="content-grid">
    <Panel title="Download a PowerPoint after IT" eyebrow="FUTURE PRESENTATION FILE">
      <p className="lead">Once you confirm that your IT is complete, a future version of SIWIT app can generate a PowerPoint (.pptx) from your confirmed report and logbook. Download the file, then edit it on your device in PowerPoint or another compatible app.</p>
      <div className="data-list"><div><span>Completion</span><Badge value={state.completion.status} /></div><div><span>Submitted logbook days</span><strong>{state.entries.filter((entry) => entry.status !== "draft").length}</strong></div><div><span>Your uploaded images</span><strong>{evidence.length}</strong></div></div>
      <p className="hint">The sample workspaces can't make a .pptx file yet. Slide editing will happen in the app you choose after download.</p>
    </Panel>
    <Panel title="What the deck would include" eyebrow="SOURCE MATERIAL">
      <div className="record-list"><div className="record"><div><strong>Your work</strong><p>Short summaries grounded in your final report and dated daily entries.</p></div></div><div className="record"><div><strong>Images that fit the topic</strong><p>Only your real uploaded images, selected for relevant slides. A supervisor's personal photo requires their consent.</p></div></div><div className="record"><div><strong>Your final edit</strong><p>Adjust wording, images and layout in PowerPoint or another compatible editor after saving the file.</p></div></div></div>
    </Panel>
  </div>;

  // ---------- Workspace shell: who and where, shown in the sidebar and page header ----------
  const shellOrg = role === "supervisor" ? supervisorTargets[0]?.businessName ?? "Workplace" : state.student.institution;
  const shellRole = role === "student" ? `Student · ${state.student.course}` : role === "supervisor" ? "Workplace supervisor" : signedInAccess === "staff" ? "SIWES office staff" : "SIWES office";
  const shellScope = role === "supervisor" ? supervisorTargets.map((item) => item.siteName).join(", ") : role === "institution" ? "All departments" : "";
  const shellPerson = role === "student" ? state.student.name : role === "supervisor" ? supervisorName : signedInAccess === "staff" ? "Office staff" : "SIWES office";
  const shellContext = role === "student" ? state.student.institution : role === "supervisor" ? `${supervisorTargets[0]?.businessName ?? "Workplace"}${supervisorTargets[0] ? ` · ${supervisorTargets[0].siteName}` : ""}` : section === "dashboard" ? `${state.student.institution} · ${state.student.course}` : state.student.institution;
  const isCurrent = (id: Section) => section === id || (id === "dashboard" && role === "supervisor" && section === "reviews") || (id === "center" && section === "workplaces");
  const headerAction = role === "institution" && section === "dashboard" ? <button className="rd-secondary" onClick={() => go("roster")}>Add students to roster</button> : null;
  return <div className={`app-shell rd-shell ${collapsed ? "is-collapsed" : ""} ${role === "student" ? "student-shell" : role === "supervisor" ? "supervisor-shell" : ""} ${section === "menu" ? "is-menu" : ""}`}>
    {signingWeek !== null && <SignaturePad label={`Weekly remark · ${pretty(signingWeek.split("|")[0])}`} onSave={(image) => { updateWeeklyDraft(signingWeek, "signature", image); setSigningWeek(null); }} onClose={() => setSigningWeek(null)} />}
    <aside className="rd-side no-print" aria-label={`${role} menu`}>
      <Link href="/" className="rd-brand"><span className="rd-brand-mark" aria-hidden="true">S</span>SIWIT</Link>
      <div className="rd-org"><strong>{shellOrg}</strong><small>{shellRole}</small>{shellScope && <small>{shellScope}</small>}</div>
      <nav className="rd-side-nav" aria-label={`${role} navigation`}>{sideItems.map((item, index) => <Fragment key={item.id}>{item.group && item.group !== sideItems[index - 1]?.group && <span className="rd-nav-label">{item.group}</span>}<button className={isCurrent(item.id) ? "selected" : ""} aria-current={isCurrent(item.id) ? "page" : undefined} onClick={() => go(item.id)}>{item.label}{item.id === "dashboard" && role === "supervisor" && supervisorQueue.length > 0 && <b>{supervisorQueue.length}</b>}</button></Fragment>)}</nav>
      <div className="rd-side-foot">
        {signedInAccess === null && <details className="rd-demo"><summary>View demo as</summary><div><Link href="/student" aria-current={role === "student" ? "page" : undefined}>Student</Link><Link href="/workplace" aria-current={role === "supervisor" ? "page" : undefined}>Workplace</Link><Link href="/institution" aria-current={role === "institution" ? "page" : undefined}>Institution</Link><button onClick={() => go("guide")}>Demo guide</button></div></details>}
        <button className={`rd-account ${section === "profile" ? "selected" : ""}`} onClick={() => go("profile")}><Avatar src={photos[role]} fallback={initialsOf(shellPerson) || roleAvatar[role]} /><span><strong>{shellPerson}</strong><small>Account</small></span></button>
      </div>
    </aside>
    <main className="workspace"><div className="workspace-inner">
      <SampleBar />
      <header className="rd-topbar">
        {role === "institution" && <button className="mobile-trigger rd-menu-btn" onClick={() => go(section === "menu" ? "dashboard" : "menu")} aria-label={section === "menu" ? "Close menu" : "Open menu"} aria-expanded={section === "menu"}>{section === "menu" ? <span aria-hidden="true">×</span> : <MenuIcon />}</button>}
        <div className="rd-topbar-copy"><span className="rd-topbar-context">{shellContext}</span><h1>{heading}</h1></div>
        <div className="rd-topbar-actions">
          {headerAction}
          {role === "student" && <button className="rd-icon-btn" onClick={openSchoolNotices} aria-label="School notices"><Icon name="bell" size={20} />{hasUnreadNotifications && <i />}</button>}
          {role !== "institution" && <button className="rd-avatar-btn" onClick={() => go(role === "supervisor" ? "menu" : "profile")} aria-label={role === "supervisor" ? "Account and menu" : "Open profile"}><Avatar src={photos[role]} fallback={initialsOf(shellPerson) || roleAvatar[role]} /></button>}
        </div>
      </header>
      {notice && <div className="notice" role="status">{notice}<button onClick={() => setNotice("")} aria-label="Dismiss message">×</button></div>}

      {section === "menu" && role !== "student" && <div className="mobile-menu-page"><p>More pages in your {role === "supervisor" ? "workplace" : "institution"} dashboard.</p><nav aria-label="More dashboard pages">{moreItems.map((item) => <button key={item.id} onClick={() => go(item.id)}><Icon name={item.icon} size={23} /><span>{item.label}</span></button>)}<button onClick={() => go("profile")}><Icon name="settings" size={23} /><span>Profile</span></button><button onClick={() => go("guide")}><Icon name="clipboard" size={23} /><span>Demo guide</span></button></nav></div>}

      {section === "dashboard" && role === "student" && <div className="rd-column">
        <section className="rd-lead" aria-labelledby="student-lead-title">
          <span className="rd-eyebrow">{studentLead.eyebrow}</span>
          <h2 id="student-lead-title">{studentLead.title}</h2>
          <p>{studentLead.body}</p>
          <button className="rd-primary is-block" onClick={studentLead.onAction}>{studentLead.action}</button>
        </section>
        {!!placement?.workplaceId && placement.status !== "scheduled" && <section className="rd-card">
          <div className="rd-card-head"><h3>{placement.status === "ended" ? "Last week" : "This week"}</h3><button className="rd-link" onClick={() => openDay(thisWeek.entries.at(-1)?.date ?? thisWeek.days.find((day) => day.status !== "next")?.date ?? today)}>Open week</button></div>
          <div className="rd-days">{thisWeek.days.map((day, index) => <button key={day.date} className={`rd-day is-${day.status}`} disabled={day.status === "next"} onClick={() => openDay(day.date)} aria-label={`${longDay(day.date)}: ${DAY_STATUS_LABEL[day.status]}`}><b>{index + 1}</b><span><strong>{day.short}</strong>{DAY_STATUS_LABEL[day.status]}</span></button>)}</div>
        </section>}
        {!!placement?.workplaceId && placement.status !== "scheduled" && <section className="rd-card is-flush"><div className="rd-rows">
          {lastWeek && <div className="rd-row"><div className="rd-row-copy"><strong>Week {lastWeek.number} · {weekRange(lastWeek.start)}</strong><small>{lastWeek.status === "signed" ? `Signed by ${lastWeek.review?.supervisorName ?? supervisorShort} on ${shortDate(lastWeek.review?.reviewedAt)}` : lastWeek.status === "waiting" ? `Sent · waiting for ${supervisorFirst}` : lastWeek.status === "returned" ? `${supervisorFirst} returned this week` : "Days still missing"}</small></div><WeekPill week={lastWeek} /></div>}
          <div className="rd-row"><div className="rd-row-copy"><strong>{signedWeeks} of {weeksInTraining || recordWeeks.length} weeks signed</strong><small>{placement.periodEnd ? `Training ends ${pretty(placement.periodEnd)}` : "Training dates not supplied"}</small></div><span className="rd-progress" aria-hidden="true"><i style={{ width: `${Math.min(100, (signedWeeks / Math.max(1, weeksInTraining || recordWeeks.length)) * 100)}%` }} /></span></div>
        </div></section>}
        {latestNotice ? <section className="rd-card">
          <span className="rd-eyebrow">{state.student.institution} · {shortDate(latestNotice.date)}</span>
          <h3 style={{ margin: "6px 0 8px" }}>{latestNotice.title}</h3>
          <button className="rd-link" onClick={openSchoolNotices}>Read notice</button>
        </section> : <section className="rd-card"><span className="rd-eyebrow">School notices</span><p style={{ marginTop: 6 }}>Notices from {state.student.institution} will appear here.</p></section>}
      </div>}
      {section === "dashboard" && role === "supervisor" && <div className="rd-column">
        <section className="rd-lead">
          <span className="rd-eyebrow">TO REVIEW</span>
          <h2>{supervisorQueue.length ? `${supervisorQueue.length} ${supervisorQueue.length === 1 ? "week is" : "weeks are"} waiting for you` : hasSupervisee ? "Nothing is waiting for you" : "Add your first student"}</h2>
          <p>{supervisorQueue.length ? "Oldest first. Each takes a few minutes: check attendance, read the entries, sign or return." : hasSupervisee ? `${studentFirst}'s next week appears here once it is sent.` : "Ask the student for the one-time code they created. You'll see the agreed details before accepting."}</p>
          {supervisorQueue[0] && <button className="rd-primary is-block" onClick={() => { setReviewWeekKey(supervisorQueue[0].key); go("reviews"); }}>Review {state.student.name}, week {supervisorQueue[0].number}</button>}
        </section>
        {supervisorQueue.length > 0 && <section className="rd-card is-flush"><div className="rd-rows">{supervisorQueue.map((week) => <button key={week.key} className="rd-row" onClick={() => { setReviewWeekKey(week.key); go("reviews"); }}>
          <span className="rd-row-main"><span className="rd-initials">{initialsOf(state.student.name)}</span><span className="rd-row-copy"><strong>{state.student.name} · week {week.number}</strong><small>{state.student.institution} · {weekRange(week.start)}</small></span></span>
          <span className={`rd-pill ${week.overdue ? "is-attention" : week.readyToSign ? "" : "is-quiet"}`}>{week.overdue ? "Overdue" : week.readyToSign ? "Ready to sign" : `${week.toCheck} ${week.toCheck === 1 ? "day" : "days"} to check`}</span>
        </button>)}</div></section>}
        {codeCard}
      </div>}
      {section === "dashboard" && role === "institution" && <div className="rd-wide">
        <section className="rd-lead is-row">
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <span className="rd-eyebrow">NEEDS YOUR OFFICE</span>
            <h2>{unplacedCount ? `${unplacedCount} ${unplacedCount === 1 ? "student has" : "students have"} no placement` : progressRows.some((row) => row.status === "Complete") ? "A completed report is ready" : "Nothing needs your office right now"}</h2>
            <p>{`Everything else is with students or supervisors.${sampleWaiting.length ? ` ${sampleWaiting.length} ${sampleWaiting.length === 1 ? "week is" : "weeks are"} waiting for workplace sign-off.` : ""}`}</p>
          </div>
          {unplacedCount > 0 && <button className="rd-primary" onClick={() => { setProgressFilter("unplaced"); document.getElementById("progress-table")?.scrollIntoView({ behavior: "smooth" }); }}>Follow up unplaced students</button>}
        </section>
        <div className="rd-stats">
          <div className="rd-stat"><strong>{progressRows.length}</strong><span>On the roster</span></div>
          <div className="rd-stat"><strong>{progressRows.filter((row) => row.placed).length}</strong><span>Placed and active</span></div>
          <div className="rd-stat"><strong>{progressRows.filter((row) => row.upToDate).length}</strong><span>Logbook up to date</span></div>
          <div className="rd-stat"><strong>{sampleWaiting.length}</strong><span>Weeks waiting for sign-off</span></div>
        </div>
        <div id="progress-table">{progressTable}</div>
      </div>}
      {section === "team" && role !== "student" && teamPanel}
      {section === "team" && role === "supervisor" && contract && <div className="whatsapp-review-slot" style={{ marginTop: 24 }}><SupervisorWhatsAppPanel state={state} contract={contract} actorEmail={actorEmail} supervisorName={supervisorName} onState={(next, message) => { setState(next); setNotice(message); }} /></div>}

      {section === "workplaces" && <>{role === "student" && <button className="rd-back" style={{ marginBottom: 16 }} onClick={() => go("center")}>‹ Back to placement</button>}<div className="intro-line"><p>Agree an IT place with the workplace. Then connect to its authorised supervisor.</p><span>{filtered.length} fictional listings</span></div><Panel title="Find a training center" eyebrow={state.student.course.toUpperCase()}><div className="filters"><label className="search-control"><Icon name="search" /><input aria-label="Search workplaces by name, city or sector" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, city or sector" /></label><select value={stateFilter} onChange={(event) => setStateFilter(event.target.value)} aria-label="Filter by state">{states.map((item) => <option key={item}>{item}</option>)}</select></div><div className="workplace-grid">{filtered.map((item) => { const related = item.relatedCourses.some((course) => course.toLowerCase() === state.student.course.toLowerCase()); const connections = targets.filter((target) => target.workplaceId === item.id); return <article className="workplace-card" key={item.id}><div className="workplace-head"><Avatar fallback={item.name.slice(0, 2).toUpperCase()} /><div><h3>{connections[0]?.businessName ?? item.name}</h3><p>{item.city}, {item.state}</p></div></div><p>{item.description}</p><div className="center-meta"><span>{item.sector}</span><span>{related ? `Relevant to ${state.student.course}` : "Not related to your course"}</span></div><div className="workplace-footer"><small>{connections.length ? "Verified fictional site · Supervisor available" : "Demo listing · Account verification required"}</small><button className="button dark" disabled={!connections.length || !related || state.completion.status === "complete"} onClick={() => { setTargetKey(connections.length === 1 ? `${connections[0].businessId}:${connections[0].siteId}:${connections[0].supervisorEmail}` : ""); setConsent(false); setGeneratedCode(""); go("center"); }}>Connect with supervisor</button></div></article>; })}</div>{!filtered.length && <Empty title="No matching centers">Try another search or state.</Empty>}</Panel></>}
      {section === "center" && role === "student" && <div className="rd-column">
        {placement?.workplaceId ? <>
          <section className="rd-card">
            <div className="rd-card-head"><div><span className="rd-eyebrow">MY PLACEMENT</span><h3 style={{ marginTop: 4 }}>{businessName}</h3></div><span className={`rd-pill ${placement.status === "active" ? "is-done" : placement.status === "scheduled" ? "" : "is-quiet"}`}>{placement.status === "active" ? "Active" : placement.status === "scheduled" ? "Scheduled" : placement.status === "ended" ? "Ended" : placement.status}</span></div>
            <div className="rd-facts">
              <div><span>Training site</span><strong>{placement.location?.label ?? "Not supplied"}</strong><small style={{ color: "var(--muted)", fontSize: 12 }}>{placement.location?.address}</small></div>
              <div><span>Supervisor</span><strong>{placement.supervisorName ?? "Not supplied"}</strong></div>
              <div><span>Dates</span><strong>{placement.periodStart ? `${shortDate(placement.periodStart)} – ${pretty(placement.periodEnd)}` : "Not supplied"}</strong></div>
              <div><span>Workdays</span><strong>{placement.scheduledDays?.map((day) => day.slice(0, 3)).join(", ") || "Not supplied"}</strong></div>
            </div>
            {state.scheduledPlacement && <p style={{ marginTop: 14 }}>Your next placement at {state.scheduledPlacement.snapshot.businessName}, {state.scheduledPlacement.location?.label}, starts on {pretty(state.scheduledPlacement.periodStart)}.</p>}
          </section>
          {!!state.centerHistory?.length && <section className="rd-card is-flush"><div className="rd-rows">{state.centerHistory.map((item, index) => <div className="rd-row" key={`${item.workplaceId}-${item.endedAt}-${index}`}><div className="rd-row-copy"><strong>{item.snapshot?.businessName ?? state.workplaces.find((workplace) => workplace.id === item.workplaceId)?.name ?? "Previous centre"}</strong><small>Ended {pretty(item.endedAt)} · {item.location?.label ?? "Location not supplied"}</small></div><span className="rd-pill is-quiet">Ended</span></div>)}</div></section>}
          {changingPlacement || pendingInvitation ? studentConnectionForm : <section className="rd-card"><h3>Changing training centre?</h3><p style={{ margin: "6px 0 14px" }}>Agree the move with your new workplace and your school first. Your current placement and saved work stay in place until the new supervisor accepts.</p><button className="rd-secondary" onClick={() => { setChangingPlacement(true); setPlacementStep(1); }}>Start a transfer</button></section>}
        </> : <>
          <p style={{ margin: 0, color: "var(--muted)", fontSize: 14 }}>Agree the training site, supervisor, dates and workdays with the workplace. Then create a one-time code for your named supervisor to accept.</p>
          {studentConnectionForm}
          <section className="rd-card"><h3>Still looking for a training centre?</h3><p style={{ margin: "6px 0 14px" }}>Browse listed workplaces related to {state.student.course}.</p><button className="rd-secondary" onClick={() => go("workplaces")}>Find a training centre</button></section>
        </>}
        {state.notifications.filter((item) => item.id.startsWith("supervision-")).slice(-1).map((item) => <p className="rd-card" key={item.id} style={{ margin: 0, fontSize: 13 }}>{item.message}</p>)}
      </div>}
      {section === "center" && role === "supervisor" && <div className="rd-column">
        {codeCard}
        <section className="rd-card is-flush"><div className="rd-card-head" style={{ padding: "16px 20px 0", marginBottom: 6 }}><h3>Where you can accept students</h3></div><div className="rd-rows">{supervisorTargets.map((item) => <div className="rd-row" key={`${item.businessId}:${item.siteId}`}><div className="rd-row-copy"><strong>{item.businessName} · {item.siteName}</strong><small>{item.address}</small></div><span className="rd-pill is-done">Verified</span></div>)}{!supervisorTargets.length && <div className="rd-row"><div className="rd-row-copy"><small>Your business owner must give this named account permission at a verified training site.</small></div></div>}</div></section>
      </div>}

      {section === "logbook" && role === "student" && (() => {
        const monday = mondayOf(entryDate || today);
        const week = buildWeek(state, placement, monday, today);
        const entry = state.entries.find((item) => item.date === entryDate);
        const check = state.checkIns.find((item) => item.date === entryDate);
        const editable = !entry || ["draft", "needs_changes"].includes(entry.status);
        const recordable = canRecordDate(entryDate);
        const weekPhotos = evidence.map((item, index) => ({ item, index })).filter(({ item }) => !!item.date && mondayOf(item.date) === monday);
        const canMove = (days: number) => { const next = addDays(monday, days); return (!placement?.periodStart || addDays(next, 6) >= placement.periodStart) && next <= today; };
        const moveWeek = (days: number) => { const next = addDays(monday, days); const firstWorkday = buildWeek(state, placement, next, today).days.find((day) => day.date <= today)?.date ?? next; openDay(firstWorkday); };
        return <div className="rd-column">
          <div className="rd-page-head" style={{ alignItems: "flex-end", flexWrap: "nowrap" }}>
            <div><span className="rd-eyebrow">WEEK {week.number}{businessName ? ` · ${businessName}` : ""}</span><h2>{longDay(entryDate || today)}</h2></div>
            <div className="rd-actions rd-week-nav" style={{ flex: "none" }}><button className="rd-secondary" disabled={!canMove(-7)} onClick={() => moveWeek(-7)} aria-label="Previous week">‹</button><button className="rd-secondary" disabled={!canMove(7)} onClick={() => moveWeek(7)} aria-label="Next week">›</button></div>
          </div>
          {week.days.length > 0 && <div className="rd-daytabs" role="group" aria-label={`Days in week ${week.number}`}>{week.days.map((day) => <button key={day.date} className={`rd-daytab is-${day.status}`} aria-pressed={day.date === entryDate} disabled={day.status === "next"} onClick={() => openDay(day.date)}>{day.short}<small>{day.date === entryDate && editable && day.status !== "saved" ? "Editing" : DAY_STATUS_LABEL[day.status]}</small></button>)}</div>}
          {!recordable && <p className="rd-error" style={{ background: "var(--paper-soft)", borderColor: "var(--line)", color: "var(--muted)" }}>{!placement?.workplaceId ? "Connect your placement before recording work. Your supervisor accepts your code first." : placement.status === "scheduled" ? `Training starts ${pretty(placement.periodStart)}. You can record work from your first day.` : "This date is outside your agreed training period."}</p>}
          {entry?.status === "needs_changes" && <p className="rd-error"><strong>Returned by {supervisorShort}.</strong> {entry.feedback || "Update the entry and send it again."}</p>}
          {check?.status === "disputed" && <div className="rd-error"><strong>Attendance disputed.</strong> {supervisorShort} didn't confirm you were at work on this day. <button className="rd-link" style={{ color: "inherit" }} onClick={() => act({ type: "RETRY_CHECKIN", date: entryDate }, "Attendance claim sent again. Ask your supervisor to review this day.")}>Send attendance again</button></div>}
          <div className="rd-field"><span>Were you at work?</span><small>Sending a day's entry records you as present. {supervisorFirst === "your supervisor" ? "Your supervisor" : supervisorFirst} confirms it when signing the week.</small>{check && <span><span className={`rd-pill ${check.status === "confirmed" ? "is-done" : check.status === "disputed" ? "is-attention" : ""}`}>Present · {check.status === "pending" ? "waiting" : check.status}</span></span>}</div>
          <label className="rd-field">What did you work on?<small>Your supervisor reads this when signing the week.</small>
            <textarea value={summary} readOnly={!editable} onChange={(event) => setSummary(event.target.value)} maxLength={DAILY_ENTRY_MAX_CHARS} placeholder="What did you do and learn? Keep it short: it must fit the day's box in your printed logbook." />
            <small className={`entry-counter${summary.trim().length > DAILY_ENTRY_MAX_CHARS ? " over" : summary.length >= DAILY_ENTRY_MAX_CHARS - 30 ? " near" : ""}`} aria-live="polite">{summary.length}/{DAILY_ENTRY_MAX_CHARS} characters · fits your printed logbook</small>
          </label>
          <label className="rd-field">Skills or tools <small style={{ display: "inline" }}>(optional)</small><input value={skills} readOnly={!editable} onChange={(event) => setSkills(event.target.value)} placeholder="e.g. Multimeter, Python test scripts" /></label>
          <section className="rd-card">
            <div className="rd-card-head" style={{ marginBottom: 10 }}><h3>Work photo</h3><small style={{ color: "var(--muted)", fontSize: 12 }}>{weekPhotos.length ? `${weekPhotos.length} added this week` : "1 needed this week"}</small></div>
            {photoError && <p className="rd-error" style={{ marginBottom: 12 }}>{photoError}</p>}
            {weekPhotos.length > 0 && <div className="rd-photos" style={{ marginBottom: 12 }}>{weekPhotos.map(({ item, index }) => <figure key={`${item.name}-${index}`}><img src={item.dataUrl} alt={item.name} /><figcaption>{item.name}</figcaption><button onClick={() => setEvidence(evidence.filter((_, i) => i !== index))}>Remove</button></figure>)}</div>}
            <label className="rd-secondary is-block rd-upload">{photoError ? "Choose another photo" : weekPhotos.length ? "Add another photo" : "Choose a photo"}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={!recordable} onChange={(event) => upload(event, "evidence", entryDate)} /></label>
            <p style={{ marginTop: 10, fontSize: 12 }}>A photo taken this week. A photo used in another week can't be reused. This demo keeps photos in this browser.</p>
          </section>
          <div className="rd-sticky"><div className="rd-actions">
            <button className="rd-secondary" disabled={!recordable || !editable || !summary.trim()} onClick={() => saveDay(false)}>Save draft</button>
            <button className="rd-primary" disabled={!recordable || !editable || !summary.trim() || summary.trim().length > DAILY_ENTRY_MAX_CHARS} onClick={() => saveDay(true)}>{entry?.status === "needs_changes" ? `Send ${weekdayName(entryDate)} again` : `Send ${weekdayName(entryDate)}`}</button>
          </div>{entry && !editable && <p style={{ marginTop: 8, fontSize: 12, color: "var(--muted)" }}>{entry.status === "approved" ? "Confirmed by your supervisor." : "Sent. Waiting for your supervisor."} Sent days can't be edited unless they are returned.</p>}</div>
          {contract && <div className="whatsapp-review-slot"><StudentReviewWaiting state={state} contract={contract} onState={(next, message) => { setState(next); setNotice(message); }} /></div>}
        </div>;
      })()}

      {section === "reviews" && role === "supervisor" && (() => {
        const week = supervisorWeeks.find((item) => item.key === reviewWeekKey) ?? supervisorQueue[0] ?? supervisorWeeks.at(-1);
        if (!week) return <div className="rd-column"><button className="rd-back" onClick={() => go("dashboard")}>‹ To review</button><Empty title="No weeks to review">A student's week appears here once they send their entries.</Empty></div>;
        const draft = weeklyDrafts[week.key] ?? { name: week.review?.supervisorName ?? supervisorName, comment: week.review?.feedback ?? "", signature: "" };
        const site = ownPlacement?.location?.label ?? supervisorTargets[0]?.siteName ?? "";
        const business = ownPlacement?.snapshot?.businessName ?? supervisorTargets[0]?.businessName ?? "";
        const evidenceCount = evidence.filter((item) => !!item.date && mondayOf(item.date) === week.start).length;
        return <div className="rd-column">
          <button className="rd-back" onClick={() => go("dashboard")}>‹ To review</button>
          <div className="rd-page-head"><div><span className="rd-eyebrow">{state.student.institution} · {state.student.course}</span><h2>{state.student.name} · week {week.number}</h2><p>{weekRange(week.start)}{business ? ` · ${business}${site ? `, ${site}` : ""}` : ""}</p></div>{week.signed && <span className="rd-pill is-done">Signed {shortDate(week.review?.reviewedAt)}</span>}</div>
          {week.overdue && <p className="rd-error">Overdue. {state.student.institution}'s policy decides whether late sign-off is accepted for this period.</p>}
          <section className="rd-card is-flush"><div className="rd-rows">{week.entries.map((entry) => { const check = state.checkIns.find((item) => item.date === entry.date); return <div className="rd-row" key={entry.date} style={{ alignItems: "flex-start", flexDirection: "column" }}>
            <div className="rd-split" style={{ width: "100%" }}><strong style={{ fontSize: 14 }}>{shortDate(entry.date).replace(/^(\d+) (\w+)$/, `${weekdayName(entry.date).slice(0, 3)} $1`)}</strong><span className={`rd-pill ${entry.status === "approved" ? "is-done" : entry.status === "needs_changes" || check?.status === "disputed" ? "is-attention" : ""}`}>{check?.status === "disputed" ? "Attendance disputed" : entry.status === "needs_changes" ? "Returned" : `Present · ${check?.status === "confirmed" || entry.status === "approved" ? "confirmed" : "claimed"}`}</span></div>
            <p style={{ margin: 0, fontSize: 13, color: "var(--ink)", lineHeight: 1.5 }}>{entry.summary}</p>
            {entry.skills && <small style={{ color: "var(--muted)", fontSize: 12 }}>{entry.skills}</small>}
            {entry.status === "submitted" && <div className="rd-split" style={{ width: "100%", justifyContent: "flex-start", gap: 18 }}>{check?.status === "pending" && <button className="rd-link" onClick={() => act({ type: "CONFIRM_CHECKIN", date: entry.date, status: "disputed" }, `Attendance on ${weekdayName(entry.date)} marked disputed.`)}>Mark attendance disputed</button>}<button className="rd-link" onClick={() => superviseDay(entry.date, false, feedback || "Please add more detail to this day.")}>Return this day</button></div>}
          </div>; })}</div></section>
          <p style={{ margin: 0, fontSize: 12, color: "var(--muted)" }}>Signing confirms each day and its attendance. {evidenceCount} work {evidenceCount === 1 ? "photo" : "photos"} attached this week.</p>
          {!week.signed && <section className="rd-card">
            <h3>Sign week {week.number}</h3>
            <div className="rd-column" style={{ maxWidth: "none", gap: 14, marginTop: 12 }}>
              <label className="rd-field">Your remark<small>Printed in the logbook with your name and the date you sign.</small><textarea value={draft.comment} readOnly={!!week.review?.feedback?.trim()} onChange={(event) => updateWeeklyDraft(week.key, "comment", event.target.value)} maxLength={600} placeholder={`How did ${studentFirst} do this week?`} /></label>
              <label className="rd-field">Note if you return the week <small style={{ display: "inline" }}>(optional)</small><input value={feedback} onChange={(event) => setFeedback(event.target.value)} placeholder="What should they change?" /></label>
              <div className="rd-split"><div className="rd-row-copy"><strong>Signature</strong><small>{draft.name} · sign-off date {pretty(today)}</small></div>{draft.signature ? <img className="weekly-signature-preview" src={draft.signature} alt="Your signature" style={{ maxHeight: 48 }} /> : null}<button className="rd-secondary" onClick={() => setSigningWeek(week.key)}>{draft.signature ? "Sign again" : "Add signature"}</button></div>
              {!week.readyToSign && <p style={{ fontSize: 12 }}>A returned day must be sent again before you can sign this week.</p>}
            </div>
          </section>}
          {!week.signed && <div className="rd-sticky"><div className="rd-actions">
            <button className="rd-secondary" disabled={!week.toCheck} onClick={() => returnWeek(week, feedback || "Please review this week's entries.")}>Return to {studentFirst}</button>
            <button className="rd-primary" disabled={!week.readyToSign || !draft.comment.trim() || !draft.signature} onClick={() => { if (signWeek(week, draft.comment, draft.name, draft.signature)) { setWeeklyDrafts((current) => { const next = { ...current }; delete next[week.key]; return next; }); } }}>Sign week {week.number}</button>
          </div></div>}
          {week.signed && week.review && <section className="rd-card"><span className="rd-eyebrow">SIGNED</span><p style={{ marginTop: 6, color: "var(--ink)" }}>{week.review.feedback}</p>{week.review.signature && <img src={week.review.signature} alt={`Signature of ${week.review.supervisorName}`} style={{ maxHeight: 48, marginTop: 8 }} />}<p style={{ marginTop: 6 }}>{week.review.supervisorName} · {pretty(week.review.reviewedAt)}</p></section>}
        </div>;
      })()}

      {section === "announcements" && role === "student" && state.completion.status === "complete" && <div className="success-callout" role="status">Your logbook is ready for printing. <button className="text-link" onClick={() => go("reports")}>OPEN LOGBOOK</button></div>}
      {section === "announcements" && announcementPanel}
      {section === "roster" && rosterPanel}
      {section === "students" && role === "supervisor" && hasSupervisee && <div className="rd-column">
        <section className="rd-card">
          <div className="rd-record-head"><span className="rd-initials">{initialsOf(state.student.name)}</span><div><h2 style={{ fontSize: 22 }}>{state.student.name}</h2><p>{state.student.institution} · {state.student.course} · {state.student.matricNumber}</p></div></div>
          <div className="rd-facts" style={{ marginTop: 16 }}>
            <div><span>Training site</span><strong>{ownPlacement?.snapshot?.businessName ?? "Not supplied"}</strong><small style={{ color: "var(--muted)", fontSize: 12 }}>{ownPlacement?.location?.label}</small></div>
            <div><span>Dates</span><strong>{ownPlacement?.periodStart ? `${shortDate(ownPlacement.periodStart)} – ${pretty(ownPlacement.periodEnd)}` : "Not supplied"}</strong></div>
            <div><span>Weeks signed</span><strong>{supervisorWeeks.filter((week) => week.signed).length} of {totalWeeks(ownPlacement) || supervisorWeeks.length}</strong></div>
            <div><span>Status</span><strong>{ownPlacement?.status === "active" ? "Active" : ownPlacement?.status === "scheduled" ? "Scheduled" : "Ended"}</strong></div>
          </div>
        </section>
        <section className="rd-card is-flush"><div className="rd-card-head" style={{ padding: "16px 20px 0", marginBottom: 6 }}><h3>Weeks</h3></div><div className="rd-rows">{[...supervisorWeeks].reverse().map((week) => <button key={week.key} className="rd-row" onClick={() => { setReviewWeekKey(week.key); go("reviews"); }}><span className="rd-row-copy"><strong>Week {week.number} · {weekRange(week.start)}</strong><small>{week.signed ? `Signed ${pretty(week.review?.reviewedAt)}` : `${week.entries.length} ${week.entries.length === 1 ? "day" : "days"} sent`}</small></span><span className={`rd-pill ${week.signed ? "is-done" : week.returned ? "is-attention" : week.overdue ? "is-attention" : ""}`}>{week.signed ? "Signed" : week.returned ? "Returned" : week.readyToSign ? "Ready to sign" : week.toCheck ? "To check" : "Waiting"}</span></button>)}{!supervisorWeeks.length && <div className="rd-row"><small style={{ color: "var(--muted)" }}>No weeks sent yet.</small></div>}</div></section>
        <section className="rd-card"><h3>Final workplace assessment</h3><p style={{ margin: "6px 0 14px" }}>{ownPlacement?.periodEnd && ownPlacement.periodEnd < today ? "Training has ended. Complete your assessment of the student's work." : `Opens after ${pretty(ownPlacement?.periodEnd)}.`}</p><button className="rd-secondary" onClick={() => go("reports")}>Open assessment</button></section>
      </div>}
      {section === "students" && role === "institution" && !institutionViewing && !(recordEmail === state.student.email) && <div className="rd-wide">{progressTable}</div>}
      {section === "students" && role === "institution" && !institutionViewing && recordEmail === state.student.email && (() => {
        const row = progressRows.find((item) => item.email === recordEmail)!;
        const weeksDesc = [...recordWeeks].reverse();
        const ended = !!placement?.periodEnd && placement.periodEnd < today;
        const steps: { title: string; who: string; state: string; tone: "done" | "attention" | "waiting" | "later" }[] = [
          { title: "Daily entries", who: sampleGapWeek ? `${state.student.name.split(" ")[0]} · days missing in week ${sampleGapWeek.number}` : `${state.student.name.split(" ")[0]} · up to date`, state: sampleGapWeek ? "In progress" : "Up to date", tone: sampleGapWeek ? "attention" : "done" },
          { title: "Weekly sign-offs", who: sampleWaiting.length ? `${placement?.supervisorName ?? "Supervisor"} · week ${sampleWaiting[0].number} waiting` : placement?.supervisorName ?? "Supervisor", state: `${signedWeeks} of ${weeksInTraining || recordWeeks.length}`, tone: weeksInTraining && signedWeeks >= weeksInTraining ? "done" : "waiting" },
          { title: "Final workplace assessment", who: `${placement?.supervisorName ?? "Supervisor"} · after ${shortDate(placement?.periodEnd)}`, state: state.completion.status === "complete" ? "Done" : ended ? "Open" : "Not open", tone: state.completion.status === "complete" ? "done" : ended ? "waiting" : "later" },
          { title: "Academic review", who: "Your department · after all sign-offs", state: state.completion.status === "complete" ? "Open" : "Not open", tone: state.completion.status === "complete" ? "waiting" : "later" },
        ];
        return <div className="rd-wide">
          <button className="rd-back" onClick={() => setRecordEmail("")}>‹ Training progress · {row.status} · {row.name}</button>
          <section className="rd-card">
            <div className="rd-record-head"><span className="rd-initials">{initialsOf(state.student.name)}</span><div><h2>{state.student.name}</h2><p>{state.student.matricNumber} · {state.student.course} · {state.student.institution}</p></div></div>
            <div className="rd-facts is-four" style={{ marginTop: 18 }}>
              <div><span>Training site</span><strong>{row.site}</strong></div>
              <div><span>Workplace supervisor</span><strong>{placement?.supervisorName ?? "Not connected"}</strong></div>
              <div><span>Training dates</span><strong>{placement?.periodStart ? `${shortDate(placement.periodStart)} – ${pretty(placement.periodEnd)}` : "Not supplied"}</strong></div>
              <div><span>Who acts next</span><strong>{row.who} · {row.whoDetail}</strong></div>
            </div>
          </section>
          <div className="rd-grid-2">
            <div className="rd-wide">
              <section className="rd-card is-flush"><div className="rd-card-head" style={{ padding: "16px 20px 0", marginBottom: 6 }}><h3>Completion steps</h3></div><div className="rd-steps">{steps.map((step) => <div key={step.title} className={`rd-step is-${step.tone}`}><StepMark tone={step.tone} /><div className="rd-step-copy"><strong>{step.title}</strong><small>{step.who}</small></div><span className={`rd-pill ${step.tone === "done" ? "is-done" : step.tone === "attention" ? "is-attention" : step.tone === "later" ? "is-later" : ""}`}>{step.state}</span></div>)}</div></section>
              <section className="rd-card is-flush">
                <div className="rd-card-head" style={{ padding: "16px 20px 0", marginBottom: 6 }}><div><h3>Weeks</h3><p style={{ marginTop: 4 }}>Read-only. Signed weeks keep the signer's words and date.</p></div></div>
                <div className="rd-table-wrap"><table className="rd-table"><thead><tr><th>Week</th><th>Status</th><th>Signed</th><th>Supervisor's remark</th></tr></thead>
                  <tbody>{weeksDesc.slice(0, institutionExportReady ? weeksDesc.length : 6).map((week) => <tr key={week.start}><td><strong>{week.number}</strong> · {weekRange(week.start)}</td><td><WeekPill week={week} /></td><td>{week.review?.supervisorName ? <>{week.review.supervisorName}<small>{pretty(week.review.reviewedAt)}</small></> : "–"}</td><td>{week.review?.feedback ?? "–"}</td></tr>)}
                  {!weeksDesc.length && <tr><td colSpan={4} style={{ color: "var(--muted)" }}>No weeks recorded yet.</td></tr>}</tbody></table></div>
                {weeksDesc.length > 6 && <div className="rd-table-foot"><span>Showing the latest 6 of {weeksDesc.length} weeks</span></div>}
              </section>
            </div>
            <div className="rd-wide">
              <section className="rd-card"><h3>Placement history</h3><p style={{ marginTop: 8, color: "var(--ink)" }}><strong>{row.site}</strong></p><p>{placement?.supervisorName ? `Accepted by ${placement.supervisorName}. Active from ${pretty(placement.periodStart)}.` : "Not connected yet."}</p>{(state.centerHistory ?? []).map((item, index) => <p key={index} style={{ marginTop: 6 }}>Earlier: {item.snapshot?.businessName ?? "Previous centre"} · ended {pretty(item.endedAt)}</p>)}{!state.centerHistory?.length && <p style={{ marginTop: 6 }}>No transfers.</p>}</section>
              <section className="rd-card"><h3>Logbook</h3><p style={{ margin: "8px 0 14px" }}>{state.student.institution} format, pinned to this record.</p>{state.completion.status === "complete" ? <div className="rd-actions"><button className="rd-secondary" onClick={() => setInstitutionViewing(true)}>View logbook</button><button className="rd-primary" onClick={downloadInstitutionReport}>Download PDF</button></div> : <button className="rd-secondary" disabled>Opens when training is complete</button>}</section>
            </div>
          </div>
        </div>;
      })()}
      {/* School reads the completed logbook on-site (read-only); it may only open once the student has finished IT. */}
      {section === "students" && role === "institution" && institutionViewing && state.completion.status === "complete" && !institutionExportReady && <><div className="logbook-view-bar no-print"><button className="button outline" onClick={() => setInstitutionViewing(false)}>← Back to students</button><button className="button dark" onClick={() => window.print()}>Save as PDF</button></div><LogbookDocument key={state.placement.id ?? "legacy"} state={state} workplace={selected} evidence={evidence} studentPhoto={photos.student} institutionLogo={photos.institution} role="institution" readonly /></>}


      {section === "students" && role === "supervisor" && !hasSupervisee && <Empty title="No supervisees yet">Use Add supervisee to check and accept a student's one-time code.</Empty>}
      {section === "reports" && role === "student" && (() => {
        const complete = state.completion.status === "complete";
        const ended = placement?.status === "ended" || (!!placement?.periodEnd && placement.periodEnd < today);
        const gapDays = recordWeeks.flatMap((week) => week.days.filter((day) => day.status === "missing" || day.status === "returned" || day.status === "draft").map((day) => ({ ...day, week: week.number })));
        const waitingWeeks = recordWeeks.filter((week) => week.status === "waiting");
        const photoWeeks = imageWeeksMissing;
        type Tone = "done" | "attention" | "waiting" | "later";
        const steps: { title: string; who: string; detail: string; tone: Tone; action?: ReactNode }[] = [
          { title: "Daily entries", who: "You", tone: !placement?.workplaceId ? "later" : gapDays.length ? "attention" : "done", detail: !placement?.workplaceId ? "after your placement is accepted" : gapDays.length ? `${gapDays.slice(0, 3).map((day) => `${day.short} ${shortDate(day.date)}`).join(", ")}${gapDays.length > 3 ? ` and ${gapDays.length - 3} more` : ""} ${gapDays.length === 1 ? "needs" : "need"} attention` : "every workday so far is recorded", action: gapDays.length ? <button className="rd-link" onClick={() => openDay(gapDays[0].date)}>Open week {gapDays[0].week}</button> : undefined },
          { title: "Work photos", who: "You", tone: photoWeeks.length ? "attention" : state.entries.length ? "done" : "later", detail: photoWeeks.length ? `${photoWeeks.length} ${photoWeeks.length === 1 ? "week needs" : "weeks need"} a photo, starting w/c ${shortDate(photoWeeks[0])}` : state.entries.length ? "one photo for every worked week" : "one photo for each worked week", action: photoWeeks.length ? <button className="rd-link" onClick={() => openDay(photoWeeks[0])}>Add photo</button> : undefined },
          { title: `Weekly sign-offs · ${signedWeeks} of ${weeksInTraining || recordWeeks.length || "–"}`, who: placement?.supervisorName ?? "Your supervisor", tone: weeksInTraining && signedWeeks >= weeksInTraining ? "done" : waitingWeeks.length ? "waiting" : "later", detail: waitingWeeks.length ? `week ${waitingWeeks[0].number} waiting since ${shortDate(waitingWeeks[0].end)}` : "signs each week after you send it" },
          { title: "Final workplace assessment", who: placement?.supervisorName ?? "Your supervisor", tone: complete ? "done" : ended ? "waiting" : "later", detail: ended || complete ? "after your last week" : `opens after ${shortDate(placement?.periodEnd) || "your end date"}` },
          { title: "Confirm training is done", who: "You", tone: complete ? "done" : ended || signedWeeks > 0 ? "waiting" : "later", detail: complete ? `confirmed ${pretty(state.completion.completedAt)}` : "after your weeks are signed" },
          { title: "Academic review and submission", who: state.student.institution, tone: "later", detail: "your school decides how the final logbook is submitted" },
        ];
        const open = steps.filter((step) => step.tone !== "done").length;
        return <div className="rd-column no-print">
          <div className="rd-page-head"><div><span className="rd-eyebrow">{state.student.institution} format</span></div></div>
          <section className="rd-lead">
            <h2>{complete ? "Your logbook is ready" : `${open} ${open === 1 ? "thing" : "things"} before you can submit`}</h2>
            <p>{complete ? "Print it or save it as a PDF. Your school decides how the final logbook is submitted." : "Each one shows who acts next. Your school decides how the final logbook is submitted."}</p>
            {complete && <button className="rd-primary is-block" onClick={() => window.print()}>Print or save as PDF</button>}
          </section>
          <section className="rd-card is-flush"><div className="rd-steps">{steps.map((step) => <div key={step.title} className={`rd-step is-${step.tone}`}><StepMark tone={step.tone} /><div className="rd-step-copy"><strong>{step.title}</strong><small>{step.who} · {step.detail}</small></div>{step.action}</div>)}</div></section>
          {!complete && <section className="rd-card">
            <h3>Logbook preview</h3>
            <p style={{ margin: "6px 0 14px" }}>Your printable logbook opens when your training is done and confirmed. Fields someone still owes print as blank, with their name.</p>
            {imageWeeksMissing.length > 0 && <p className="rd-error" style={{ marginBottom: 12 }}>Add one real photo for each worked week before confirming completion.</p>}
            {completionControl}
          </section>}
          <details className="rd-card"><summary style={{ fontWeight: 700, cursor: "pointer" }}>Presentation file (planned)</summary><div style={{ marginTop: 12 }}>{presentationPanel}</div></details>
        </div>;
      })()}
      {/* Supervisor contributes attendance/assessment input only — never the compiled logbook, a print button or a PDF. */}
      {section === "reports" && role === "supervisor" && !!ownPlacement?.periodStart && canReadDate(ownPlacement.periodStart) && <LogbookDocument key={state.placement.id ?? "legacy"} state={supervisorRecord} workplace={state.workplaces.find((item) => item.id === ownPlacement?.workplaceId)} evidence={evidence.filter((item) => !!item.date && canReadDate(item.date))} studentPhoto={photos.student} institutionLogo={photos.institution} role="supervisor" />}
      {/* Student views and prints their own compiled logbook, only after completion. */}
      {section === "reports" && role === "student" && state.completion.status === "complete" && <LogbookDocument key={state.placement.id ?? "legacy"} state={state} workplace={selected} evidence={evidence} studentPhoto={photos.student} institutionLogo={photos.institution} role="student" />}

      {section === "billing" && <div className="content-grid"><Panel title="Institution access" eyebrow="OPAY BILLING" action={<Badge value={paid ? "active" : "inactive"} />}><p className="lead">The prototype simulates a verified OPay bank transfer and 365 days of institution access. No money moves in this screen.</p><div className="billing-preview"><span>OPAY PAYMENT PREVIEW</span><strong>Annual institution plan</strong><small>No live account number or payment request is generated in this browser demo.</small></div><button className="button dark" disabled={paid} onClick={() => act({ type: "SIMULATE_PAYMENT" }, "Demo institution access activated. No real payment occurred.")}>Simulate verified payment</button></Panel><Panel title="Access status" eyebrow="ACCOUNT"><div className="data-list"><div><span>Provider</span><strong>OPay simulation</strong></div><div><span>Status</span><Badge value={paid ? "active" : "inactive"} /></div><div><span>Started</span><strong>{pretty(state.entitlement.startedAt)}</strong></div><div><span>Expires</span><strong>{pretty(state.entitlement.expiresAt)}</strong></div></div><p className="hint">Student and workplace supervisor work continues if institution access lapses.</p></Panel></div>}

      {section === "profile" && <div className="content-grid"><Panel title={roleName[role]} eyebrow="PROFILE PHOTO / LOGO"><div className="profile-preview"><Avatar src={photos[role]} fallback={roleAvatar[role]} size="large" /><div><strong>{role === "student" ? "Passport photograph" : role === "supervisor" ? "Business logo" : "Institution logo"}</strong><p>Upload a JPG, PNG or WebP image under 750 KB. It is stored only in this browser.</p></div></div><label className="upload-control">Upload {role === "student" ? "passport photograph" : "logo"}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => upload(event, role)} /></label>{photos[role] && <button className="text-link" onClick={() => { setPhotos((current) => ({ ...current, [role]: "" })); try { localStorage.removeItem(profileKey[role]); } catch {} }}>REMOVE IMAGE</button>}</Panel><Panel title="Account details" eyebrow="DEMO IDENTITY"><div className="data-list"><div><span>Role</span><strong>{role}</strong></div><div><span>Name</span><strong>{roleName[role]}</strong></div>{role === "student" && <><div><span>Course</span><strong>{state.student.course}</strong></div><div><span>Matric number</span><strong>{state.student.matricNumber}</strong></div></>}</div><p className="hint">This is a presentation identity. Authentication and server uploads are not connected.</p></Panel></div>}

      {section === "profile" && role === "student" && <div className="profile-actions"><Panel title="Training center" eyebrow="SUPERVISOR CONNECTION"><p className="lead">{selected ? `Your current record at ${placement?.snapshot?.businessName ?? selected.name} is preserved while you arrange any new attachment.` : "Agree a course-related placement with your workplace."}</p>{hasChosenCenter && <p className="hint">Your school needs written permission from its careers office before you change an attachment. Confirm you have it when you make a transfer code.</p>}<button className="button dark" onClick={() => go("workplaces")}>{hasChosenCenter ? "Arrange a new connection" : "Find workplace"}</button>{!!state.centerHistory?.length && <div className="record-list">{state.centerHistory.map((item, index) => <div className="record" key={`${item.workplaceId}-${item.endedAt}-${index}`}><div><strong>{item.snapshot?.businessName ?? state.workplaces.find((workplace) => workplace.id === item.workplaceId)?.name ?? "Previous center"}</strong><small>Ended {pretty(item.endedAt)} · {item.location?.label ?? "Location not supplied"}</small></div></div>)}</div>}</Panel></div>}
      {section === "profile" && role === "supervisor" && personalPhotoPanel}
      {section === "profile" && (signedInAccess === null ? <DemoSwitcher role={role} onGuide={() => go("guide")} /> : <Panel title="Your account"><p>{actorEmail}</p><Link href="/sign-in">Sign in with a different account</Link></Panel>)}
      {section === "guide" && <div className="content-grid"><Panel title="Walk through the sample" eyebrow="SAMPLE GUIDE"><div className="guide-list">{["Institution staff add the student's school roster record.", "The verified business owner invites a named supervisor for an approved training site.", "The student agrees a placement with that workplace and generates a one-time code for the named supervisor, dates and schedule.", "The supervisor checks the code and accepts the student into their supervisee list.", "Student records daily work and attendance during the agreed training period; the named supervisor reviews and signs their own weeks.", "Student confirms completion and prints the completed logbook. The institution downloads completed student reports."].map((step, index) => <div key={step}><span>{index + 1}</span><p>{step}</p></div>)}</div></Panel><Panel title="Demo controls" eyebrow="BROWSER-LOCAL DATA"><p className="lead">Open Profile to switch among the three demo dashboards. Your actions persist across role changes in this browser.</p><button className="button outline" onClick={() => { setState(initialDemoState()); setEvidence([]); setNotice("Demo records reset. Uploaded profile images remain available."); go("dashboard"); }}>Reset presentation records</button><p className="hint">All people, workplaces, training center decisions and payment events shown here are fictional.</p></Panel></div>}
      {institutionExportReady && role === "institution" && state.completion.status === "complete" && <div className="completed-report-export"><LogbookDocument key={state.placement.id ?? "legacy"} state={state} workplace={selected} evidence={evidence} studentPhoto={photos.student} institutionLogo={photos.institution} role="institution" readonly /></div>}
    </div></main>
    <nav className="mobile-bottom-nav rd-tabbar no-print" aria-label={`${role} primary navigation`} style={{ ["--tabs" as string]: mobileItems.length }}>{mobileItems.map((item) => <button key={item.id} type="button" aria-current={isCurrent(item.id) ? "page" : undefined} onClick={() => go(item.id)}><Icon name={item.icon} size={22} /><span>{item.id === "dashboard" && role === "supervisor" && supervisorQueue.length ? `${item.mobileLabel} · ${supervisorQueue.length}` : item.mobileLabel}</span></button>)}</nav>
  </div>;
}
