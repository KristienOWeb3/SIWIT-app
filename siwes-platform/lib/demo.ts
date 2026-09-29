/** Fictional, browser-local presentation data. No action here contacts a server. */
export interface DemoWorkplace {
  id: string;
  name: string;
  state: string;
  city: string;
  address: string;
  sector: string;
  relatedCourses: string[];
  description: string;
  label: "Demo listing";
}

export interface DemoStudentRecord {
  email: string;
  matricNumber: string;
  department: string;
}

export interface DemoCheckIn {
  date: string;
  time: string;
  status: "pending" | "confirmed" | "disputed";
  note?: string;
}

export interface DemoEntry {
  date: string;
  summary: string;
  skills: string;
  status: "draft" | "submitted" | "needs_changes" | "approved";
  feedback?: string;
}

function mondayOf(date: string) {
  const day = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(day.getTime())) return "";
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
}

export function missingEvidenceWeeks(entries: Pick<DemoEntry, "date" | "status">[], imageDates: string[]) {
  const imaged = new Set(imageDates.map(mondayOf));
  return [...new Set(entries.filter((entry) => entry.status !== "draft").map((entry) => mondayOf(entry.date)).filter(Boolean))]
    .filter((week) => !imaged.has(week)).sort();
}

export interface DemoWeeklyReview {
  weekStart: string;
  status: "approved" | "needs_changes";
  feedback?: string;
}

export interface DemoIncident {
  id: string;
  date: string;
  studentEmail?: string;
  studentName?: string;
  institution?: string;
  description: string;
  status: "open" | "responded";
  response?: string;
}

export interface DemoNotification {
  id: string;
  date: string;
  message: string;
}

export interface DemoAnnouncement {
  id: string;
  date: string;
  title: string;
  body: string;
  postedBy: string;
}

export interface DemoState {
  version: 4;
  student: { name: string; institution: string; course: string; matricNumber: string; email: string };
  studentRoster: DemoStudentRecord[];
  workplaces: DemoWorkplace[];
  placement: {
    workplaceId: string | null;
    status: "none" | "desired" | "accepted" | "active";
    location: { label: string; address: string } | null;
    selectedAt?: string;
    acceptedAt?: string;
    confirmedAt?: string;
    declinedWorkplaceIds: string[];
  };
  centerHistory?: { workplaceId: string; location: { label: string; address: string } | null; selectedAt?: string; confirmedAt?: string; endedAt: string }[];
  checkIns: DemoCheckIn[];
  entries: DemoEntry[];
  weeklyReviews: DemoWeeklyReview[];
  weeklyFocus: string[];
  incidents: DemoIncident[];
  entitlement: {
    status: "inactive" | "active";
    startedAt?: string;
    expiresAt?: string;
    provider: "OPay simulation";
  };
  notifications: DemoNotification[];
  announcements: DemoAnnouncement[];
  completion: { status: "in_progress" | "complete"; completedAt?: string; report?: string };
  finalApproval: { status: "pending" | "approved"; approvedAt?: string };
}

export type DemoAction =
  | { type: "ADD_STUDENT"; email: string; matricNumber: string; department: string; date?: string }
  | { type: "POST_ANNOUNCEMENT"; title: string; body: string; postedBy: string; date?: string }
  | { type: "SELECT_TRAINING_CENTER"; workplaceId: string; date?: string }
  | { type: "DECLINE_TRAINING_CENTER"; date?: string }
  | { type: "CHANGE_TRAINING_CENTER"; date?: string }
  | { type: "ACCEPT_TRAINING_CENTER"; date?: string }
  | { type: "SELECT_LOCATION"; label: string; address: string; date?: string }
  | { type: "CONFIRM_TRAINING"; date?: string }
  | { type: "CONFIRM_CHECKIN"; date: string; status: "confirmed" | "disputed"; note?: string }
  | { type: "RETRY_CHECKIN"; date: string; time: string }
  | { type: "SAVE_ENTRY"; date: string; summary: string; skills: string }
  | { type: "SUBMIT_ENTRY"; date: string; time?: string }
  | { type: "REVIEW_ENTRY"; date: string; status: "approved" | "needs_changes"; feedback?: string }
  | { type: "REVIEW_WEEK"; weekStart: string; status: "approved" | "needs_changes"; feedback?: string }
  | { type: "FILE_INCIDENT"; date?: string; description: string; studentEmail: string; studentName: string; institution: string }
  | { type: "RESPOND_INCIDENT"; id: string; response: string }
  | { type: "SIMULATE_PAYMENT"; date?: string }
  | { type: "MARK_COMPLETE"; date?: string; report: string }
  | { type: "APPROVE_FINAL"; date?: string }
  | { type: "RESET_DEMO" };

const STORAGE_KEY = "siwes-platform-fictional-demo-v1";

function localDate(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return get("year") + "-" + get("month") + "-" + get("day");
}

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function event(state: DemoState, date: string, message: string): DemoNotification[] {
  return [{ id: `${date}-${state.notifications.length + 1}`, date, message }, ...state.notifications];
}

export function initialDemoState(): DemoState {
  return {
    version: 4,
    student: {
      name: "Amara Okafor",
      institution: "Caritas University",
      course: "Computer Engineering",
      matricNumber: "DEMO/CE/2026/001",
      email: "amara@example.test",
    },
    studentRoster: [{ email: "amara@example.test", matricNumber: "DEMO/CE/2026/001", department: "Computer Engineering" }],
    workplaces: [
      { id: "enugu-tech", name: "Coal City Digital Studio", state: "Enugu", city: "Enugu", address: "Independence Layout, Enugu", sector: "Software", relatedCourses: ["Computer Engineering", "Computer Science"], description: "Fictional software studio training scenario.", label: "Demo listing" },
      { id: "lagos-fintech", name: "Lagoon Systems Lab", state: "Lagos", city: "Ikeja", address: "Ikeja, Lagos", sector: "Financial technology", relatedCourses: ["Computer Engineering", "Computer Science"], description: "Fictional product engineering training scenario.", label: "Demo listing" },
      { id: "abuja-network", name: "Capital Network Works", state: "FCT", city: "Abuja", address: "Wuse, Abuja", sector: "Networking", relatedCourses: ["Computer Engineering", "Electrical Engineering"], description: "Fictional network operations training scenario.", label: "Demo listing" },
      { id: "rivers-energy", name: "Garden City Automation", state: "Rivers", city: "Port Harcourt", address: "GRA, Port Harcourt", sector: "Industrial automation", relatedCourses: ["Computer Engineering", "Electrical Engineering"], description: "Fictional embedded systems training scenario.", label: "Demo listing" },
      { id: "kano-data", name: "Sahel Data Workshop", state: "Kano", city: "Kano", address: "Nassarawa, Kano", sector: "Data systems", relatedCourses: ["Computer Engineering", "Computer Science"], description: "Fictional data engineering training scenario.", label: "Demo listing" },
    ],
    placement: { workplaceId: null, status: "none", location: null, declinedWorkplaceIds: [] },
    centerHistory: [],
    checkIns: [],
    entries: [],
    weeklyReviews: [],
    weeklyFocus: ["Week 1 · Orientation and safety", "Week 2 · Tools and team workflow", "Week 3 · Guided practical work", "Week 4 · Reflection and supervisor review"],
    incidents: [],
    entitlement: { status: "inactive", provider: "OPay simulation" },
    notifications: [{ id: "welcome", date: localDate(), message: "Welcome to the fictional SIWES presentation. Listings and activity here are demo data." }],
    announcements: [],
    completion: { status: "in_progress" },
    finalApproval: { status: "pending" },
  };
}

export function reduceDemo(state: DemoState, action: DemoAction): DemoState {
  if (action.type === "RESET_DEMO") return initialDemoState();
  const today = localDate();
  const date = "date" in action && action.date ? action.date : today;
  if (!validDate(date)) return state;

  switch (action.type) {
    case "POST_ANNOUNCEMENT": {
      const title = action.title.trim();
      const body = action.body.trim();
      const postedBy = action.postedBy.trim();
      if (!title || title.length > 120 || !body || body.length > 2000 || !postedBy) return state;
      const announcement: DemoAnnouncement = { id: `announcement-${date}-${state.announcements.length + 1}`, date, title, body, postedBy };
      return { ...state, announcements: [announcement, ...state.announcements], notifications: event(state, date, `Your institution posted an announcement: ${title}`) };
    }
    case "ADD_STUDENT": {
      const email = action.email.trim().toLowerCase();
      const matricNumber = action.matricNumber.trim();
      const department = action.department.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !matricNumber || !department ||
          state.studentRoster.some((item) => item.email.toLowerCase() === email || item.matricNumber.toLowerCase() === matricNumber.toLowerCase())) return state;
      return { ...state, studentRoster: [{ email, matricNumber, department }, ...state.studentRoster], notifications: event(state, date, `Institution added ${email} to the student roster (demo).`) };
    }
    case "SELECT_TRAINING_CENTER": {
      const workplace = state.workplaces.find((item) => item.id === action.workplaceId);
      if (state.placement.status !== "none" || !workplace || state.placement.declinedWorkplaceIds.includes(action.workplaceId) ||
          !workplace.relatedCourses.some((course) => course.toLowerCase() === state.student.course.toLowerCase())) return state;
      return { ...state, placement: { workplaceId: action.workplaceId, status: "desired", location: null, selectedAt: date, declinedWorkplaceIds: state.placement.declinedWorkplaceIds }, notifications: event(state, date, "Student chose a desired training centre related to their course (demo). The business can accept or decline in person.") };
    }
    case "DECLINE_TRAINING_CENTER": {
      if (state.placement.status !== "desired" || !state.placement.workplaceId) return state;
      return { ...state, placement: { workplaceId: null, status: "none", location: null, declinedWorkplaceIds: [...state.placement.declinedWorkplaceIds, state.placement.workplaceId] }, notifications: event(state, date, "The business has no available training slot. Student can choose another centre (demo).") };
    }
    case "CHANGE_TRAINING_CENTER": {
      if (state.placement.status === "none" || !state.placement.workplaceId) return state;
      const previous = { workplaceId: state.placement.workplaceId, location: state.placement.location, selectedAt: state.placement.selectedAt, confirmedAt: state.placement.confirmedAt, endedAt: date };
      return { ...state, centerHistory: [previous, ...(state.centerHistory ?? [])], placement: { workplaceId: null, status: "none", location: null, declinedWorkplaceIds: state.placement.declinedWorkplaceIds }, notifications: event(state, date, "Student chose to change training center. Earlier logbook records remain available (demo).") };
    }
    case "ACCEPT_TRAINING_CENTER": {
      if (state.placement.status !== "desired") return state;
      return { ...state, placement: { ...state.placement, status: "accepted", acceptedAt: date }, notifications: event(state, date, "Business accepted the student's training request (demo). Student can now select the actual branch.") };
    }
    case "SELECT_LOCATION": {
      if (state.placement.status !== "accepted" || !action.label.trim() || !action.address.trim()) return state;
      return { ...state, placement: { ...state.placement, location: { label: action.label.trim(), address: action.address.trim() } }, notifications: event(state, date, "Student selected the training centre branch (demo). Awaiting business supervisor confirmation.") };
    }
    case "CONFIRM_TRAINING": {
      if (state.placement.status !== "accepted" || !state.placement.location) return state;
      return { ...state, placement: { ...state.placement, status: "active", confirmedAt: date }, notifications: event(state, date, "Business supervisor confirmed the student's training (demo).") };
    }
    case "CONFIRM_CHECKIN": {
      const attendance = state.checkIns.find((item) => item.date === action.date);
      if (!attendance || attendance.status !== "pending") return state;
      return { ...state, checkIns: state.checkIns.map((item) => item.date === action.date ? { ...item, status: action.status, note: action.note?.trim() ?? item.note } : item), notifications: event(state, date, `Daily attendance ${action.status} by demo supervisor.`) };
    }
    case "RETRY_CHECKIN": {
      const attendance = state.checkIns.find((item) => item.date === action.date);
      if (!attendance || attendance.status !== "disputed" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(action.time)) return state;
      return { ...state, checkIns: state.checkIns.map((item) => item.date === action.date ? { ...item, time: action.time, status: "pending" as const, note: undefined } : item), notifications: event(state, date, `Student resubmitted attendance for ${action.date} (demo).`) };
    }
    case "SAVE_ENTRY": {
      if (state.placement.status !== "active" || date > today || !action.summary.trim() || action.summary.trim().length > 800) return state;
      const existing = state.entries.find((item) => item.date === date);
      if (existing && !["draft", "needs_changes"].includes(existing.status)) return state;
      const entry: DemoEntry = { date, summary: action.summary.trim(), skills: action.skills.trim(), status: "draft" };
      return { ...state, entries: [entry, ...state.entries.filter((item) => item.date !== date)], notifications: event(state, date, `Logbook entry saved as draft for ${date}.`) };
    }
    case "SUBMIT_ENTRY": {
      const entry = state.entries.find((item) => item.date === action.date);
      if (!entry || entry.status !== "draft") return state;
      if (action.time !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/.test(action.time)) return state;
      const existing = state.checkIns.find((item) => item.date === action.date);
      const time = action.time ?? new Date().toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });
      return { ...state, entries: state.entries.map((item) => item.date === action.date ? { ...item, status: "submitted" } : item), checkIns: [{ date: action.date, time: existing?.time ?? time, status: "pending" }, ...state.checkIns.filter((item) => item.date !== action.date)], notifications: event(state, date, `Daily logbook and attendance submitted for ${action.date} (demo).`) };
    }
    case "REVIEW_ENTRY": {
      const entry = state.entries.find((item) => item.date === action.date);
      if (!entry || entry.status !== "submitted") return state;
      return { ...state, entries: state.entries.map((item) => item.date === action.date ? { ...item, status: action.status, feedback: action.feedback?.trim() } : item), notifications: event(state, date, `Daily logbook entry for ${action.date} marked ${action.status.replace("_", " ")} (demo).`) };
    }
    case "REVIEW_WEEK": {
      if (!validDate(action.weekStart) || state.weeklyReviews.some((item) => item.weekStart === action.weekStart)) return state;
      const end = new Date(`${action.weekStart}T00:00:00Z`);
      end.setUTCDate(end.getUTCDate() + 7);
      const endDate = end.toISOString().slice(0, 10);
      const entries = state.entries.filter((item) => item.date >= action.weekStart && item.date < endDate);
      if (!entries.length || entries.some((item) => item.status !== "approved")) return state;
      return { ...state, weeklyReviews: [{ weekStart: action.weekStart, status: action.status, feedback: action.feedback?.trim() }, ...state.weeklyReviews], notifications: event(state, date, `Week of ${action.weekStart} reviewed (demo).`) };
    }
    case "FILE_INCIDENT": {
      if (state.placement.status !== "active" || !action.description.trim() || !/^\S+@\S+\.\S+$/.test(action.studentEmail.trim()) || !action.studentName.trim() || !action.institution.trim()) return state;
      const incident = { id: `incident-${state.incidents.length + 1}`, date, studentEmail: action.studentEmail.trim().toLowerCase(), studentName: action.studentName.trim(), institution: action.institution.trim(), description: action.description.trim(), status: "open" as const };
      return { ...state, incidents: [incident, ...state.incidents], notifications: event(state, date, "Incident filed for institution review (demo).") };
    }
    case "RESPOND_INCIDENT": {
      if (!action.response.trim() || !state.incidents.some((item) => item.id === action.id && item.status === "open")) return state;
      return { ...state, incidents: state.incidents.map((item) => item.id === action.id ? { ...item, status: "responded", response: action.response.trim() } : item), notifications: event(state, date, "Institution response added to incident (demo).") };
    }
    case "SIMULATE_PAYMENT": {
      if (state.entitlement.status === "active" && state.entitlement.expiresAt && date < state.entitlement.expiresAt) return state;
      const expiry = new Date(`${date}T00:00:00Z`);
      expiry.setUTCDate(expiry.getUTCDate() + 365);
      return { ...state, entitlement: { status: "active", provider: "OPay simulation", startedAt: date, expiresAt: expiry.toISOString().slice(0, 10) }, notifications: event(state, date, "Demo institution entitlement activated for 365 days. No payment occurred.") };
    }
    case "MARK_COMPLETE": {
      if (state.completion.status === "complete" || state.placement.status !== "active" || !action.report.trim() || !state.weeklyReviews.some((item) => item.status === "approved")) return state;
      return { ...state, completion: { status: "complete", completedAt: date, report: action.report.trim() }, notifications: event(state, date, "Your logbook is ready for printing.") };
    }
    case "APPROVE_FINAL": {
      if (state.finalApproval.status === "approved" || state.completion.status !== "complete" || !state.weeklyReviews.some((item) => item.status === "approved") || state.entitlement.status !== "active" || !state.entitlement.startedAt || !state.entitlement.expiresAt || date < state.entitlement.startedAt || date >= state.entitlement.expiresAt) return state;
      return { ...state, finalApproval: { status: "approved", approvedAt: date }, notifications: event(state, date, "Institution final approval recorded (demo).") };
    }
  }
}

export function loadDemoState(): DemoState {
  if (typeof window === "undefined") return initialDemoState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return initialDemoState();
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return initialDemoState();
    const state = value as Record<string, unknown>;
    if (![1, 2, 3, 4].includes(Number(state.version)) || !state.student || !Array.isArray(state.workplaces) || !state.placement || !Array.isArray(state.checkIns) || !Array.isArray(state.entries) || !Array.isArray(state.weeklyReviews) || !Array.isArray(state.weeklyFocus) || !Array.isArray(state.incidents) || !state.entitlement || !Array.isArray(state.notifications) || !state.completion) return initialDemoState();
    const placement = state.placement as Record<string, unknown>;
    const workplaces = (state.workplaces as DemoWorkplace[]).map((item) => ({ ...item, relatedCourses: Array.isArray(item.relatedCourses) ? item.relatedCourses : ["Computer Engineering"] }));
    const workplace = workplaces.find((item) => item.id === placement.workplaceId);
    if (placement.status !== "none" && !workplace) return initialDemoState();
    let migratedPlacement: DemoState["placement"];
    if (state.version === 1) {
      if (!["none", "requested", "institution_approved", "active"].includes(String(placement.status))) return initialDemoState();
      const active = placement.status === "active";
      migratedPlacement = {
        workplaceId: placement.status === "none" ? null : workplace?.id ?? null,
        status: active ? "active" : placement.status === "none" ? "none" : "desired",
        location: active && workplace && typeof workplace.city === "string" && workplace.city.trim() && typeof workplace.address === "string" && workplace.address.trim()
          ? { label: workplace.city, address: workplace.address }
          : null,
        selectedAt: typeof placement.requestedAt === "string" ? placement.requestedAt : undefined,
        acceptedAt: active && typeof placement.approvedAt === "string" ? placement.approvedAt : undefined,
        confirmedAt: active && typeof placement.confirmedAt === "string" ? placement.confirmedAt : undefined,
        declinedWorkplaceIds: [],
      };
      if (active && !migratedPlacement.location) migratedPlacement.status = "desired";
    } else {
      if (!(state.version === 2 ? ["none", "selected", "arrived", "active"] : ["none", "desired", "accepted", "active"]).includes(String(placement.status))) return initialDemoState();
      const location = placement.location;
      if (placement.status === "none" && (placement.workplaceId !== null || location !== null)) return initialDemoState();
      if ((placement.status === "selected" || placement.status === "desired") && location !== null) return initialDemoState();
      if ((placement.status === "arrived" || placement.status === "active" || (placement.status === "accepted" && location !== null)) &&
          (typeof location !== "object" || location === null ||
           typeof (location as Record<string, unknown>).label !== "string" ||
           typeof (location as Record<string, unknown>).address !== "string" ||
           !(location as { label: string }).label.trim() || !(location as { address: string }).address.trim())) return initialDemoState();
      migratedPlacement = {
        workplaceId: (placement.workplaceId as string | null),
        status: state.version === 2 ? placement.status === "selected" ? "desired" : placement.status === "arrived" ? "accepted" : placement.status as DemoState["placement"]["status"] : placement.status as DemoState["placement"]["status"],
        location: location as DemoState["placement"]["location"],
        selectedAt: typeof placement.selectedAt === "string" ? placement.selectedAt : undefined,
        acceptedAt: typeof placement.acceptedAt === "string" ? placement.acceptedAt : typeof placement.arrivedAt === "string" ? placement.arrivedAt : undefined,
        confirmedAt: typeof placement.confirmedAt === "string" ? placement.confirmedAt : undefined,
        declinedWorkplaceIds: Array.isArray(placement.declinedWorkplaceIds) ? placement.declinedWorkplaceIds.filter((id): id is string => typeof id === "string") : [],
      };
    }
    const finalApproval = state.finalApproval as DemoState["finalApproval"] | undefined;
    const student = state.student as DemoState["student"];
    const email = typeof student.email === "string" ? student.email : "amara@example.test";
    const studentRoster = Array.isArray(state.studentRoster) ? state.studentRoster as DemoStudentRecord[] : [{ email, matricNumber: student.matricNumber, department: student.course }];
    const announcements = Array.isArray(state.announcements) ? state.announcements as DemoAnnouncement[] : [];
    return { ...state, version: 4, student: { ...student, email }, studentRoster, workplaces, placement: migratedPlacement, announcements, finalApproval: finalApproval?.status === "approved" ? finalApproval : { status: "pending" } } as DemoState;
  } catch {
    return initialDemoState();
  }
}

export function studentAnnouncements(state: DemoState): Omit<DemoAnnouncement, "postedBy">[] {
  return state.announcements.map(({ id, date, title, body }) => ({ id, date, title, body }));
}

export function saveDemoState(state: DemoState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage can be unavailable in private browsing; the in-memory demo still works.
  }
}
