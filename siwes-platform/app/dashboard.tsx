"use client";

import { DAILY_ENTRY_MAX_CHARS } from "@/lib/entry-limits";
import Link from "next/link";
import { useEffect, useMemo, useState, type ChangeEvent, type ReactNode } from "react";
import { initialDemoState, loadDemoState, missingEvidenceWeeks, reduceDemo, saveDemoState, studentAnnouncements, type DemoAction, type DemoEntry, type DemoState } from "@/lib/demo";
import { inviteAccount, loadAccounts, revokeAccount, saveAccounts, type AccountAccess, type DemoAccount } from "@/lib/demo-auth";
import { duplicateEvidenceWeek } from "@/lib/evidence";
import { loadContractState, STORAGE_KEY_CONTRACT, type AccountContractState } from "@/lib/account-contract";
import { acceptSupervisionCode, canSupervisorReviewDate, createSupervisionCode, currentDemoPlacement, declineSupervisionCode, hashSupervisionCode, listSupervisionTargets, previewSupervisionCode, revokeSupervisionCode, type SupervisionPreview } from "@/lib/supervision";
import LogbookDocument from "./logbook-document";
import SignaturePad from "./signature-pad";
import { StudentReviewWaiting, SupervisorWhatsAppPanel } from "@/components/whatsapp-review-panel";

type Role = "student" | "supervisor" | "institution";
type Section = "dashboard" | "workplaces" | "center" | "logbook" | "attendance" | "reviews" | "students" | "reports" | "billing" | "profile" | "guide" | "roster" | "announcements" | "presentation" | "team" | "menu";
type NavItem = { id: Section; label: string; icon: string };
type Upload = { name: string; dataUrl: string; date?: string };
const nav: Record<Role, NavItem[]> = {
  student: [
    { id: "dashboard", label: "Dashboard", icon: "house" }, { id: "workplaces", label: "Find workplace", icon: "briefcase" },
    { id: "logbook", label: "Logbook & attendance", icon: "book-open" }, { id: "reports", label: "Report & presentation", icon: "document" }, { id: "announcements", label: "School notices", icon: "bell" },
  ],
  supervisor: [
    { id: "dashboard", label: "Dashboard", icon: "house" }, { id: "center", label: "Add supervisee", icon: "users" },
    { id: "team", label: "Workplace access", icon: "user" },
    { id: "students", label: "My students", icon: "users" },
    { id: "reviews", label: "Review work & attendance", icon: "book-open" }, { id: "reports", label: "Student assessment", icon: "chart" },
  ],
  institution: [
    { id: "dashboard", label: "Dashboard", icon: "house" }, { id: "roster", label: "Add student information", icon: "users" }, { id: "team", label: "Staff access", icon: "user" }, { id: "announcements", label: "Announcements", icon: "bell" }, { id: "students", label: "Students", icon: "user" },
    { id: "billing", label: "Billing", icon: "wallet" },
  ],
};
const roleName: Record<Role, string> = { student: "Amara Okafor", supervisor: "Workplace", institution: "Caritas University" };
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
      const session = JSON.parse(localStorage.getItem("siwapp-demo-session-v1") ?? "null");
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
  const sideItems: NavItem[] = role === "student" ? nav.student.map((item) => item.id === "workplaces" && hasTrainingCenter ? { id: "center", label: "My training center", icon: "location-pin" } : item) : nav[role];
  const mobileSections: Section[] = role === "student" ? ["dashboard", hasTrainingCenter ? "center" : "workplaces", "logbook", "reports"] : role === "supervisor" ? ["dashboard", "center", "students", "reviews"] : ["dashboard", "students", "announcements", "roster"];
  const mobileItems = mobileSections.map((id) => sideItems.find((item) => item.id === id)!).map((item) => ({ ...item, mobileLabel: ({ workplaces: "Find", center: role === "student" ? "Center" : "Add", logbook: "Logbook", reviews: "Reviews", reports: "Report", roster: "Roster", announcements: "Notices", students: "Students" } as Partial<Record<Section, string>>)[item.id] ?? item.label }));
  const moreItems = role === "student" ? [] : sideItems.filter((item) => !mobileSections.includes(item.id));
  const pageIntro = section === "dashboard" ? (role === "student" ? "Your chosen workplace, daily record and next step in one view." : role === "supervisor" ? "Add a supervisee and review their attendance and work." : "Manage this year’s students, staff and training records.") : (role === "student" ? "Your industrial training record" : role === "supervisor" ? "Workplace administration and student review" : "Institution administration and oversight");
  const heading = section === "dashboard" ? `${role === "supervisor" ? "WORKPLACE" : role.toUpperCase()} DASHBOARD` : ({ workplaces: "FIND TRAINING CENTERS", center: role === "supervisor" ? "ADD SUPERVISEE" : "MY TRAINING CENTER", logbook: "LOGBOOK & ATTENDANCE", attendance: "ATTENDANCE", reviews: "REVIEW WORK & ATTENDANCE", students: role === "supervisor" ? "MY STUDENTS" : "STUDENTS", reports: role === "student" ? "REPORT & PRESENTATION" : "STUDENT ASSESSMENT", billing: "INSTITUTION BILLING", profile: "MY PROFILE", guide: "PRESENTATION GUIDE", roster: "ADD STUDENT INFORMATION", announcements: role === "institution" ? "ANNOUNCEMENTS" : "SCHOOL NOTICES", presentation: "REPORT & PRESENTATION", team: role === "institution" ? "STAFF ACCESS" : "WORKPLACE ACCESS", menu: "MENU" } as Record<Section, string>)[section];

  function go(next: Section) {
    if (role === "institution" && (next === "logbook" || next === "reports")) return;
    if (role !== "student" && next === "logbook") return;
    if (role === "student" && next === "announcements") {
      const latest = state?.announcements[0]?.id ?? "";
      setLastReadNotificationId(latest);
      try { localStorage.setItem(`siwit-last-read-school-notice-${role}`, latest); } catch { /* Read state remains in memory. */ }
    }
    setSection(next); setInstitutionViewing(false); setNotice(""); window.scrollTo({ top: 0, behavior: "smooth" });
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
      const session = JSON.parse(localStorage.getItem("siwapp-demo-session-v1") ?? "null");
      if (session) return typeof session.email === "string" ? session.email.trim().toLowerCase() : "";
    } catch { return ""; }
    // Explicit fictional perspectives are available only when there is no signed-in session.
    return role === "supervisor" ? "coal-owner@example.test" : role === "student" ? record.student.email : "";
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
      commitConnection(result.state); setGeneratedCode(result.code ?? ""); setNotice("Share this code only with your named supervisor. It expires in 24 hours and can be accepted once.");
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
  function upload(event: ChangeEvent<HTMLInputElement>, kind: Role | "evidence") {
    const file = event.target.files?.[0]; event.target.value = ""; if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 750_000) { setNotice("Choose a JPG, PNG or WebP image under 750 KB."); return; }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") return;
      if (kind === "evidence") {
        const date = evidenceDate || today;
        const candidate = { name: file.name, dataUrl: reader.result, date };
        const trainingStart = [...state?.entries.map((entry) => entry.date) ?? [], ...evidence.map((item) => item.date ?? ""), date].filter(Boolean).sort()[0] ?? date;
        const previousWeek = duplicateEvidenceWeek(evidence.map((item) => ({ ...item, date: item.date ?? date })), candidate, trainingStart);
        if (previousWeek !== null) { setNotice(`You have uploaded this photo in week ${previousWeek}, please upload another photo.`); return; }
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
  const imageWeeksMissing = missingEvidenceWeeks(state.entries, evidence.map((item) => item.date ?? ""));
  const pendingInvitation = state.supervisionInvitations?.find((item) => item.status === "issued" && item.studentEmail === state.student.email);
  const centerNote = role === "supervisor" ? "Enter the one-time code shared by a student who agrees to train with you." : placement?.status === "scheduled" ? `Your placement is confirmed. Training starts on ${pretty(placement.periodStart)}.` : active ? `Your supervisor is ${placement?.supervisorName ?? "recorded in your existing training record"}. Keep your daily record up to date.` : placement?.status === "ended" ? "Your agreed training period has ended. Your recorded work is preserved." : pendingInvitation ? "Your code is ready for your named supervisor to accept. Training has not started." : "Agree a placement with the workplace, then share your supervision code with the authorised supervisor.";
  const linkedPlacements = [state.placement, state.scheduledPlacement, ...(state.centerHistory ?? [])].filter((item) => item?.supervisorEmail === actorEmail && !!contract && canSupervisorReviewDate(state, contract, actorEmail, item.periodStart ?? today));
  const hasSupervisee = linkedPlacements.length > 0;
  const ownPlacement = linkedPlacements[0] as DemoState["placement"] | undefined;
  const reviewSegments = [...new Set(approved.map((entry) => `${weekStart(entry.date)}|${entry.assignmentId ?? ""}`))].map((key) => { const [start, assignment] = key.split("|"); return { key, start, assignmentId: assignment || undefined }; });
  const connectionDetails = <div className="data-list"><div><span>Student</span><strong>{state.student.name}</strong></div><div><span>Workplace</span><strong>{placement?.snapshot?.businessName ?? selected?.name ?? "Not connected"}</strong></div><div><span>Training site</span><strong>{placement?.location?.label ?? "Not connected"}</strong></div><div><span>Address</span><strong>{placement?.location?.address ?? "Not connected"}</strong></div><div><span>Supervisor</span><strong>{placement?.supervisorName ?? "Not connected"}</strong></div><div><span>Training period</span><strong>{placement?.periodStart ? `${pretty(placement.periodStart)} – ${pretty(placement.periodEnd)}` : "Not supplied"}</strong></div><div><span>Agreed work days</span><strong>{placement?.scheduledDays?.join(", ") || "Not supplied"}</strong></div></div>;
  const addSuperviseeForm = <div className="form-block"><p>Ask the student to share their supervision code. You accept the placement and become their named supervisor together.</p><p className="hint">{supervisorTargets.length ? `${supervisorName} · ${supervisorTargets.map((item) => `${item.businessName}, ${item.siteName}`).join("; ")}` : "This account needs an active supervisor role and permission to accept students at a verified training site."}</p><label>Supervision code<input autoComplete="off" spellCheck={false} maxLength={64} value={enteredSupervisionCode} onChange={(event) => { setEnteredSupervisionCode(event.target.value); setSupervisionPreview(null); setPreviewHash(""); }} placeholder="Code shared by the student" /></label><button className="button dark" disabled={!supervisorTargets.length || !enteredSupervisionCode.trim() || codeBusy} onClick={checkConnection}>{codeBusy ? "Checking…" : "Check code"}</button>{supervisionPreview && <div className="detail-record"><div><h3>{supervisionPreview.studentName}</h3><p>{supervisionPreview.institutionName} · {supervisionPreview.course}</p><p>{supervisionPreview.businessName} · {supervisionPreview.siteName}</p><small>{supervisionPreview.address}</small><p>{pretty(supervisionPreview.periodStart)} – {pretty(supervisionPreview.periodEnd)}</p><small>{supervisionPreview.scheduledDays.join(", ")} · Supervisor: {supervisionPreview.supervisorName}</small><div className="button-row"><button className="button dark" onClick={() => finishConnection(true)}>Accept and add supervisee</button><button className="button outline" onClick={() => finishConnection(false)}>Decline connection</button></div></div></div>}</div>;
  const studentConnectionForm = <div className="form-block"><p>Choose the supervisor you agreed to train with. The workplace authorises this account for the site shown here.</p><label>Workplace, site and named supervisor<select value={targetKey} onChange={(event) => { setTargetKey(event.target.value); setConsent(false); setGeneratedCode(""); }}><option value="">Choose your agreed supervisor</option>{targets.map((item) => { const key = `${item.businessId}:${item.siteId}:${item.supervisorEmail}`; return <option key={key} value={key}>{item.businessName} · {item.siteName} · {item.supervisorName}</option>; })}</select></label>{!targets.length && <p className="hint">Your workplace needs a verified business account and an authorised supervisor before you can connect.</p>}{target && <div className="detail-record"><div><strong>{target.supervisorName}</strong><p>{target.businessName} · {target.siteName}</p><small>{target.address}</small></div></div>}<div className="entry-meta-fields"><label>Agreed start date<input type="date" value={periodStart} onChange={(event) => setPeriodStart(event.target.value)} /></label><label>Agreed end date<input type="date" min={periodStart} value={periodEnd} onChange={(event) => setPeriodEnd(event.target.value)} /></label></div><fieldset className="supervision-days"><legend>Agreed work days</legend>{["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((day) => <label className="consent-row" key={day}><input type="checkbox" checked={scheduledDays.includes(day)} onChange={(event) => setScheduledDays((current) => event.target.checked ? [...current, day] : current.filter((item) => item !== day))} />{day}</label>)}</fieldset>{!!placement?.workplaceId && <><p className="hint">Your current placement stays in place while this transfer is pending. Previous entries and signatures are retained.</p><label>Last agreed day at your current workplace<input type="date" max={periodStart} value={previousEndsOn} onChange={(event) => setPreviousEndsOn(event.target.value)} /></label><label className="consent-row"><input type="checkbox" checked={schoolPermission} onChange={(event) => setSchoolPermission(event.target.checked)} />I have the written Careers Department permission required by my school to change my attachment.</label></>}<label className="consent-row"><input type="checkbox" checked={consent} disabled={!target} onChange={(event) => setConsent(event.target.checked)} />{target ? `I agree to be supervised by ${target.supervisorName} at ${target.businessName}, ${target.siteName}, for these training dates and work days.` : "Choose your named supervisor before agreeing to this connection."}</label><button className="button dark" disabled={!target || !consent || !periodStart || !periodEnd || !scheduledDays.length || codeBusy || !!placement?.workplaceId && (!previousEndsOn || !schoolPermission) || state.completion.status === "complete"} onClick={generateConnection}>{codeBusy ? "Generating…" : pendingInvitation ? "Replace supervision code" : "Generate supervision code"}</button>{generatedCode && <div className="success-callout"><strong>Your one-time supervision code</strong><label>Share only with your named supervisor<input value={generatedCode} readOnly autoComplete="off" /></label><button className="button outline" onClick={async () => { try { await navigator.clipboard.writeText(generatedCode); setNotice("Code copied. Share it only with your named supervisor."); } catch { setNotice("Select the code and copy it manually."); } }}>Copy code</button></div>}{pendingInvitation && <div><p>Code expires {new Date(pendingInvitation.expiresAt).toLocaleString("en-NG", { timeZone: "Africa/Lagos" })}. {generatedCode ? "" : "The raw code is shown only when generated. Replace it if you no longer have it."}</p><button className="button outline" onClick={() => { const latest = loadDemoState(); const result = revokeSupervisionCode(latest, currentActor(latest), pendingInvitation.id); if (result.ok) { commitConnection(result.state); setGeneratedCode(""); setNotice("Code cancelled. Your existing placement is unchanged."); } else setNotice(result.error ?? "Code unavailable."); }}>Cancel code</button></div>}</div>;
  const attendanceReview = <Panel title="Attendance from daily entries" eyebrow="SUPERVISOR REVIEW" className="integrated-attendance"><p className="lead">Each submitted work entry includes an attendance claim for the same date.</p><div className="record-list">{state.checkIns.filter((item) => canReadDate(item.date)).map((item) => <div className="record" key={item.date}><div><strong>{pretty(item.date)}</strong><small>Student’s own words: “{state.entries.find((entry) => entry.date === item.date)?.summary ?? "No matching work entry"}”</small></div><Badge value={item.status} />{item.status === "pending" && <div className="record-actions"><button className="button dark" onClick={() => act({ type: "CONFIRM_CHECKIN", date: item.date, status: "confirmed" }, "Attendance confirmed.")}>Confirm</button><button className="button outline" onClick={() => act({ type: "CONFIRM_CHECKIN", date: item.date, status: "disputed" }, "Attendance disputed.")}>Dispute</button></div>}</div>)}{!state.checkIns.some((item) => canReadDate(item.date)) && <Empty title="No attendance to review">Student attendance appears when an entry is submitted.</Empty>}</div></Panel>;
  const rosterPanel = <div className="content-grid"><Panel title="Add student information" eyebrow="INSTITUTION"><p className="lead">Add each student's email, registration number and department for this IT year. Only an email on the list can pass the student sign-in demo.</p><div className="form-block"><label>Student email<input type="email" value={rosterEmail} onChange={(event) => setRosterEmail(event.target.value)} placeholder="student@example.test" /></label><label>Registration or matric number<input value={rosterNumber} onChange={(event) => setRosterNumber(event.target.value)} placeholder="DEMO/CE/2026/002" /></label><label>Department<input value={rosterDepartment} onChange={(event) => setRosterDepartment(event.target.value)} placeholder="Computer Engineering" /></label><button className="button dark" disabled={!rosterEmail.trim() || !rosterNumber.trim() || !rosterDepartment.trim()} onClick={() => { if (act({ type: "ADD_STUDENT", email: rosterEmail, matricNumber: rosterNumber, department: rosterDepartment }, "Student added to this year's demo list.")) { setRosterEmail(""); setRosterNumber(""); setRosterDepartment(""); } }}>Add student</button></div></Panel><Panel title="This year's student list" eyebrow={`${state.studentRoster.length} ${state.studentRoster.length === 1 ? "STUDENT" : "STUDENTS"}`}><div className="record-list">{state.studentRoster.map((item) => <div className="record" key={item.email}><div><strong>{item.email}</strong><small>{item.matricNumber} · {item.department}</small></div></div>)}</div></Panel></div>;
  const completionControl = state.completion.status === "complete" ? <Badge value="complete" /> : !completionCode ? <button className="button dark" disabled={!trainingRecorded || imageWeeksMissing.length > 0 || !state.weeklyReviews.some((item) => item.status === "approved")} onClick={() => { const next = String(Math.floor(100000 + Math.random() * 900000)); setCompletionCode(next); setNotice(`Demo completion code: ${next}. A live app would email this to ${state.student.email}.`); }}>Confirm training is done</button> : <div className="form-block"><p>Demo code: {completionCode}. Enter it to confirm you are done with IT.</p><label>Completion code<input inputMode="numeric" maxLength={6} value={completionEntered} onChange={(event) => setCompletionEntered(event.target.value.replace(/\D/g, ""))} /></label><button className="button dark" disabled={completionEntered !== completionCode} onClick={() => { if (act({ type: "MARK_COMPLETE", report: reportText() }, "Your logbook is ready for printing.")) { setCompletionCode(""); setCompletionEntered(""); } }}>Confirm completion</button></div>;
  const supervisedStudents = hasSupervisee ? [{ name: state.student.name, email: state.student.email, institution: state.student.institution, course: state.student.course, detail: "Named supervision assignment" }] : [];
  const supervisorRecord = { ...state, placement: ownPlacement ?? state.placement, entries: state.entries.filter((item) => canReadDate(item.date)), checkIns: state.checkIns.filter((item) => canReadDate(item.date)), weeklyReviews: state.weeklyReviews.filter((review) => state.entries.some((item) => weekStart(item.date) === review.weekStart && item.assignmentId === review.assignmentId && canReadDate(item.date))) };
  const announcementPanel = <div className="content-grid">{role === "institution" && <Panel title="Post an announcement" eyebrow="INSTITUTION NOTICES"><p className="lead">Use this for resume dates or other instructions for students doing IT. The student sees the notice as coming from {state.student.institution}; staff attribution stays in the institution record.</p><div className="form-block"><label>Staff member posting<input value={announcementAuthor} onChange={(event) => setAnnouncementAuthor(event.target.value)} placeholder="Name of the school staff member" /></label><label>Title<input maxLength={120} value={announcementTitle} onChange={(event) => setAnnouncementTitle(event.target.value)} placeholder="e.g. Training resumes Monday" /></label><label>Message<textarea maxLength={2000} value={announcementBody} onChange={(event) => setAnnouncementBody(event.target.value)} placeholder="Write the details students need" /></label><button className="button dark" disabled={!announcementTitle.trim() || !announcementBody.trim() || !announcementAuthor.trim()} onClick={() => { if (act({ type: "POST_ANNOUNCEMENT", title: announcementTitle, body: announcementBody, postedBy: announcementAuthor }, "Announcement posted to the student demo.")) { setAnnouncementTitle(""); setAnnouncementBody(""); } }}>Post announcement</button></div></Panel>}<Panel title={role === "institution" ? "Posting history" : "From your school"} eyebrow={`${state.announcements.length} NOTICES`}><div className="record-list">{(role === "institution" ? state.announcements : studentAnnouncements(state)).map((item) => <article className="record" key={item.id}><div><strong>{item.title}</strong><p>{item.body}</p><small>{pretty(item.date)} · {role === "institution" && "postedBy" in item ? `Posted by ${item.postedBy}` : state.student.institution}</small></div></article>)}{!state.announcements.length && <Empty title="No announcements yet">School notices will appear here.</Empty>}</div></Panel></div>;
  const personalPhotoPanel = <Panel title="Your personal photograph" eyebrow="SUPERVISOR PROFILE"><div className="profile-preview"><Avatar src={supervisorPhoto} fallback="WS" size="large" /><div><strong>Personal email account photo</strong><p>This photo is separate from the business logo.</p></div></div><label className="upload-control">Upload personal photo<input type="file" accept="image/png,image/jpeg,image/webp" onChange={uploadPersonalPhoto} /></label><label className="consent-row"><input type="checkbox" checked={slidePhotoConsent} onChange={(event) => { setSlidePhotoConsent(event.target.checked); try { localStorage.setItem("siwapp-supervisor-slide-consent-v1", String(event.target.checked)); } catch {} }} /> Allow this photo in the student's future presentation deck</label><p className="hint">The current demo stores this choice in this browser. A live app will record consent before using the photo.</p></Panel>;
  const canManageTeam = signedInAccess === null || signedInAccess === "owner" || signedInAccess === "manager";
  const teamAccounts = accounts.filter((account) => account.role === role && account.access !== "student" && (signedInAccess !== "manager" || account.branch === signedInBranch));
  const teamPanel = role === "supervisor" ? <div className="content-grid"><Panel title="Your supervisor account" eyebrow="WORKPLACE AUTHORITY"><div className="data-list"><div><span>Name</span><strong>{supervisorName}</strong></div><div><span>Personal email</span><strong>{actorEmail || "Sign in required"}</strong></div>{supervisorTargets.map((item) => <div key={`${item.businessId}:${item.siteId}`}><span>Authorised training site</span><strong>{item.businessName} · {item.siteName}</strong></div>)}</div><p className="lead">The verified business owner can personally supervise or invite a named supervisor for a training site.</p><Link className="button dark" href="/business">Open business account</Link></Panel><Panel title="How your account is verified" eyebrow="NAMED SUPERVISOR"><p>Email verification confirms access to your mailbox. Your supervisor authority comes from the verified business and your current permission for its training site.</p><p>A student code connects a consenting student to you. It does not grant supervisor authority.</p><Link className="button outline" href="/sign-in">Sign in with your own email</Link></Panel></div> : <div className="content-grid">
    <Panel title="Add school staff" eyebrow="OWNER CONTROL"><p className="lead">The institution's main account adds staff emails. Staff sign in directly with their own address.</p>{canManageTeam ? <div className="form-block"><label>Full name<input value={inviteName} onChange={(event) => setInviteName(event.target.value)} placeholder="Staff member's name" /></label><label>Personal email<input type="email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} placeholder="person@example.test" /></label><button className="button dark" onClick={addTeamMember}>Add email access</button></div> : <p className="hint">Only authorised institution staff can change account access.</p>}</Panel>
    <Panel title="People with access" eyebrow="BROWSER-LOCAL DEMO"><div className="record-list">{teamAccounts.map((account) => <div className="record" key={account.email}><div><strong>{account.name}</strong><small>{account.email} · {account.access}{account.branch ? ` · ${account.branch}` : ""} · {account.active ? "Active" : "Revoked"}</small></div>{account.active && account.access !== "owner" && canManageTeam && <button className="button outline" onClick={() => { setAccounts((current) => revokeAccount(current, account.email)); setNotice(`${account.email} can no longer sign in to this demo.`); }}>Revoke</button>}</div>)}</div><p className="hint">In the live service, the main account will oversee invitations and revocations. Branch managers will only change their own branch.</p></Panel>
  </div>;
  const presentationPanel = <div className="content-grid">
    <Panel title="Download a PowerPoint after IT" eyebrow="FUTURE PRESENTATION FILE">
      <p className="lead">Once you confirm that your IT is complete, a future version of SIWIT app can generate a PowerPoint (.pptx) from your confirmed report and logbook. Download the file, then edit it on your device in PowerPoint or another compatible app.</p>
      <div className="data-list"><div><span>Completion</span><Badge value={state.completion.status} /></div><div><span>Submitted logbook days</span><strong>{state.entries.filter((entry) => entry.status !== "draft").length}</strong></div><div><span>Your uploaded images</span><strong>{evidence.length}</strong></div></div>
      <p className="hint">This prototype does not generate or download a .pptx yet. Slide editing will happen in the app you choose after download.</p>
    </Panel>
    <Panel title="What the deck would include" eyebrow="SOURCE MATERIAL">
      <div className="record-list"><div className="record"><div><strong>Your work</strong><p>Short summaries grounded in your final report and dated daily entries.</p></div></div><div className="record"><div><strong>Images that fit the topic</strong><p>Only your real uploaded images, selected for relevant slides. A supervisor's personal photo requires their consent.</p></div></div><div className="record"><div><strong>Your final edit</strong><p>Adjust wording, images and layout in PowerPoint or another compatible editor after saving the file.</p></div></div></div>
    </Panel>
  </div>;

  return <div className={`app-shell ${collapsed ? "is-collapsed" : ""} ${role === "student" ? "student-shell" : ""} ${section === "menu" ? "is-menu" : ""}`}>
    {signingWeek !== null && <SignaturePad label={`Weekly remark · ${pretty(signingWeek.split("|")[0])}`} onSave={(image) => { updateWeeklyDraft(signingWeek, "signature", image); setSigningWeek(null); }} onClose={() => setSigningWeek(null)} />}
    <aside className="sidebar no-print">
      <div className="sidebar-header">
        <button className="identity" onClick={() => go("profile")} title="Open profile" aria-label="Open profile"><Avatar src={photos[role]} fallback={roleAvatar[role]} />{role !== "student" && <span className="identity-copy"><strong>{role === "supervisor" ? supervisorTargets[0]?.businessName ?? roleName[role] : roleName[role]}</strong><small>{role === "institution" && signedInAccess === "staff" ? "Staff" : roleSub[role]}</small></span>}</button>
        <button className="collapse" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title={collapsed ? "Expand sidebar" : "Collapse sidebar"}><SidebarArrow /></button>
      </div>
      <nav className="side-nav" aria-label={`${role} navigation`}>{sideItems.map((item) => <button key={item.id} className={section === item.id ? "selected" : ""} onClick={() => go(item.id)} title={item.label}><Icon name={item.icon} /><span>{item.label}</span></button>)}</nav>
       <div className="side-bottom"><button onClick={() => go("profile")} className={section === "profile" ? "selected" : ""} title="Profile"><Icon name="settings" /><span>Profile</span></button>{role !== "student" && <button onClick={() => go("guide")} className={section === "guide" ? "selected" : ""} title="Guide"><Icon name="clipboard" /><span>Demo guide</span></button>}<div className="role-links" aria-label="Switch demo dashboard"><small>VIEW DEMO AS</small><Link href="/student" aria-current={role === "student" ? "page" : undefined}>Student</Link><Link href="/workplace" aria-current={role === "supervisor" ? "page" : undefined}>Workplace</Link><Link href="/institution" aria-current={role === "institution" ? "page" : undefined}>Institution</Link></div></div>
    </aside>
    <main className="workspace"><div className="workspace-inner">
       <div className="page-title"><div className="page-heading"><span className="page-context">{role === "student" ? "STUDENT SPACE" : role === "supervisor" ? "WORKPLACE SPACE" : "INSTITUTION SPACE"}</span><div className="title-main">{role === "student" ? <button className="mobile-profile-trigger" onClick={() => go("profile")} aria-label="Open profile"><Avatar src={photos.student} fallback={roleAvatar.student} /></button> : <button className="mobile-trigger" onClick={() => go(section === "menu" ? "dashboard" : "menu")} aria-label={section === "menu" ? "Close menu" : "Open menu"} aria-expanded={section === "menu"}>{section === "menu" ? <span aria-hidden="true">×</span> : <MenuIcon />}</button>}<h1>{heading}</h1></div><p>{pageIntro}</p></div><div className="page-controls"><time dateTime={today}>{pretty(today)}</time>{role === "student" && <button className="bell-button" onClick={openSchoolNotices} aria-label="School notices"><Icon name="bell" size={23} />{hasUnreadNotifications && <i />}</button>}</div></div>
      {notice && <div className="notice" role="status">{notice}<button onClick={() => setNotice("")} aria-label="Dismiss message">×</button></div>}

      {section === "menu" && role !== "student" && <div className="mobile-menu-page"><p>More pages in your {role === "supervisor" ? "workplace" : "institution"} dashboard.</p><nav aria-label="More dashboard pages">{moreItems.map((item) => <button key={item.id} onClick={() => go(item.id)}><Icon name={item.icon} size={23} /><span>{item.label}</span></button>)}<button onClick={() => go("profile")}><Icon name="settings" size={23} /><span>Profile</span></button><button onClick={() => go("guide")}><Icon name="clipboard" size={23} /><span>Demo guide</span></button></nav></div>}

      {section === "dashboard" && role === "student" && <div className="student-home">
        <section className="student-home-lead">
          <span className="eyebrow">YOUR TRAINING</span>
          <h2>{placement?.snapshot?.businessName ?? selected?.name ?? "Connect with your supervisor"}</h2>
          <p>{centerNote}</p>
          <div className="student-home-status"><Badge value={state.placement.status} /><span>{state.placement.location?.label ?? state.student.course}</span></div>
          <button className="button dark" onClick={() => go(state.placement.status === "none" ? "workplaces" : "center")}>{state.placement.status === "none" ? "Find a workplace" : "View training center"}</button>
        </section>
        <section className="student-home-progress">
          <div className="home-section-head"><div><span className="eyebrow">SUPERVISOR CONNECTION</span><h2>{pendingInvitation ? "Code awaiting acceptance" : placement?.supervisorName ? "Your named supervisor" : "Share your consent code"}</h2></div></div><p>{pendingInvitation ? "Share your one-time code with the supervisor you agreed to train with." : placement?.supervisorName ? `${placement.supervisorName} · ${placement.location?.label}` : "Choose your authorised supervisor, agree to the training details and share one code."}</p><button className="button outline" onClick={() => go("center")}>{placement?.supervisorName ? "View connection" : "Connect with supervisor"}</button>
        </section>
        <section className="student-home-record"><div className="home-section-head"><div><span className="eyebrow">DAILY RECORD</span><h2>Logbook & attendance</h2></div><strong>{state.entries.length}</strong></div><p>{approved.length} approved entries · {pendingChecks.length} attendance claims waiting</p><button className="button outline" onClick={() => go("logbook")}>Open daily logbook</button></section>
        <section className="student-home-report"><span className="eyebrow">AFTER YOUR IT</span><h2>Final report</h2><p>{state.completion.status === "complete" ? "Your logbook is ready for printing." : "Confirm completion when your training and weekly reviews are finished."}</p><button className="button outline" onClick={() => go("reports")}>Open report & presentation</button></section>
      </div>}
      {section === "dashboard" && role === "supervisor" && <div className="workplace-home">
        <section className="workplace-home-header"><div><span className="eyebrow">WORKPLACE DESK</span><h2>{supervisorTargets[0]?.businessName ?? "Student supervision"}</h2><p>{supervisorName} · Add supervisees and review their daily work and attendance.</p></div><Badge value={supervisorTargets.length ? "authorised supervisor" : "access required"} /></section>
        <section className="workplace-home-queue"><div className="home-section-head"><div><span className="eyebrow">STUDENT CONNECTION</span><h2>Add supervisee</h2></div></div>{addSuperviseeForm}<div className="workplace-queue-rows"><button onClick={() => go("reviews")}><span>Attendance claims</span><b>{pendingChecks.length}</b></button><button onClick={() => go("reviews")}><span>Daily entries</span><b>{submitted.length}</b></button></div></section>
        <section className="workplace-home-students"><span className="eyebrow">STUDENTS</span><strong>{supervisedStudents.length}</strong><p>View each connected student’s course, school and training record.</p><button className="button outline" onClick={() => go("students")}>View students</button></section>
        <section className="workplace-home-access"><span className="eyebrow">YOUR ACCOUNT</span><h2>Supervisor access</h2><p>Check your named account and the training sites where you can supervise.</p><button className="button outline" onClick={() => go("team")}>View access</button></section>
      </div>}
      {section === "dashboard" && role === "institution" && <div className="institution-home">
        <section className="institution-home-roster"><span className="eyebrow">THIS IT YEAR</span><div className="institution-home-total"><strong>{state.studentRoster.length}</strong><span>students on the list</span></div><p>Add student email, registration number and department before they sign in.</p><button className="button dark" onClick={() => go("roster")}>Add student information</button></section>
        <section className="institution-home-actions"><span className="eyebrow">SCHOOL OFFICE</span><h2>Manage your students</h2><div className="institution-action-grid"><button onClick={() => go("students")}><Icon name="users" /><span>Student records</span></button><button onClick={() => go("announcements")}><Icon name="bell" /><span>Announcements</span></button><button onClick={() => go("team")}><Icon name="user" /><span>Staff access</span></button></div></section>
        <section className="institution-home-records"><div><span className="eyebrow">STUDENT PROGRESS</span><h2>Training progress</h2><p>Completed students have a report ready to download from their record.</p></div><div className="institution-home-record-meta"><div><strong>{state.completion.status === "complete" ? 1 : 0}</strong><span>completed students</span></div><div>{state.completion.status === "complete" ? <button className="button outline" onClick={downloadInstitutionReport}>Download report</button> : <button className="button outline" disabled>In progress</button>}<span>{state.student.name}</span></div></div><button className="button outline" onClick={() => go("students")}>View student records</button></section>
      </div>}
      {section === "team" && role !== "student" && teamPanel}

      {section === "workplaces" && <><div className="intro-line"><p>Agree an IT place with the workplace. Then connect to its authorised supervisor.</p><span>{filtered.length} fictional listings</span></div><Panel title="Find a training center" eyebrow={state.student.course.toUpperCase()}><div className="filters"><label className="search-control"><Icon name="search" /><input aria-label="Search workplaces by name, city or sector" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, city or sector" /></label><select value={stateFilter} onChange={(event) => setStateFilter(event.target.value)} aria-label="Filter by state">{states.map((item) => <option key={item}>{item}</option>)}</select></div><div className="workplace-grid">{filtered.map((item) => { const related = item.relatedCourses.some((course) => course.toLowerCase() === state.student.course.toLowerCase()); const connections = targets.filter((target) => target.workplaceId === item.id); return <article className="workplace-card" key={item.id}><div className="workplace-head"><Avatar fallback={item.name.slice(0, 2).toUpperCase()} /><div><h3>{connections[0]?.businessName ?? item.name}</h3><p>{item.city}, {item.state}</p></div></div><p>{item.description}</p><div className="center-meta"><span>{item.sector}</span><span>{related ? `Relevant to ${state.student.course}` : "Not related to your course"}</span></div><div className="workplace-footer"><small>{connections.length ? "Verified fictional site · Supervisor available" : "Demo listing · Account verification required"}</small><button className="button dark" disabled={!connections.length || !related || state.completion.status === "complete"} onClick={() => { setTargetKey(connections.length === 1 ? `${connections[0].businessId}:${connections[0].siteId}:${connections[0].supervisorEmail}` : ""); setConsent(false); setGeneratedCode(""); go("center"); }}>Connect with supervisor</button></div></article>; })}</div>{!filtered.length && <Empty title="No matching centers">Try another search or state.</Empty>}</Panel></>}
      {section === "center" && <div className="content-grid"><Panel title={role === "supervisor" ? "Add supervisee" : "Connect with your supervisor"} eyebrow={role === "supervisor" ? "STUDENT CONNECTION" : "YOUR CONSENT"}><p className="lead">{centerNote}</p>{role === "student" ? studentConnectionForm : addSuperviseeForm}</Panel><Panel title={role === "supervisor" ? "Your authorised training sites" : "Training record"} eyebrow="CONNECTION DETAILS">{role === "supervisor" ? <div className="data-list">{supervisorTargets.map((item) => <div key={`${item.businessId}:${item.siteId}`}><span>{item.businessName} · {item.siteName}</span><strong>{item.address}</strong></div>)}{!supervisorTargets.length && <p>Your business owner must authorise this named account before you can accept a student.</p>}</div> : <>{connectionDetails}{state.notifications.filter((item) => item.id.startsWith("supervision-")).map((item) => <p className="success-callout" key={item.id}>{item.message}</p>)}{state.scheduledPlacement && <p className="hint">Your next placement at {state.scheduledPlacement.snapshot.businessName}, {state.scheduledPlacement.location?.label}, starts on {pretty(state.scheduledPlacement.periodStart)}.</p>}{!!state.retiredPlacementRequests?.length && <p className="hint">An unfinished connection from the earlier flow was retained in history. Generate a new consent code to connect.</p>}</>}</Panel></div>}

      {section === "logbook" && role === "student" && contract && <div className="whatsapp-review-slot"><StudentReviewWaiting state={state} contract={contract} onState={(next, message) => { setState(next); setNotice(message); }} /></div>}
      {section === "logbook" && role === "student" && <><Panel title="Daily attendance" eyebrow="PART OF YOUR LOGBOOK" className="integrated-attendance"><p className="lead">Submitting an entry records attendance for that work date. Your supervisor confirms it during review.</p><div className="attendance-inline"><strong>{state.checkIns.length} days recorded</strong><span>{pendingChecks.length} awaiting supervisor confirmation</span><span>{state.checkIns.filter((item) => item.status === "confirmed").length} confirmed</span></div></Panel><div className="content-grid"><div className="stack"><Panel title={role === "student" ? "Write a daily entry" : "Student logbook"} eyebrow="DAILY RECORD"><p className="lead">{role === "student" ? "Describe the work you actually completed. Save a draft, then submit it with attendance for that date." : "Read the student's daily work and supervisor feedback."}</p>{role === "student" && <div className="form-block"><label>Work date<input type="date" max={today} value={entryDate} onChange={(event) => { const date = event.target.value; setEntryDate(date); const entry = state.entries.find((item) => item.date === date); setSummary(entry?.summary ?? ""); setSkills(entry?.skills ?? ""); }} /></label><div className="entry-meta-fields"><label>Skills or tools (optional)<input value={skills} onChange={(event) => setSkills(event.target.value)} placeholder="e.g. WordPress" /></label></div><label>Work done<textarea value={summary} onChange={(event) => setSummary(event.target.value)} maxLength={DAILY_ENTRY_MAX_CHARS} placeholder="What did you do and learn? Keep it short: it must fit the day's box in your printed logbook." /><small className={`entry-counter${summary.trim().length > DAILY_ENTRY_MAX_CHARS ? " over" : summary.length >= DAILY_ENTRY_MAX_CHARS - 30 ? " near" : ""}`} aria-live="polite">{summary.length}/{DAILY_ENTRY_MAX_CHARS} characters{summary.trim().length > DAILY_ENTRY_MAX_CHARS ? ` · shorten by ${summary.trim().length - DAILY_ENTRY_MAX_CHARS} to save` : " · fits your printed logbook"}</small></label>{summary.trim() && <p className="day-overview-preview"><strong>Day overview preview</strong><span>{summary}</span></p>}<div className="button-row"><button className="button outline" disabled={!canRecordDate(entryDate) || !summary.trim() || !!currentEntry && !["draft", "needs_changes"].includes(currentEntry.status)} onClick={() => act({ type: "SAVE_ENTRY", date: entryDate, summary, skills }, "Draft saved in this browser.")}>Save draft</button><button className="button dark" disabled={currentEntry?.status !== "draft"} onClick={() => act({ type: "SUBMIT_ENTRY", date: entryDate }, "Entry and attendance submitted for supervisor review.")}>Submit entry & attendance</button></div>{currentEntry && <Badge value={currentEntry.status} />}</div>}{!trainingRecorded && role === "student" && <p className="hint">Connect with your authorised supervisor and wait for your agreed training start date before recording work.</p>}</Panel>{role === "student" && <Panel title="Work photos" eyebrow="LOCAL PREVIEW"><p className="lead">Images are optional for each daily entry. Add at least one real work image for every week before confirming completion. A photo used in one week cannot be reused in another. This demo keeps images in this browser.</p><p className="weekly-image-status">{imageWeeksMissing.length ? `${imageWeeksMissing.length} worked ${imageWeeksMissing.length === 1 ? "week needs" : "weeks need"} an image: ${imageWeeksMissing.map(pretty).join(", ")}` : "Every worked week has an image, or no weekly entries have been submitted yet."}</p><label className="inline-label evidence-date">Work date for this image<input type="date" max={today} value={evidenceDate} onChange={(event) => setEvidenceDate(event.target.value)} /></label><label className="upload-control">Add work photo<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => upload(event, "evidence")} disabled={!canRecordDate(evidenceDate)} /></label><div className="evidence-grid">{evidence.map((item, index) => <div key={`${item.name}-${index}`}><img src={item.dataUrl} alt={item.name} /><span>{item.name}</span><button onClick={() => setEvidence(evidence.filter((_, i) => i !== index))}>Remove</button></div>)}</div></Panel>}</div><Panel title="Entries & attendance" eyebrow={`${state.entries.length} DATED RECORDS`}><div className="record-list">{state.entries.map((entry) => <div className="record" key={entry.date}><div><strong>{pretty(entry.date)}</strong><blockquote className="student-quote">{entry.summary}</blockquote><small>{entry.skills}</small><small>Attendance: {state.checkIns.find((item) => item.date === entry.date)?.status ?? "Not submitted"}</small>{role === "student" && state.checkIns.find((item) => item.date === entry.date)?.status === "disputed" && <div className="record-actions"><button className="button outline" onClick={() => act({ type: "RETRY_CHECKIN", date: entry.date }, "Attendance claim resubmitted. Ask the supervisor to review the work date.")}>Resubmit attendance</button></div>}{entry.feedback && <small>Supervisor feedback: {entry.feedback}</small>}{role === "student" && ["draft", "needs_changes"].includes(entry.status) && <button className="text-link" onClick={() => openEntry(entry)}>EDIT ENTRY</button>}</div><Badge value={entry.status} /></div>)}{!state.entries.length && <Empty title="No entries yet">Daily work appears here after your supervision connection is accepted and training begins.</Empty>}</div></Panel></div></>}

      {section === "reviews" && role === "supervisor" && contract && <div className="whatsapp-review-slot"><SupervisorWhatsAppPanel state={state} contract={contract} actorEmail={actorEmail} supervisorName={supervisorName} onState={(next, message) => { setState(next); setNotice(message); }} /></div>}
      {section === "reviews" && role === "supervisor" && <div className="content-grid"><Panel title="Submitted entries" eyebrow="SUPERVISOR REVIEW" action={<Badge value={`${submitted.length} pending`} />}><div className="record-list">{submitted.map((entry) => <div className="record" key={entry.date}><div><strong>{pretty(entry.date)}</strong><blockquote className="student-quote">{entry.summary}</blockquote><small>{entry.skills}</small><label className="inline-label">Feedback<input value={feedback} onChange={(event) => setFeedback(event.target.value)} placeholder="Optional review note" /></label><div className="record-actions"><button className="button dark" onClick={() => act({ type: "REVIEW_ENTRY", date: entry.date, status: "approved", feedback }, "Entry approved.")}>Approve</button><button className="button outline" onClick={() => act({ type: "REVIEW_ENTRY", date: entry.date, status: "needs_changes", feedback }, "Entry returned to student.")}>Return for changes</button></div></div></div>)}{!submitted.length && <Empty title="Review queue is clear">Submitted entries will appear here.</Empty>}</div></Panel><Panel title="Weekly remark & sign-off" eyebrow="APPROVED WORK"><p className="lead">Review the student's recorded work, then add your own remark and signature. The date is recorded when you sign off.</p>{reviewSegments.map(({ key, start, assignmentId }) => {
        const review = state.weeklyReviews.find((item) => item.weekStart === start && item.assignmentId === assignmentId);
        const signed = !!review?.signature && !!review.reviewedAt && !!review.supervisorName;
        const draft = weeklyDrafts[key] ?? { name: review?.supervisorName ?? supervisorName, comment: review?.feedback ?? "", signature: "" };
        const weekEntries = state.entries.filter((item) => weekStart(item.date) === start && item.assignmentId === assignmentId);
        const ready = weekEntries.length > 0 && weekEntries.every((item) => item.status === "approved" && canReadDate(item.date));
        return <div className="record weekly-review-record" key={key}><div><strong>Week of {pretty(start)}</strong><small>{approved.filter((item) => weekStart(item.date) === start && item.assignmentId === assignmentId).length} approved entries</small></div>{signed && review ? <div className="weekly-signed-remark"><Badge value={review.status} /><p>{review.feedback}</p>{review.supervisorName && <strong>{review.supervisorName}</strong>}{review.signature && <img src={review.signature} alt={`Signature of ${review.supervisorName ?? "supervisor"}`} />}{review.reviewedAt && <small>Signed on {pretty(review.reviewedAt)}</small>}</div> : <div className="record-actions weekly-remark-form">{review && <p className="hint">This earlier review has no complete signature record. Add your signature now; its existing remark is preserved.</p>}<label className="inline-label">Supervisor name<input value={draft.name} readOnly onChange={(event) => updateWeeklyDraft(key, "name", event.target.value)} maxLength={100} /></label><label className="inline-label">Weekly remark<textarea aria-label="Weekly remark" value={draft.comment} readOnly={!!review?.feedback?.trim()} onChange={(event) => updateWeeklyDraft(key, "comment", event.target.value)} maxLength={600} placeholder="Describe the student's progress this week" /></label><div className="signature-field"><strong>Your signature</strong>{draft.signature && <img className="weekly-signature-preview" src={draft.signature} alt="Weekly supervisor signature preview" />}<button type="button" className="button outline" onClick={() => setSigningWeek(key)}>{draft.signature ? "Sign again" : "Add weekly signature"}</button><small>Sign-off date: {pretty(today)}</small></div><button className="button dark" disabled={!ready || !draft.name.trim() || !draft.comment.trim() || !draft.signature} onClick={() => { if (act({ type: "REVIEW_WEEK", weekStart: start, assignmentId, status: review?.status ?? "approved", feedback: draft.comment, supervisorName: draft.name, signature: draft.signature, completeLegacySignature: !!review }, "Weekly remark signed and recorded.")) setWeeklyDrafts((current) => { const next = { ...current }; delete next[key]; return next; }); }}>{review ? "Complete weekly signature" : "Sign off week"}</button>{!ready && <p className="hint">Review every entry in this week before signing off.</p>}</div>}</div>;
      })}{!approved.length && <Empty title="No week ready">Approve a daily entry first.</Empty>}</Panel></div>}

      {section === "announcements" && role === "student" && state.completion.status === "complete" && <div className="success-callout" role="status">Your logbook is ready for printing. <button className="text-link" onClick={() => go("reports")}>OPEN LOGBOOK</button></div>}
      {section === "announcements" && announcementPanel}
      {section === "roster" && rosterPanel}
      {section === "students" && role === "supervisor" && <Panel title="Students at this center" eyebrow="SUPERVISOR WORKSPACE" className="integrated-attendance"><p className="lead">Students appear after you accept their supervision code. This prototype has one interactive student record.</p><div className="assignment-list">{supervisedStudents.map((item) => <button key={item.name} className={studentPreview === item.name ? "active" : ""} onClick={() => setStudentPreview(item.name)}><Avatar src={item.name === state.student.name ? photos.student : ""} fallback={item.name.split(" ").map((part) => part[0]).join("")} /><span><strong>{item.name}</strong><small>{item.course} · {item.detail}</small></span></button>)}</div></Panel>}
      {section === "students" && role === "institution" && !institutionViewing && <Panel title="Student records" eyebrow="THIS IT YEAR"><div className="record-list">{state.studentRoster.map((student) => { const sample = student.email === state.student.email; const completed = sample && state.completion.status === "complete"; return <article className="record institution-student-record" key={student.email}><div><strong>{sample ? state.student.name : student.email}</strong><p>{student.department} · {student.matricNumber}</p><small>{student.email}</small><small>{sample ? selected?.name ?? "Workplace pending" : "Training record pending"}</small></div>{completed ? <div className="record-actions"><button className="button dark" onClick={() => setInstitutionViewing(true)}>View logbook</button><button className="button outline" onClick={downloadInstitutionReport}>Download PDF</button></div> : <button className="button outline" disabled>In progress</button>}</article>; })}{!state.studentRoster.length && <Empty title="No students yet">Add students to this year's list to follow their progress.</Empty>}</div></Panel>}
      {/* School reads the completed logbook on-site (read-only); it may only open once the student has finished IT. */}
      {section === "students" && role === "institution" && institutionViewing && state.completion.status === "complete" && !institutionExportReady && <><div className="logbook-view-bar no-print"><button className="button outline" onClick={() => setInstitutionViewing(false)}>← Back to students</button><button className="button dark" onClick={() => window.print()}>Save as PDF</button></div><LogbookDocument key={state.placement.id ?? "legacy"} state={state} workplace={selected} evidence={evidence} studentPhoto={photos.student} institutionLogo={photos.institution} role="institution" readonly /></>}
      {section === "students" && role === "supervisor" && hasSupervisee && studentPreview === state.student.name && <div className="content-grid"><Panel title={state.student.name} eyebrow="STUDENT RECORD" action={<Badge value={ownPlacement?.status ?? "ended"} />}><div className="detail-record"><Avatar src={photos.student} fallback="AO" size="large" /><div><h3>{state.student.name}</h3><p>{state.student.course}</p><small>{state.student.matricNumber}</small></div></div><div className="data-list"><div><span>Institution</span><strong>{state.student.institution}</strong></div><div><span>Workplace</span><strong>{ownPlacement?.snapshot?.businessName ?? "Not supplied"}</strong></div><div><span>Location</span><strong>{ownPlacement?.location?.label ?? "Pending"}</strong></div><div><span>Entries</span><strong>{supervisorRecord.entries.length}</strong></div></div></Panel><Panel title="Activity overview" eyebrow="TRAINING PROGRESS"><div className="queue-rows"><button onClick={() => go("reviews")}>Attendance <b>{supervisorRecord.checkIns.length}</b></button><button onClick={() => go("reviews")}>Review student work <b>{supervisorRecord.entries.length}</b></button><button onClick={() => go("reports")}>Student assessment <Badge value={state.completion.status} /></button></div></Panel></div>}


      {section === "students" && role === "supervisor" && !hasSupervisee && <Empty title="No supervisees yet">Use Add supervisee to check and accept a student's one-time code.</Empty>}
      {section === "reports" && role === "student" && state.completion.status !== "complete" && <div className="content-grid"><Panel title="Your logbook is being prepared" eyebrow="FINAL REPORT"><p className="lead">Your printable logbook appears after you finish IT and confirm completion with the code.</p><p>Keep submitting daily work, attendance and one real image for each worked week.</p></Panel><Panel title="Completion" eyebrow="FINAL STEP"><div className="big-number">{state.weeklyReviews.filter((item) => item.status === "approved").length}</div><p>approved weeks</p>{imageWeeksMissing.length > 0 && <p className="hint">Add one real image for each worked week before confirming completion. Missing: {imageWeeksMissing.map(pretty).join(", ")}.</p>}{completionControl}</Panel></div>}
      {section === "reports" && role === "student" && state.completion.status === "complete" && <div className="content-grid no-print"><Panel title="Printable student logbook" eyebrow="COMPLETED TRAINING"><p className="lead">Your completed record follows the school's logbook format. Only the document pages are included when you save it as PDF.</p><button className="button outline" onClick={() => window.print()}>Save PDF or print</button></Panel><Panel title="Completion" eyebrow="FINAL STEP"><div className="big-number">{state.weeklyReviews.filter((item) => item.status === "approved").length}</div><p>approved weeks</p><p className="success-callout">Your logbook is ready for printing. Choose “Save as PDF” in the print window to download it, or select a printer.</p></Panel></div>}
      {section === "reports" && role === "student" && <div className="report-presentation no-print">{presentationPanel}</div>}
      {/* Supervisor contributes attendance/assessment input only — never the compiled logbook, a print button or a PDF. */}
      {section === "reports" && role === "supervisor" && !!ownPlacement?.periodStart && canReadDate(ownPlacement.periodStart) && <LogbookDocument key={state.placement.id ?? "legacy"} state={supervisorRecord} workplace={state.workplaces.find((item) => item.id === ownPlacement?.workplaceId)} evidence={evidence.filter((item) => !!item.date && canReadDate(item.date))} studentPhoto={photos.student} institutionLogo={photos.institution} role="supervisor" />}
      {/* Student views and prints their own compiled logbook, only after completion. */}
      {section === "reports" && role === "student" && state.completion.status === "complete" && <LogbookDocument key={state.placement.id ?? "legacy"} state={state} workplace={selected} evidence={evidence} studentPhoto={photos.student} institutionLogo={photos.institution} role="student" />}

      {section === "billing" && <div className="content-grid"><Panel title="Institution access" eyebrow="OPAY BILLING" action={<Badge value={paid ? "active" : "inactive"} />}><p className="lead">The prototype simulates a verified OPay bank transfer and 365 days of institution access. No money moves in this screen.</p><div className="billing-preview"><span>OPAY PAYMENT PREVIEW</span><strong>Annual institution plan</strong><small>No live account number or payment request is generated in this browser demo.</small></div><button className="button dark" disabled={paid} onClick={() => act({ type: "SIMULATE_PAYMENT" }, "Demo institution access activated. No real payment occurred.")}>Simulate verified payment</button></Panel><Panel title="Access status" eyebrow="ACCOUNT"><div className="data-list"><div><span>Provider</span><strong>OPay simulation</strong></div><div><span>Status</span><Badge value={paid ? "active" : "inactive"} /></div><div><span>Started</span><strong>{pretty(state.entitlement.startedAt)}</strong></div><div><span>Expires</span><strong>{pretty(state.entitlement.expiresAt)}</strong></div></div><p className="hint">Student and workplace supervisor work continues if institution access lapses.</p></Panel></div>}

      {section === "profile" && <div className="content-grid"><Panel title={roleName[role]} eyebrow="PROFILE PHOTO / LOGO"><div className="profile-preview"><Avatar src={photos[role]} fallback={roleAvatar[role]} size="large" /><div><strong>{role === "student" ? "Passport photograph" : role === "supervisor" ? "Business logo" : "Institution logo"}</strong><p>Upload a JPG, PNG or WebP image under 750 KB. It is stored only in this browser.</p></div></div><label className="upload-control">Upload {role === "student" ? "passport photograph" : "logo"}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => upload(event, role)} /></label>{photos[role] && <button className="text-link" onClick={() => { setPhotos((current) => ({ ...current, [role]: "" })); try { localStorage.removeItem(profileKey[role]); } catch {} }}>REMOVE IMAGE</button>}</Panel><Panel title="Account details" eyebrow="DEMO IDENTITY"><div className="data-list"><div><span>Role</span><strong>{role}</strong></div><div><span>Name</span><strong>{roleName[role]}</strong></div>{role === "student" && <><div><span>Course</span><strong>{state.student.course}</strong></div><div><span>Matric number</span><strong>{state.student.matricNumber}</strong></div></>}</div><p className="hint">This is a presentation identity. Authentication and server uploads are not connected.</p></Panel></div>}

      {section === "profile" && role === "student" && <div className="profile-actions"><Panel title="Training center" eyebrow="SUPERVISOR CONNECTION"><p className="lead">{selected ? `Your current record at ${placement?.snapshot?.businessName ?? selected.name} is preserved while you arrange any new attachment.` : "Agree a course-related placement with your workplace."}</p>{hasChosenCenter && <p className="hint">The Caritas logbook requires written Careers Department permission to change an attachment. Confirm it when generating a transfer code.</p>}<button className="button dark" onClick={() => go("workplaces")}>{hasChosenCenter ? "Arrange a new connection" : "Find workplace"}</button>{!!state.centerHistory?.length && <div className="record-list">{state.centerHistory.map((item, index) => <div className="record" key={`${item.workplaceId}-${item.endedAt}-${index}`}><div><strong>{item.snapshot?.businessName ?? state.workplaces.find((workplace) => workplace.id === item.workplaceId)?.name ?? "Previous center"}</strong><small>Ended {pretty(item.endedAt)} · {item.location?.label ?? "Location not supplied"}</small></div></div>)}</div>}</Panel></div>}
      {section === "profile" && role === "supervisor" && personalPhotoPanel}
      {section === "profile" && <DemoSwitcher role={role} onGuide={() => go("guide")} />}
      {section === "guide" && <div className="content-grid"><Panel title="Walk through the prototype" eyebrow="PRESENTATION GUIDE"><div className="guide-list">{["Institution staff add the student's school roster record.", "The verified business director supervises personally or invites a named supervisor for an approved training site.", "The student agrees a placement with that workplace and generates a one-time code for the named supervisor, dates and schedule.", "The supervisor checks the code and accepts the student into their supervisee list.", "Student records daily work and attendance during the agreed training period; the named supervisor reviews and signs their own weeks.", "Student confirms completion and prints the completed logbook. The institution downloads completed student reports."].map((step, index) => <div key={step}><span>{index + 1}</span><p>{step}</p></div>)}</div></Panel><Panel title="Demo controls" eyebrow="BROWSER-LOCAL DATA"><p className="lead">Open Profile to switch among the three demo dashboards. Your actions persist across role changes in this browser.</p><button className="button outline" onClick={() => { setState(initialDemoState()); setEvidence([]); setNotice("Demo records reset. Uploaded profile images remain available."); go("dashboard"); }}>Reset presentation records</button><p className="hint">All people, workplaces, training center decisions and payment events shown here are fictional.</p></Panel></div>}
      {institutionExportReady && role === "institution" && state.completion.status === "complete" && <div className="completed-report-export"><LogbookDocument key={state.placement.id ?? "legacy"} state={state} workplace={selected} evidence={evidence} studentPhoto={photos.student} institutionLogo={photos.institution} role="institution" readonly /></div>}
      <footer className="workspace-footer">SIWIT app · Fictional presentation data saved in this browser</footer>
    </div></main>
    <nav className="mobile-bottom-nav no-print" aria-label={`${role} primary navigation`}>
      <div className="mobile-nav-main">{mobileItems.slice(0, 3).map((item) => <button key={item.id} type="button" aria-label={item.label} aria-current={section === item.id ? "page" : undefined} onClick={() => go(item.id)}><Icon name={item.icon} size={22} /><span>{item.mobileLabel}</span></button>)}</div>
      {mobileItems[3] && <button className="mobile-nav-extra" type="button" aria-label={mobileItems[3].label} title={mobileItems[3].label} aria-current={section === mobileItems[3].id ? "page" : undefined} onClick={() => go(mobileItems[3].id)}><Icon name={mobileItems[3].icon} size={24} /><span>{mobileItems[3].mobileLabel}</span></button>}
    </nav>
  </div>;
}
