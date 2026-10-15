"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  loadContractState,
  saveContractState,
  type AccountContractState,
  type RolePreset,
  ROLE_LABELS,
  checkPermission,
  canManageRole,
  checkInstitutionEntitlementAccess,
  addRosterStudent,
  deactivateRosterStudent,
  inviteInstitutionStaff,
  removeInstitutionStaff,
  postInstitutionAnnouncement,
  recordInstitutionVisit,
  draftInstitutionTemplate,
  publishInstitutionTemplate,
  renewInstitutionEntitlement,
  transferOwnership,
  addInstitutionDepartment,
} from "@/lib/account-contract";

export type InstitutionTab =
  | "overview"
  | "staff"
  | "roster"
  | "academic"
  | "visits"
  | "announcements"
  | "templates"
  | "billing"
  | "transfer";

interface StaffPersona {
  email: string;
  name: string;
  role: RolePreset;
  label: string;
  orgId: string;
  department?: string;
}

const INSTITUTION_PERSONAS: StaffPersona[] = [
  {
    email: "school@example.test",
    name: "Prof. C. Nwosu (Dean / Owner)",
    role: "institution_owner",
    label: "Institution Owner (Caritas)",
    orgId: "caritas-uni",
  },
  {
    email: "access-mgr@example.test",
    name: "Dr. A. Bello",
    role: "staff_access_manager",
    label: "Staff Access Mgr (Engineering)",
    orgId: "caritas-uni",
    department: "Computer Engineering",
  },
  {
    email: "roster@example.test",
    name: "Mrs. F. Adeleke",
    role: "roster_manager",
    label: "Roster Manager",
    orgId: "caritas-uni",
    department: "Computer Engineering",
  },
  {
    email: "reviewer@example.test",
    name: "Engr. O. Chukwu",
    role: "reviewer",
    label: "Academic Reviewer",
    orgId: "caritas-uni",
    department: "Computer Engineering",
  },
  {
    email: "visit@example.test",
    name: "Dr. K. Okonkwo",
    role: "visiting_officer",
    label: "Visiting SIWES Officer",
    orgId: "caritas-uni",
  },
  {
    email: "announcer@example.test",
    name: "Mr. B. Danjuma",
    role: "announcement_publisher",
    label: "Announcement Publisher",
    orgId: "caritas-uni",
  },
  {
    email: "editor@example.test",
    name: "Ms. H. Ibrahim",
    role: "template_editor",
    label: "Template Editor",
    orgId: "caritas-uni",
  },
  {
    email: "billing@example.test",
    name: "Bursar E. Adeyemi",
    role: "billing_manager",
    label: "Billing Manager",
    orgId: "caritas-uni",
  },
  {
    email: "lasu-owner@example.test",
    name: "LASU Dean",
    role: "institution_owner",
    label: "LASU Owner (Expired Entitlement)",
    orgId: "lasu-uni",
  },
];

function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <img
      className="icon"
      src={`/icons/${name}.svg`}
      alt=""
      width={size}
      height={size}
    />
  );
}

export default function InstitutionDashboard() {
  const [contractState, setContractState] = useState<AccountContractState | null>(null);
  const [activePersonaEmail, setActivePersonaEmail] = useState("school@example.test");
  const [currentTab, setCurrentTab] = useState<InstitutionTab>("overview");
  const [feedback, setFeedback] = useState<{ type: "success" | "error" | "info"; msg: string } | null>(null);

  // Form states
  // Staff invite
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [inviteRole, setInviteRole] = useState<RolePreset>("reviewer");
  const [inviteDept, setInviteDept] = useState("Computer Engineering");

  // Roster student addition
  const [studentEmail, setStudentEmail] = useState("");
  const [studentMatric, setStudentMatric] = useState("");
  const [studentDept, setStudentDept] = useState("Computer Engineering");
  const [studentSession, setStudentSession] = useState("2026/2027");

  // Department creation
  const [newDeptName, setNewDeptName] = useState("");

  // Announcement posting
  const [annTitle, setAnnTitle] = useState("");
  const [annBody, setAnnBody] = useState("");
  const [annDept, setAnnDept] = useState("");

  // Visit logging
  const [visitStudent, setVisitStudent] = useState("amara@example.test");
  const [visitEstablishment, setVisitEstablishment] = useState("Lagoon Systems Lab");
  const [visitBranch, setVisitBranch] = useState("Ikeja Branch, Lagos");
  const [visitDate, setVisitDate] = useState("2026-09-30");
  const [visitObs, setVisitObs] = useState("");
  const [visitRec, setVisitRec] = useState("");

  // Template editor
  const [draftTitle, setDraftTitle] = useState("Caritas University SIWES Logbook (2026 Revision)");

  // Ownership transfer
  const [transferEmail, setTransferEmail] = useState("");
  const [transferRetain, setTransferRetain] = useState(true);

  // Academic reviewer final sign-off
  const [finalReportApproved, setFinalReportApproved] = useState(false);
  const [reviewerComment, setReviewerComment] = useState("");

  useEffect(() => {
    setContractState(loadContractState());
  }, []);

  const persona = useMemo(() => {
    return (
      INSTITUTION_PERSONAS.find((p) => p.email.toLowerCase() === activePersonaEmail.toLowerCase()) ??
      INSTITUTION_PERSONAS[0]
    );
  }, [activePersonaEmail]);

  const activeOrg = useMemo(() => {
    if (!contractState) return null;
    return contractState.organizations.find((o) => o.id === persona.orgId) ?? null;
  }, [contractState, persona.orgId]);

  const entitlement = useMemo(() => {
    if (!contractState) return null;
    return contractState.entitlements.find((e) => e.institutionId === persona.orgId) ?? null;
  }, [contractState, persona.orgId]);

  const isExpired = entitlement?.status === "expired" || entitlement?.status === "inactive";
  const isOwner = persona.role === "institution_owner";

  // Allowed tabs based on role and capabilities
  const allowedTabs = useMemo(() => {
    if (isOwner) {
      return [
        { id: "overview", label: "Overview", icon: "house" },
        { id: "staff", label: "Staff Management", icon: "user" },
        { id: "roster", label: "Roster Oversight", icon: "users" },
        { id: "academic", label: "Academic Oversight", icon: "book-open" },
        { id: "visits", label: "Supervisory Visits", icon: "location-pin" },
        { id: "announcements", label: "Announcements", icon: "bell" },
        { id: "templates", label: "Template Publishing", icon: "document" },
        { id: "billing", label: "Billing & Renewal", icon: "wallet" },
        { id: "transfer", label: "Transfer Ownership", icon: "settings" },
      ] as { id: InstitutionTab; label: string; icon: string }[];
    }

    const tabs: { id: InstitutionTab; label: string; icon: string }[] = [
      { id: "overview", label: "Overview", icon: "house" },
    ];

    if (persona.role === "staff_access_manager") {
      tabs.push({ id: "staff", label: "Staff Access Delegations", icon: "user" });
    }
    if (persona.role === "roster_manager") {
      tabs.push({ id: "roster", label: "Student Roster", icon: "users" });
    }
    if (persona.role === "reviewer") {
      tabs.push({ id: "academic", label: "Academic Review", icon: "book-open" });
    }
    if (persona.role === "visiting_officer") {
      tabs.push({ id: "visits", label: "Supervisory Visits", icon: "location-pin" });
    }
    if (persona.role === "announcement_publisher") {
      tabs.push({ id: "announcements", label: "Announcements", icon: "bell" });
    }
    if (persona.role === "template_editor") {
      tabs.push({ id: "templates", label: "Template Drafting", icon: "document" });
    }
    if (persona.role === "billing_manager") {
      tabs.push({ id: "billing", label: "Billing Management", icon: "wallet" });
    }

    return tabs;
  }, [isOwner, persona.role]);

  // Adjust currentTab if not in allowedTabs
  useEffect(() => {
    if (!allowedTabs.some((t) => t.id === currentTab)) {
      setCurrentTab("overview");
    }
  }, [allowedTabs, currentTab]);

  if (!contractState || !activeOrg) {
    return (
      <main className="loading" aria-label="Loading Institution Dashboard">
        <span>Loading Institution Dashboard...</span>
      </main>
    );
  }

  const staffMemberships = contractState.memberships.filter(
    (m) => m.organizationId === activeOrg.id && m.active && m.roles.some((r) => r !== "student")
  );

  const orgRoster = contractState.rosterRecords.filter((r) => r.institutionId === activeOrg.id);
  const eligibleRoster = orgRoster.filter((r) => r.status === "eligible");
  const claimedRoster = orgRoster.filter((r) => r.status === "claimed");

  const orgAnnouncements = (contractState.announcements ?? []).filter(
    (a) => a.institutionId === activeOrg.id
  );

  const orgVisits = (contractState.visitingRecords ?? []).filter(
    (v) => v.institutionId === activeOrg.id
  );

  const orgTemplates = contractState.templates.filter((t) => t.institutionId === activeOrg.id);

  const departmentStudents = orgRoster.filter((r) => {
    if (isOwner) return true;
    if (persona.department) return r.department.toLowerCase() === persona.department.toLowerCase();
    return true;
  });

  const studentEntries = contractState.dailyEntries.filter((e) =>
    departmentStudents.some((s) => s.email.toLowerCase() === e.studentEmail.toLowerCase())
  );

  // Handlers
  const handleInviteStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail || !inviteName) {
      setFeedback({ type: "error", msg: "Please provide staff email and name." });
      return;
    }

    const res = inviteInstitutionStaff(
      persona.email,
      activeOrg.id,
      inviteEmail,
      inviteName,
      inviteRole,
      { department: inviteDept },
      contractState
    );

    if (res.ok) {
      setContractState(res.state);
      saveContractState(res.state);
      setInviteEmail("");
      setInviteName("");
      setFeedback({
        type: "success",
        msg: `Successfully appointed ${inviteName} as ${ROLE_LABELS[inviteRole]} for ${inviteDept}.`,
      });
    } else {
      setFeedback({ type: "error", msg: res.error ?? "Failed to invite staff member." });
    }
  };

  const handleRemoveStaff = (targetEmail: string, targetRole: string) => {
    const reason = window.prompt(`Enter recorded reason for revoking ${targetEmail}:`);
    if (!reason) return;

    const res = removeInstitutionStaff(
      persona.email,
      activeOrg.id,
      targetEmail,
      reason,
      contractState
    );

    if (res.ok) {
      setContractState(res.state);
      saveContractState(res.state);
      setFeedback({
        type: "success",
        msg: `Revoked access for ${targetEmail}. Audit log created with recorded reason.`,
      });
    } else {
      setFeedback({ type: "error", msg: res.error ?? "Removal denied by access contract." });
    }
  };

  const handleAddStudent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentEmail || !studentMatric) {
      setFeedback({ type: "error", msg: "Provide student email and matriculation number." });
      return;
    }

    const res = addRosterStudent(
      persona.email,
      activeOrg.id,
      {
        email: studentEmail,
        matricNumber: studentMatric,
        department: studentDept,
        session: studentSession,
      },
      contractState
    );

    if (res.ok) {
      setContractState(res.state);
      saveContractState(res.state);
      setStudentEmail("");
      setStudentMatric("");
      setFeedback({
        type: "success",
        msg: `Eligible student record provisioned for ${studentMatric}. Student may now claim via email OTP.`,
      });
    } else {
      setFeedback({ type: "error", msg: res.error ?? "Failed to add student to roster." });
    }
  };

  const handleDeactivateStudent = (email: string) => {
    const reason = window.prompt(`Enter reason for deactivating eligibility for ${email}:`);
    if (!reason) return;

    const res = deactivateRosterStudent(persona.email, activeOrg.id, email, reason, contractState);
    if (res.ok) {
      setContractState(res.state);
      saveContractState(res.state);
      setFeedback({
        type: "info",
        msg: `Deactivated eligibility for ${email}. Submitted training work remains preserved as authentic history.`,
      });
    } else {
      setFeedback({ type: "error", msg: res.error ?? "Failed to deactivate student." });
    }
  };

  const handleAddDept = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeptName.trim()) return;

    const res = addInstitutionDepartment(persona.email, activeOrg.id, newDeptName, contractState);
    if (res.ok) {
      setContractState(res.state);
      saveContractState(res.state);
      setNewDeptName("");
      setFeedback({ type: "success", msg: `Department '${newDeptName}' added to institution.` });
    } else {
      setFeedback({ type: "error", msg: res.error ?? "Failed to add department." });
    }
  };

  const handlePostAnnouncement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annBody.trim()) {
      setFeedback({ type: "error", msg: "Announcement title and body cannot be empty." });
      return;
    }

    const res = postInstitutionAnnouncement(
      persona.email,
      activeOrg.id,
      annTitle,
      annBody,
      annDept ? annDept : undefined,
      contractState
    );

    if (res.ok) {
      setContractState(res.state);
      saveContractState(res.state);
      setAnnTitle("");
      setAnnBody("");
      setFeedback({
        type: "success",
        msg: `Announcement published to students. (Author audit logged as ${persona.email}; sender displayed as ${activeOrg.name}).`,
      });
    } else {
      setFeedback({ type: "error", msg: res.error ?? "Failed to post announcement." });
    }
  };

  const handleRecordVisit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!visitObs.trim()) {
      setFeedback({ type: "error", msg: "Observations cannot be empty." });
      return;
    }

    const res = recordInstitutionVisit(
      persona.email,
      activeOrg.id,
      {
        studentEmail: visitStudent,
        officerName: persona.name,
        visitDate,
        establishmentName: visitEstablishment,
        branchAddress: visitBranch,
        observations: visitObs,
        recommendations: visitRec,
      },
      contractState
    );

    if (res.ok) {
      setContractState(res.state);
      saveContractState(res.state);
      setVisitObs("");
      setVisitRec("");
      setFeedback({
        type: "success",
        msg: `Official institutional visit record saved and digitally signed for ${visitStudent}.`,
      });
    } else {
      setFeedback({ type: "error", msg: res.error ?? "Failed to log visit record." });
    }
  };

  const handleDraftTemplate = () => {
    const res = draftInstitutionTemplate(
      persona.email,
      activeOrg.id,
      { title: draftTitle, sections: ["particulars", "weekly_entries", "supervision_visits", "assessments"] },
      contractState
    );

    if (res.ok) {
      setContractState(res.state);
      saveContractState(res.state);
      setFeedback({
        type: "success",
        msg: "Draft template saved. Ready for Institution Owner review and publication.",
      });
    } else {
      setFeedback({ type: "error", msg: res.error ?? "Failed to draft template." });
    }
  };

  const handlePublishTemplate = (templateId: string) => {
    const res = publishInstitutionTemplate(persona.email, activeOrg.id, templateId, contractState);
    if (res.ok) {
      setContractState(res.state);
      saveContractState(res.state);
      setFeedback({
        type: "success",
        msg: `Template ${templateId} published as approved institutional logbook standard.`,
      });
    } else {
      setFeedback({ type: "error", msg: res.error ?? "Failed to publish template." });
    }
  };

  const handleRenewEntitlement = () => {
    const res = renewInstitutionEntitlement(persona.email, activeOrg.id, contractState);
    if (res.ok) {
      setContractState(res.state);
      saveContractState(res.state);
      setFeedback({
        type: "success",
        msg: `OPay checkout simulation successful! Institution entitlement renewed for 365 days.`,
      });
    } else {
      setFeedback({ type: "error", msg: res.error ?? "Renewal failed." });
    }
  };

  const handleTransferOwnership = (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferEmail) {
      setFeedback({ type: "error", msg: "Provide the recipient email for ownership transfer." });
      return;
    }

    const conf = window.confirm(
      `Are you sure you want to transfer primary ownership of ${activeOrg.name} to ${transferEmail}? This action is irreversible without new admin intervention.`
    );
    if (!conf) return;

    const res = transferOwnership(
      persona.email,
      activeOrg.id,
      transferEmail,
      transferRetain,
      contractState
    );

    if (res.ok) {
      setContractState(res.state);
      saveContractState(res.state);
      setFeedback({
        type: "success",
        msg: `Ownership of ${activeOrg.name} atomically transferred to ${transferEmail}.`,
      });
    } else {
      setFeedback({ type: "error", msg: res.error ?? "Transfer denied." });
    }
  };

  return (
    <div className="app-shell" style={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}>
      {/* Top Demo Persona Switcher Banner */}
      <header
        style={{
          background: "#1e2422",
          color: "#fff",
          padding: "10px 24px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "12px",
          borderBottom: "1px solid #3d4642",
          zIndex: 30,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <span style={{ fontSize: "11px", letterSpacing: "0.15em", fontWeight: 800, color: "#8ab4aa" }}>
            DEMO PERSONA SWITCHER:
          </span>
          <select
            value={persona.email}
            onChange={(e) => {
              setActivePersonaEmail(e.target.value);
              setFeedback(null);
            }}
            style={{
              background: "#2c3430",
              color: "#fff",
              border: "1px solid #576560",
              borderRadius: "8px",
              padding: "6px 12px",
              fontSize: "12px",
              fontWeight: 700,
            }}
          >
            {INSTITUTION_PERSONAS.map((p) => (
              <option key={p.email} value={p.email}>
                {p.label} - {p.name}
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "16px", fontSize: "12px" }}>
          <span style={{ color: "#b2c1be" }}>
            Viewing as: <strong style={{ color: "#fff" }}>{persona.name}</strong> (
            <span style={{ color: "#98e4d0" }}>{persona.label}</span>)
          </span>
          <Link
            href="/sign-in"
            style={{ color: "#79c2d0", textDecoration: "underline", fontSize: "11px" }}
          >
            Change Sign-in
          </Link>
        </div>
      </header>

      {/* Expiry Warning Callout if Institution Entitlement Lapsed */}
      {isExpired && (
        <div
          role="alert"
          style={{
            background: "#5e1c1e",
            color: "#fff",
            padding: "14px 24px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "16px",
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <span style={{ fontSize: "20px" }}>⚠️</span>
            <div>
              <strong>Institution entitlement expired. Renew access to resume academic oversight.</strong>
              <div style={{ fontSize: "12px", marginTop: "3px", color: "#f8cfcf" }}>
                Student and workplace supervisor core work remains active and unhindered during renewal. Academic review, student work viewing, and logbook exports are temporarily locked.
              </div>
            </div>
          </div>
          {(isOwner || persona.role === "billing_manager") && (
            <button
              className="button dark"
              style={{ background: "#fff", color: "#421012", borderColor: "#fff", fontWeight: 800 }}
              onClick={() => setCurrentTab("billing")}
            >
              Open Billing &amp; Renew (OPay)
            </button>
          )}
        </div>
      )}

      {/* Main Workspace */}
      <div style={{ display: "flex", flex: 1 }}>
        {/* Navigation Sidebar */}
        <aside
          style={{
            width: "260px",
            background: "#323632",
            color: "#f5f4e9",
            padding: "24px 16px",
            display: "flex",
            flexDirection: "column",
            gap: "8px",
            flexShrink: 0,
          }}
        >
          <div style={{ padding: "0 12px 18px", borderBottom: "1px solid #484f49", marginBottom: "12px" }}>
            <div style={{ fontSize: "11px", letterSpacing: "0.14em", color: "#a5b2ab", fontWeight: 800 }}>
              INSTITUTION PORTAL
            </div>
            <h3 style={{ margin: "6px 0 2px", fontSize: "17px", color: "#fff" }}>{activeOrg.name}</h3>
            <div style={{ display: "flex", alignItems: "center", gap: "6px", marginTop: "6px" }}>
              <span className={`badge ${activeOrg.verificationStatus === "verified" ? "success" : "waiting"}`}>
                {activeOrg.verificationStatus}
              </span>
              <span className={`badge ${entitlement?.status === "active" ? "success" : "alert"}`}>
                Entitlement: {entitlement?.status ?? "none"}
              </span>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
            {allowedTabs.map((tab) => {
              const selected = currentTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    setCurrentTab(tab.id);
                    setFeedback(null);
                  }}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "12px",
                    padding: "12px 14px",
                    border: 0,
                    borderRadius: "8px",
                    background: selected ? "#fffef2" : "transparent",
                    color: selected ? "#1a3233" : "#d2d8ce",
                    fontWeight: selected ? 800 : 600,
                    fontSize: "13px",
                    textAlign: "left",
                    cursor: "pointer",
                    transition: "background 0.15s ease",
                  }}
                >
                  <Icon name={tab.icon} size={18} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div style={{ marginTop: "auto", paddingTop: "20px", borderTop: "1px solid #484f49", fontSize: "11px", color: "#9ca9a3" }}>
            <div>Signed in as:</div>
            <strong style={{ color: "#fff", display: "block", marginTop: "2px" }}>{persona.email}</strong>
            <small style={{ color: "#a5e2d1" }}>{ROLE_LABELS[persona.role]}</small>
            {persona.department && (
              <div style={{ color: "#cedad5", marginTop: "2px" }}>Dept: {persona.department}</div>
            )}
          </div>
        </aside>

        {/* Content Area */}
        <main
          style={{
            flex: 1,
            background: "#fffef2",
            minHeight: "100%",
            padding: "36px 44px",
            overflowY: "auto",
          }}
        >
          {/* Masthead */}
          <div className="page-title">
            <div className="page-heading">
              <span className="page-context">
                {activeOrg.name.toUpperCase()} &bull; {ROLE_LABELS[persona.role].toUpperCase()}
              </span>
              <h1>
                {currentTab === "overview" && "Institution Oversight"}
                {currentTab === "staff" && (isOwner ? "Staff Access Governance" : "Delegated Staff Management")}
                {currentTab === "roster" && "Student Roster & Eligibility"}
                {currentTab === "academic" && "Academic Review & Student Work"}
                {currentTab === "visits" && "Supervisory Institutional Visits"}
                {currentTab === "announcements" && "Institutional Notices"}
                {currentTab === "templates" && (isOwner ? "Logbook Template Standards" : "Template Drafting")}
                {currentTab === "billing" && "OPay Entitlement & Billing"}
                {currentTab === "transfer" && "Primary Ownership Transfer"}
              </h1>
              <p>
                {isOwner
                  ? "Full administrative control of institutional profile, academic departments, staff role delegation, logbook templates, and billing."
                  : `Role-restricted workspace for ${persona.name} (${ROLE_LABELS[persona.role]}). Access is strictly bounded by explicit delegated capabilities.`}
              </p>
            </div>
          </div>

          {/* Feedback banner */}
          {feedback && (
            <div
              className={`notice ${feedback.type === "error" ? "alert" : feedback.type === "success" ? "success" : "info"}`}
              style={{ marginBottom: "24px" }}
            >
              <span>{feedback.msg}</span>
              <button onClick={() => setFeedback(null)} aria-label="Dismiss">
                &times;
              </button>
            </div>
          )}

          {/* TAB 1: OVERVIEW */}
          {currentTab === "overview" && (
            <div className="dash-grid">
              <div className="dash-left">
                {/* Institution Verification & Profile Panel */}
                <section className="panel">
                  <span className="eyebrow">ORGANIZATION VERIFICATION</span>
                  <h2>{activeOrg.name}</h2>
                  <p style={{ marginTop: "6px", color: "#4f656b", fontSize: "13px" }}>
                    Verified by Platform Admin based on formal school appointment records and corroboration of official dean contact.
                  </p>

                  <div className="data-list" style={{ marginTop: "16px" }}>
                    <div>
                      <span>Verification Status</span>
                      <strong style={{ color: "#24664a" }}>
                        {activeOrg.verificationStatus.toUpperCase()} (Audit: Verified 2026-09-02)
                      </strong>
                    </div>
                    <div>
                      <span>Primary School Owner Email</span>
                      <strong>{activeOrg.ownerEmail}</strong>
                    </div>
                    <div>
                      <span>Entity Classification</span>
                      <strong>Higher Education Institution</strong>
                    </div>
                    <div>
                      <span>Annual Entitlement Period</span>
                      <strong>
                        {entitlement?.status === "active" ? (
                          <span style={{ color: "#24664a" }}>Active until {entitlement.expiresAt?.slice(0, 10)}</span>
                        ) : (
                          <span style={{ color: "#a52828" }}>EXPIRED ({entitlement?.expiresAt?.slice(0, 10)})</span>
                        )}
                      </strong>
                    </div>
                  </div>

                  {/* Note: No Routine Workplace Approval */}
                  <div
                    style={{
                      background: "#e4eff0",
                      border: "1px solid #b8cdd2",
                      borderRadius: "12px",
                      padding: "14px 18px",
                      marginTop: "20px",
                      fontSize: "12px",
                      lineHeight: "1.55",
                      color: "#234149",
                    }}
                  >
                    <strong>No routine workplace approval queue:</strong>
                    <div>
                      In accordance with SIWES pilot standards, universities do not maintain a routine approval queue for individual small-business training centers. Students choose verified employers directly; supervisors confirm intake placements locally.
                    </div>
                  </div>
                </section>

                {/* Academic Sessions & Departments */}
                <section className="panel">
                  <div className="panel-top">
                    <div>
                      <span className="eyebrow">ACADEMIC STRUCTURE</span>
                      <h2>Departments &amp; Sessions</h2>
                    </div>
                  </div>

                  <p style={{ fontSize: "13px", color: "#4f656b" }}>
                    Active SIWES Session: <strong>2026/2027 Academic Session</strong>
                  </p>

                  <div className="chips" style={{ marginTop: "12px" }}>
                    {activeOrg.departments.map((dept) => (
                      <span key={dept} style={{ padding: "6px 12px", fontSize: "12px", fontWeight: 700 }}>
                        {dept}
                      </span>
                    ))}
                  </div>

                  {isOwner && (
                    <form onSubmit={handleAddDept} style={{ marginTop: "20px", display: "flex", gap: "10px" }}>
                      <input
                        type="text"
                        placeholder="Add new department (e.g. Electrical Engineering)"
                        value={newDeptName}
                        onChange={(e) => setNewDeptName(e.target.value)}
                        style={{
                          flex: 1,
                          padding: "10px 14px",
                          borderRadius: "8px",
                          border: "1px solid #acc0c5",
                          background: "#fff",
                        }}
                      />
                      <button type="submit" className="button dark">
                        Add Department
                      </button>
                    </form>
                  )}
                </section>
              </div>

              {/* Right Column: Roster Metrics & Staff Overview */}
              <div className="stack">
                <section className="panel">
                  <span className="eyebrow">ROSTER SUMMARY</span>
                  <h2>Student Enrollment</h2>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", marginTop: "18px" }}>
                    <div style={{ background: "#edf4f5", padding: "16px", borderRadius: "14px" }}>
                      <div style={{ fontSize: "11px", color: "#61777d" }}>ELIGIBLE PROVISIONED</div>
                      <strong style={{ fontSize: "32px", display: "block", marginTop: "6px" }}>
                        {eligibleRoster.length}
                      </strong>
                    </div>
                    <div style={{ background: "#edf4f5", padding: "16px", borderRadius: "14px" }}>
                      <div style={{ fontSize: "11px", color: "#61777d" }}>CLAIMED &amp; ACTIVE</div>
                      <strong style={{ fontSize: "32px", display: "block", marginTop: "6px", color: "#24664a" }}>
                        {claimedRoster.length}
                      </strong>
                    </div>
                  </div>

                  <div style={{ marginTop: "18px", fontSize: "12px", color: "#4f656b" }}>
                    Total registered students across <strong>{activeOrg.departments.length}</strong> departments in{" "}
                    <strong>{activeOrg.name}</strong>.
                  </div>
                </section>

                <section className="panel">
                  <span className="eyebrow">ACTIVE STAFF MEMBERS</span>
                  <h2>Appointed Personnel ({staffMemberships.length})</h2>
                  <div className="record-list" style={{ marginTop: "14px" }}>
                    {staffMemberships.map((m) => (
                      <div key={m.id} className="record" style={{ padding: "10px 0" }}>
                        <div>
                          <strong>{m.userName || m.userEmail}</strong>
                          <p style={{ margin: "2px 0", color: "#4e646a", fontSize: "12px" }}>{m.userEmail}</p>
                          <small style={{ color: "#2b6370" }}>
                            {m.roles.map((r) => ROLE_LABELS[r]).join(", ")}
                            {m.department ? ` (${m.department})` : ""}
                          </small>
                        </div>
                        {m.roles.includes("staff_access_manager") && (
                          <span className="badge success">Staff Access Manager</span>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* TAB 2: STAFF MANAGEMENT */}
          {currentTab === "staff" && (
            <div className="content-grid">
              <section className="panel">
                <span className="eyebrow">
                  {isOwner ? "INSTITUTION OWNER DELEGATION" : "STAFF ACCESS MANAGER SCOPE"}
                </span>
                <h2>Active Institutional Staff</h2>
                <p style={{ fontSize: "13px", color: "#4f656b" }}>
                  {isOwner
                    ? "Invite staff with specific operational roles, appoint Staff Access Managers, and govern organizational access. Owners cannot remove themselves or the last active owner."
                    : `Staff Access Manager for ${persona.department ?? "assigned scope"}. You can invite and remove ordinary staff within your department. You cannot remove owners, peer access managers, or yourself.`}
                </p>

                <div className="record-list" style={{ marginTop: "20px" }}>
                  {staffMemberships.map((m) => {
                    const isProtected =
                      m.userEmail.toLowerCase() === activeOrg.ownerEmail.toLowerCase() ||
                      m.roles.includes("staff_access_manager");
                    const isSelf = m.userEmail.toLowerCase() === persona.email.toLowerCase();

                    return (
                      <div key={m.id} className="record">
                        <div>
                          <strong>{m.userName || m.userEmail}</strong>
                          <p style={{ margin: "3px 0", color: "#4d646b" }}>{m.userEmail}</p>
                          <small style={{ color: "#2d5e6b" }}>
                            Roles: {m.roles.map((r) => ROLE_LABELS[r]).join(", ")} &bull; Scope:{" "}
                            {m.department ?? "All Institution"}
                          </small>
                        </div>

                        <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                          {isSelf && <span className="badge neutral">You</span>}
                          {isProtected && !isSelf && <span className="badge waiting">Protected</span>}

                          {/* Revoke button */}
                          {!isSelf && (
                            <button
                              className="button outline"
                              style={{ color: "#8a2424", borderColor: "#c29b9b" }}
                              onClick={() => handleRemoveStaff(m.userEmail, m.roles[0])}
                            >
                              Revoke Staff
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Staff Invitation Panel */}
              <section className="panel">
                <span className="eyebrow">INVITE &amp; APPOINT</span>
                <h2>Grant Staff Role</h2>
                <form onSubmit={handleInviteStaff} className="form-block">
                  <label>
                    Staff Full Name:
                    <input
                      type="text"
                      placeholder="e.g. Dr. Ngozi Eze"
                      value={inviteName}
                      onChange={(e) => setInviteName(e.target.value)}
                      required
                    />
                  </label>

                  <label>
                    Staff Email:
                    <input
                      type="email"
                      placeholder="ngozi.eze@caritas.edu.ng"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      required
                    />
                  </label>

                  <label>
                    Role Preset:
                    <select
                      value={inviteRole}
                      onChange={(e) => setInviteRole(e.target.value as RolePreset)}
                    >
                      {isOwner && (
                        <option value="staff_access_manager">
                          Staff Access Manager (Owner Appointed)
                        </option>
                      )}
                      <option value="reviewer">Academic Reviewer</option>
                      <option value="roster_manager">Roster Manager</option>
                      <option value="visiting_officer">Visiting SIWES Officer</option>
                      <option value="announcement_publisher">Announcement Publisher</option>
                      <option value="template_editor">Template Editor</option>
                      {isOwner && <option value="billing_manager">Billing Manager</option>}
                    </select>
                  </label>

                  <label>
                    Department Scope:
                    <select
                      value={inviteDept}
                      onChange={(e) => setInviteDept(e.target.value)}
                    >
                      {activeOrg.departments.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </label>

                  <button type="submit" className="button dark" style={{ width: "100%", marginTop: "10px" }}>
                    Confirm &amp; Appoint Staff
                  </button>
                </form>

                <div
                  style={{
                    background: "#e8eff1",
                    padding: "12px",
                    borderRadius: "10px",
                    marginTop: "16px",
                    fontSize: "11px",
                    color: "#4e676e",
                  }}
                >
                  Staff Access administration grants personnel governance only; it conveys no right to view or alter student logbook entries.
                </div>
              </section>
            </div>
          )}

          {/* TAB 3: ROSTER MANAGEMENT */}
          {currentTab === "roster" && (
            <div className="content-grid">
              <section className="panel">
                <span className="eyebrow">ENROLLMENT ROSTER</span>
                <h2>Eligible Students List ({orgRoster.length})</h2>
                <p style={{ fontSize: "13px", color: "#4f656b" }}>
                  Students added by the Roster Manager become eligible to claim their accounts using their verified email and registration number.
                </p>

                <div className="record-list" style={{ marginTop: "18px" }}>
                  {orgRoster.map((r) => (
                    <div key={r.email} className="record">
                      <div>
                        <strong>{r.matricNumber}</strong> &mdash; <span>{r.email}</span>
                        <p style={{ margin: "2px 0", color: "#546a70", fontSize: "12px" }}>
                          Department: {r.department} &bull; Session: {r.session}
                        </p>
                        <small>
                          Status:{" "}
                          <span
                            className={`badge ${r.status === "claimed" ? "success" : r.status === "eligible" ? "waiting" : "alert"}`}
                          >
                            {r.status}
                          </span>
                        </small>
                      </div>

                      {r.status !== "deactivated" && (
                        <button
                          className="button outline"
                          style={{ color: "#8a2424", borderColor: "#c29b9b", minHeight: "34px" }}
                          onClick={() => handleDeactivateStudent(r.email)}
                        >
                          Deactivate
                        </button>
                      )}
                    </div>
                  ))}
                  {orgRoster.length === 0 && <p className="hint">No student records provisioned yet.</p>}
                </div>
              </section>

              {/* Add Student Form */}
              <section className="panel">
                <span className="eyebrow">ADD ELIGIBLE STUDENT</span>
                <h2>Provision Roster Entry</h2>
                {isExpired ? (
                  <div className="hint" style={{ background: "#f8dddd", color: "#661818" }}>
                    Institution entitlement expired. Roster additions are locked until renewal.
                  </div>
                ) : (
                  <form onSubmit={handleAddStudent} className="form-block">
                    <label>
                      Student Email:
                      <input
                        type="email"
                        placeholder="student@caritas.edu.ng"
                        value={studentEmail}
                        onChange={(e) => setStudentEmail(e.target.value)}
                        required
                      />
                    </label>

                    <label>
                      Registration / Matric No:
                      <input
                        type="text"
                        placeholder="CARITAS/CE/2026/045"
                        value={studentMatric}
                        onChange={(e) => setStudentMatric(e.target.value)}
                        required
                      />
                    </label>

                    <label>
                      Department:
                      <select
                        value={studentDept}
                        onChange={(e) => setStudentDept(e.target.value)}
                      >
                        {activeOrg.departments.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label>
                      Academic Session:
                      <input
                        type="text"
                        value={studentSession}
                        onChange={(e) => setStudentSession(e.target.value)}
                        required
                      />
                    </label>

                    <button type="submit" className="button dark" style={{ width: "100%", marginTop: "10px" }}>
                      Add to Eligible Roster
                    </button>
                  </form>
                )}
              </section>
            </div>
          )}

          {/* TAB 4: ACADEMIC OVERSIGHT / REVIEWER */}
          {currentTab === "academic" && (
            <div>
              {isExpired ? (
                <section className="panel" style={{ background: "#f9e5e5", border: "1px solid #dca4a4" }}>
                  <span className="eyebrow" style={{ color: "#7a1a1a" }}>ACCESS RESTRICTED</span>
                  <h2 style={{ color: "#541212" }}>Academic Oversight Locked</h2>
                  <p style={{ color: "#6e2525", marginTop: "8px" }}>
                    Institution entitlement has lapsed. Academic review, student work viewing, and logbook exports are temporarily blocked until access is renewed. Student training records and employer sign-offs remain fully preserved.
                  </p>
                  <button className="button dark" style={{ marginTop: "14px" }} onClick={() => setCurrentTab("billing")}>
                    Go to Billing &amp; Renew Access
                  </button>
                </section>
              ) : (
                <div className="dash-grid">
                  <section className="panel">
                    <span className="eyebrow">ACADEMIC SUPERVISION</span>
                    <h2>Department Student Work Progress</h2>
                    <p style={{ fontSize: "13px", color: "#4f656b" }}>
                      Showing students scoped to {persona.department ?? "all departments"}. Reviewers evaluate progress, handle concerns, and provide final report sign-offs.
                    </p>

                    <div className="record-list" style={{ marginTop: "18px" }}>
                      {departmentStudents.map((s) => {
                        const sEntries = contractState.dailyEntries.filter(
                          (e) => e.studentEmail.toLowerCase() === s.email.toLowerCase()
                        );
                        const sSignOffs = contractState.signOffs.filter(
                          (so) => so.studentEmail.toLowerCase() === s.email.toLowerCase()
                        );

                        return (
                          <div key={s.email} className="record" style={{ background: "#f8faf8", padding: "16px", borderRadius: "14px" }}>
                            <div>
                              <strong>{s.email}</strong> &mdash; <small>{s.matricNumber}</small>
                              <div style={{ fontSize: "12px", color: "#4e676e", margin: "6px 0" }}>
                                Total Daily Entries: <strong>{sEntries.length}</strong> &bull; Weekly Sign-offs:{" "}
                                <strong>{sSignOffs.length}</strong>
                              </div>
                              <div className="chips">
                                <span>Dept: {s.department}</span>
                                <span style={{ color: "#1f5844", background: "#dbeef1" }}>
                                  Placement: Lagoon Systems (Ikeja)
                                </span>
                              </div>
                            </div>

                            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                              <button
                                className="button dark"
                                style={{ minHeight: "36px", fontSize: "12px" }}
                                onClick={() => {
                                  alert(
                                    `Student Logbook View for ${s.email}:\n\n` +
                                      sEntries
                                        .map((e) => `[${e.date}] (v${e.version}, ${e.status}): ${e.summary} | Skills: ${e.skills}`)
                                        .join("\n\n")
                                  );
                                }}
                              >
                                View Entries ({sEntries.length})
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  {/* Final Report & End of IT Sign-off */}
                  <section className="panel">
                    <span className="eyebrow">FINAL REPORT SIGN-OFF</span>
                    <h2>Institutional Report Assessment</h2>
                    <p style={{ fontSize: "13px", color: "#4f656b" }}>
                      Institutional reviewers provide the official university assessment upon student completion of industrial training.
                    </p>

                    <div style={{ marginTop: "16px" }}>
                      <label style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "6px" }}>
                        Reviewer Academic Remarks &amp; Grade Recommendation:
                      </label>
                      <textarea
                        rows={4}
                        placeholder="The student's logbook demonstrates rigorous practical experience in distributed systems, networking, and IT security. All weekly reviews confirmed..."
                        value={reviewerComment}
                        onChange={(e) => setReviewerComment(e.target.value)}
                        style={{
                          width: "100%",
                          padding: "10px",
                          borderRadius: "8px",
                          border: "1px solid #b5c7cb",
                          fontSize: "13px",
                        }}
                      />

                      <div style={{ display: "flex", gap: "10px", marginTop: "14px", alignItems: "center" }}>
                        <button
                          type="button"
                          className={`button ${finalReportApproved ? "outline" : "dark"}`}
                          onClick={() => {
                            setFinalReportApproved(true);
                            setFeedback({
                              type: "success",
                              msg: "Institutional final report signed and approved for Amara Okafor.",
                            });
                          }}
                        >
                          {finalReportApproved ? "Sign-off Recorded" : "Approve Final Report Sign-off"}
                        </button>
                      </div>

                      <div
                        style={{
                          background: "#eaf1f2",
                          padding: "12px",
                          borderRadius: "10px",
                          marginTop: "16px",
                          fontSize: "11px",
                          color: "#465f65",
                        }}
                      >
                        <strong>Compliance Note:</strong> Institution reviewers evaluate academic compliance and university reporting. Workplace attendance confirmation and daily task verification are the exclusive responsibility of workplace supervisors.
                      </div>
                    </div>
                  </section>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: SUPERVISORY VISITS */}
          {currentTab === "visits" && (
            <div className="content-grid">
              <section className="panel">
                <span className="eyebrow">RECORDED VISITS</span>
                <h2>Institution Supervisory Visits ({orgVisits.length})</h2>
                <p style={{ fontSize: "13px", color: "#4f656b" }}>
                  Visiting officers physically inspect training facilities, evaluate work conditions, and log authentic visit records with observations.
                </p>

                <div className="record-list" style={{ marginTop: "18px" }}>
                  {orgVisits.map((v) => (
                    <div key={v.id} className="record" style={{ background: "#f8faf8", padding: "16px", borderRadius: "14px" }}>
                      <div>
                        <strong>{v.establishmentName}</strong> &mdash; <small>{v.visitDate}</small>
                        <p style={{ margin: "4px 0", color: "#314950", fontSize: "13px" }}>
                          Student: <strong>{v.studentEmail}</strong>
                        </p>
                        <p style={{ margin: "4px 0", color: "#546a70", fontSize: "12px" }}>
                          Observations: <em>&ldquo;{v.observations}&rdquo;</em>
                        </p>
                        {v.recommendations && (
                          <p style={{ margin: "4px 0", color: "#546a70", fontSize: "12px" }}>
                            Recommendations: <em>&ldquo;{v.recommendations}&rdquo;</em>
                          </p>
                        )}
                        <small style={{ color: "#226475" }}>
                          Signed by {v.officerName} ({v.officerEmail}) on {v.signedAt.slice(0, 10)}
                        </small>
                      </div>
                    </div>
                  ))}
                  {orgVisits.length === 0 && <p className="hint">No supervisory visit records logged yet.</p>}
                </div>
              </section>

              {/* Log Visit Form */}
              <section className="panel">
                <span className="eyebrow">NEW SUPERVISORY RECORD</span>
                <h2>Log Institutional Visit</h2>
                {isExpired ? (
                  <div className="hint" style={{ background: "#f8dddd", color: "#661818" }}>
                    Institution entitlement expired. Visit recording is locked until renewal.
                  </div>
                ) : (
                  <form onSubmit={handleRecordVisit} className="form-block">
                    <label>
                      Student Email:
                      <select
                        value={visitStudent}
                        onChange={(e) => setVisitStudent(e.target.value)}
                      >
                        {orgRoster.map((r) => (
                          <option key={r.email} value={r.email}>
                            {r.matricNumber} - {r.email}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label>
                      Training Establishment:
                      <input
                        type="text"
                        value={visitEstablishment}
                        onChange={(e) => setVisitEstablishment(e.target.value)}
                        required
                      />
                    </label>

                    <label>
                      Branch / Training Site Address:
                      <input
                        type="text"
                        value={visitBranch}
                        onChange={(e) => setVisitBranch(e.target.value)}
                        required
                      />
                    </label>

                    <label>
                      Visit Date:
                      <input
                        type="date"
                        value={visitDate}
                        onChange={(e) => setVisitDate(e.target.value)}
                        required
                      />
                    </label>

                    <label>
                      Observations (Working Conditions, Technical Exposure):
                      <textarea
                        rows={3}
                        placeholder="Student is engaged in software deployment and containerization..."
                        value={visitObs}
                        onChange={(e) => setVisitObs(e.target.value)}
                        required
                      />
                    </label>

                    <label>
                      Recommendations:
                      <textarea
                        rows={2}
                        placeholder="Provide exposure to security vulnerability assessment..."
                        value={visitRec}
                        onChange={(e) => setVisitRec(e.target.value)}
                      />
                    </label>

                    <button type="submit" className="button dark" style={{ width: "100%", marginTop: "10px" }}>
                      Sign &amp; Record Visit
                    </button>
                  </form>
                )}
              </section>
            </div>
          )}

          {/* TAB 6: ANNOUNCEMENTS */}
          {currentTab === "announcements" && (
            <div className="content-grid">
              <section className="panel">
                <span className="eyebrow">PUBLISHED NOTICES</span>
                <h2>Institution Announcements ({orgAnnouncements.length})</h2>
                <p style={{ fontSize: "13px", color: "#4f656b" }}>
                  Notices broadcast to students. Students see sender as <strong>{activeOrg.name}</strong>; internal audit logs the staff author.
                </p>

                <div className="record-list" style={{ marginTop: "18px" }}>
                  {orgAnnouncements.map((a) => (
                    <article key={a.id} className="record" style={{ background: "#f8faf8", padding: "16px", borderRadius: "14px" }}>
                      <div>
                        <strong>{a.title}</strong>
                        <p style={{ margin: "6px 0", color: "#364d53", fontSize: "13px", lineHeight: "1.5" }}>
                          {a.body}
                        </p>
                        <small style={{ color: "#2d5e68" }}>
                          Published on {a.publishedAt.slice(0, 10)} &bull; Scope:{" "}
                          {a.targetDepartment ? a.targetDepartment : "All Departments"} &bull; Internal Author:{" "}
                          <code>{a.authorEmail}</code>
                        </small>
                      </div>
                    </article>
                  ))}
                  {orgAnnouncements.length === 0 && <p className="hint">No announcements posted yet.</p>}
                </div>
              </section>

              {/* Announcement Posting Form */}
              <section className="panel">
                <span className="eyebrow">BROADCAST NOTICE</span>
                <h2>Post Announcement</h2>
                <form onSubmit={handlePostAnnouncement} className="form-block">
                  <label>
                    Notice Title:
                    <input
                      type="text"
                      placeholder="e.g. Mandatory Mid-Term Logbook Review"
                      value={annTitle}
                      onChange={(e) => setAnnTitle(e.target.value)}
                      required
                    />
                  </label>

                  <label>
                    Notice Body:
                    <textarea
                      rows={5}
                      placeholder="Please note that all students must have their logbooks signed by..."
                      value={annBody}
                      onChange={(e) => setAnnBody(e.target.value)}
                      required
                    />
                  </label>

                  <label>
                    Target Audience / Department:
                    <select value={annDept} onChange={(e) => setAnnDept(e.target.value)}>
                      <option value="">All Students (Institution-Wide)</option>
                      {activeOrg.departments.map((d) => (
                        <option key={d} value={d}>
                          {d} Only
                        </option>
                      ))}
                    </select>
                  </label>

                  <button type="submit" className="button dark" style={{ width: "100%", marginTop: "10px" }}>
                    Publish Announcement
                  </button>
                </form>
              </section>
            </div>
          )}

          {/* TAB 7: TEMPLATES */}
          {currentTab === "templates" && (
            <div className="dash-grid">
              <section className="panel">
                <span className="eyebrow">LOGBOOK TEMPLATE</span>
                <h2>Caritas Standard &amp; Custom Layouts</h2>
                <p style={{ fontSize: "13px", color: "#4f656b" }}>
                  {isOwner
                    ? "Preview approved templates and publish official standards for student logbook generation. Publishing is strictly restricted to Institution Owners."
                    : "Template Editors can draft and preview custom blank forms. Publishing approved templates requires Institution Owner sign-off."}
                </p>

                <div className="record-list" style={{ marginTop: "18px" }}>
                  {orgTemplates.map((tmpl) => (
                    <div key={tmpl.id} className="record" style={{ background: "#f8faf8", padding: "16px", borderRadius: "14px" }}>
                      <div>
                        <strong>
                          Caritas University SIWES Logbook (v{tmpl.version})
                        </strong>
                        <p style={{ margin: "4px 0", color: "#546a70", fontSize: "12px" }}>
                          Sections: Student Particulars, Weekly Entries &amp; Sign-offs, Supervisor Questions, Supervisory Visits, ITF Certification.
                        </p>
                        <small>
                          Status:{" "}
                          <span className={`badge ${tmpl.status === "published" ? "success" : "waiting"}`}>
                            {tmpl.status}
                          </span>
                          {tmpl.publishedAt && ` on ${tmpl.publishedAt.slice(0, 10)}`}
                        </small>
                      </div>

                      <div>
                        {isOwner && tmpl.status === "draft" && (
                          <button
                            className="button dark"
                            style={{ minHeight: "36px" }}
                            onClick={() => handlePublishTemplate(tmpl.id)}
                          >
                            Publish Approved Version
                          </button>
                        )}
                        {tmpl.status === "published" && (
                          <span style={{ fontSize: "12px", color: "#24664a", fontWeight: 700 }}>
                            &check; Active Standard
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Template Editor / Draft */}
              <section className="panel">
                <span className="eyebrow">TEMPLATE DRAFTING</span>
                <h2>{isOwner ? "Update Custom Form Draft" : "Draft Blank Form"}</h2>

                <div className="form-block">
                  <label>
                    Template Title:
                    <input
                      type="text"
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                    />
                  </label>

                  <div style={{ fontSize: "12px", color: "#4f656b" }}>
                    Standard Sections:
                    <ul style={{ paddingLeft: "20px", marginTop: "6px" }}>
                      <li>Student Particulars &amp; Photo</li>
                      <li>Training Establishment &amp; Branch Info</li>
                      <li>Dated Daily Entries (Up to 800 chars)</li>
                      <li>Weekly Supervisor Comments &amp; Remarks</li>
                      <li>Institutional Visits &amp; Officer Assessments</li>
                    </ul>
                  </div>

                  <button
                    type="button"
                    className="button outline"
                    style={{ width: "100%", marginTop: "10px" }}
                    onClick={handleDraftTemplate}
                  >
                    Save Draft Template
                  </button>

                  {!isOwner && (
                    <div className="hint" style={{ marginTop: "12px" }}>
                      Publishing approved templates requires final commit by the Institution Owner.
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}

          {/* TAB 8: BILLING & RENEWAL (OPAY SIMULATION) */}
          {currentTab === "billing" && (
            <div className="content-grid">
              <section className="panel">
                <span className="eyebrow">INSTITUTION ENTITLEMENT</span>
                <h2>OPay Subscription Status</h2>
                <p style={{ fontSize: "13px", color: "#4f656b" }}>
                  Institutional access is funded through an annual 365-day access entitlement, integrated via OPay checkout.
                </p>

                <div
                  style={{
                    background: isExpired ? "#fce8e8" : "#e3f3ec",
                    border: `1px solid ${isExpired ? "#e0a3a3" : "#a8d6bf"}`,
                    borderRadius: "16px",
                    padding: "20px",
                    marginTop: "18px",
                  }}
                >
                  <div style={{ fontSize: "11px", letterSpacing: "0.14em", fontWeight: 800, color: isExpired ? "#881a1a" : "#1c5f3b" }}>
                    ENTITLEMENT STATUS
                  </div>
                  <strong style={{ fontSize: "28px", display: "block", marginTop: "6px", color: isExpired ? "#7a1a1a" : "#185a36" }}>
                    {entitlement?.status === "active" ? "ACTIVE ACCESS (365 DAYS)" : "EXPIRED ACCESS"}
                  </strong>
                  <div style={{ fontSize: "13px", marginTop: "6px", color: isExpired ? "#7a1a1a" : "#286043" }}>
                    {entitlement?.status === "active"
                      ? `Valid through ${entitlement.expiresAt?.slice(0, 10)}. Includes full academic oversight, roster loading, and logbook document certification.`
                      : `Expired on ${entitlement?.expiresAt?.slice(0, 10)}. Academic review and export features are locked until renewal.`}
                  </div>
                </div>

                <div className="data-list" style={{ marginTop: "20px" }}>
                  <div>
                    <span>Payment Gateway Provider</span>
                    <strong>OPay checkout simulation</strong>
                  </div>
                  <div>
                    <span>Annual Licensing Fee</span>
                    <strong>&#8358;250,000.00 / year</strong>
                  </div>
                  <div>
                    <span>Entitlement Scope</span>
                    <strong>Whole Institution ({activeOrg.name})</strong>
                  </div>
                </div>
              </section>

              {/* OPay Renewal Action */}
              <section className="panel">
                <span className="eyebrow">OPAY CHECKOUT SIMULATION</span>
                <h2>Renew Annual Entitlement</h2>
                <p style={{ fontSize: "13px", color: "#4f656b" }}>
                  Clicking below simulates a confirmed OPay bank transfer checkout callback, immediately updating the institution entitlement for 365 days.
                </p>

                <div style={{ marginTop: "24px" }}>
                  <button
                    type="button"
                    className="button dark"
                    style={{ width: "100%", minHeight: "48px", fontSize: "14px" }}
                    onClick={handleRenewEntitlement}
                  >
                    Simulate OPay Renewal (&#8358;250,000)
                  </button>

                  <div className="hint" style={{ marginTop: "16px" }}>
                    This phase refines the browser-local prototype. Real bank transfer webhook handling will integrate with the configured production OPay keys.
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* TAB 9: TRANSFER OWNERSHIP (OWNER ONLY) */}
          {currentTab === "transfer" && isOwner && (
            <div className="dash-grid">
              <section className="panel" style={{ maxWidth: "600px" }}>
                <span className="eyebrow" style={{ color: "#7a1a1a" }}>OWNERSHIP TRANSFER</span>
                <h2>Transfer Institution Ownership</h2>
                <p style={{ fontSize: "13px", color: "#4f656b" }}>
                  Ownership transfer requires an authenticated flow to a new eligible university contact email. This atomically reassigns institution authority.
                </p>

                <form onSubmit={handleTransferOwnership} className="form-block" style={{ marginTop: "18px" }}>
                  <label>
                    New Owner Email:
                    <input
                      type="email"
                      placeholder="incoming.dean@caritas.edu.ng"
                      value={transferEmail}
                      onChange={(e) => setTransferEmail(e.target.value)}
                      required
                    />
                  </label>

                  <label style={{ flexDirection: "row", alignItems: "center", gap: "10px", marginTop: "8px" }}>
                    <input
                      type="checkbox"
                      checked={transferRetain}
                      onChange={(e) => setTransferRetain(e.target.checked)}
                      style={{ width: "18px", height: "18px" }}
                    />
                    <span>Retain current owner as Academic Reviewer staff</span>
                  </label>

                  <button
                    type="submit"
                    className="button outline"
                    style={{ color: "#8a2020", borderColor: "#ad5f5f", marginTop: "16px", width: "100%" }}
                  >
                    Transfer Primary Ownership
                  </button>
                </form>
              </section>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
