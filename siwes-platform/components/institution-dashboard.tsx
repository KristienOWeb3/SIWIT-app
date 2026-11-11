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
  resendStudentInvitation,
  correctRosterStudentIdentity,
  inviteInstitutionStaff,
  removeInstitutionStaff,
  submitInstitutionalReview,
  postInstitutionAnnouncement,
  recordInstitutionVisit,
  draftInstitutionTemplate,
  publishInstitutionTemplate,
  assignInstitutionTemplate,
  renewInstitutionEntitlement,
  transferOwnership,
  addInstitutionDepartment,
  type StudentRosterRecord,
  type StudentIdentityCorrection,
  type InstitutionalReviewRecord,
} from "@/lib/account-contract";
import { loadSession, getUserMemberships, type ResolvedMembership } from "@/lib/demo-auth";
import { initialDemoState } from "@/lib/demo";
import LogbookDocument from "../app/logbook-document";
import type { TemplateDefinition } from "@/lib/template-registry";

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
  const [activeSessionEmail, setActiveSessionEmail] = useState("");
  const [activeOrgId, setActiveOrgId] = useState("");
  const [currentTab, setCurrentTab] = useState<InstitutionTab>("overview");
  const [feedback, setFeedback] = useState<{ type: "success" | "error" | "info"; msg: string } | null>(null);

  // Form states
  // Staff invite
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [inviteRole, setInviteRole] = useState<RolePreset>("reviewer");
  const [inviteDept, setInviteDept] = useState("Computer Engineering");

  // Roster student addition
  const [studentFullName, setStudentFullName] = useState("");
  const [studentEmail, setStudentEmail] = useState("");
  const [studentMatric, setStudentMatric] = useState("");
  const [studentDept, setStudentDept] = useState("Computer Engineering");
  const [studentSession, setStudentSession] = useState("2026/2027");
  const [studentCourse, setStudentCourse] = useState("");

  // Student Identity Correction Modal
  const [correctionStudent, setCorrectionStudent] = useState<StudentRosterRecord | null>(null);
  const [editFullName, setEditFullName] = useState("");
  const [editMatric, setEditMatric] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editCourse, setEditCourse] = useState("");
  const [editReason, setEditReason] = useState("");
  const [correctionError, setCorrectionError] = useState("");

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
  const [previewingTemplate, setPreviewingTemplate] = useState<TemplateDefinition | null>(null);

  // Ownership transfer
  const [transferEmail, setTransferEmail] = useState("");
  const [transferRetain, setTransferRetain] = useState(true);

  // Academic reviewer institutional review state
  const [selectedReviewStudentEmail, setSelectedReviewStudentEmail] = useState<string>("");
  const [reviewDecision, setReviewDecision] = useState<"approved" | "needs_changes">("approved");
  const [reviewRemarks, setReviewRemarks] = useState("");
  const [reviewPeriod, setReviewPeriod] = useState("Final Institutional Assessment");
  const [reviewError, setReviewError] = useState("");
  const [reviewerComment, setReviewerComment] = useState("");
  const [finalReportApproved, setFinalReportApproved] = useState(false);

  useEffect(() => {
    const loaded = loadContractState();
    setContractState(loaded);
    const session = loadSession();
    if (session?.email) {
      setActiveSessionEmail(session.email);
      if (session.orgId) {
        setActiveOrgId(session.orgId);
      }
    }
  }, []);

  const userMemberships = useMemo(() => {
    const currentEmail = activeSessionEmail || activePersonaEmail;
    if (!contractState) return [];
    return getUserMemberships(currentEmail, contractState).filter(
      (m) => m.organizationType === "institution"
    );
  }, [activeSessionEmail, activePersonaEmail, contractState]);

  const persona: StaffPersona = useMemo(() => {
    const currentEmail = activeSessionEmail || activePersonaEmail;
    if (userMemberships.length > 0) {
      const mem = activeOrgId
        ? userMemberships.find((m) => m.organizationId === activeOrgId) ?? userMemberships[0]
        : userMemberships[0];
      return {
        email: currentEmail,
        name: mem.roleLabel ? `${mem.roleLabel} (${currentEmail})` : currentEmail,
        role: mem.role,
        label: `${mem.organizationName} (${ROLE_LABELS[mem.role] ?? mem.role})`,
        orgId: mem.organizationId,
        department: typeof mem.scope?.department === "string" ? mem.scope.department : undefined,
      };
    }

    return (
      INSTITUTION_PERSONAS.find((p) => p.email.toLowerCase() === activePersonaEmail.toLowerCase()) ??
      INSTITUTION_PERSONAS[0]
    );
  }, [activeSessionEmail, activePersonaEmail, activeOrgId, userMemberships]);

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

  const pendingStaffInvitations = (contractState.invitations ?? []).filter(
    (i) => i.organizationId === activeOrg.id && i.status === "pending"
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

  const orgTemplates = contractState.templates.filter(
    (t) => t.institutionId === activeOrg.id || t.id === activeOrg.assignedTemplateId
  );

  const departmentStudents = orgRoster.filter((r) => {
    if (isOwner) return true;
    if (persona.department) return r.department.toLowerCase() === persona.department.toLowerCase();
    return true;
  });

  const currentReviewStudentEmail =
    selectedReviewStudentEmail || departmentStudents[0]?.email || "";
  const currentReviewStudent = departmentStudents.find(
    (s) => s.email.toLowerCase() === currentReviewStudentEmail.toLowerCase()
  ) ?? departmentStudents[0];
  const isSelfReview =
    Boolean(currentReviewStudentEmail) &&
    persona.email.trim().toLowerCase() === currentReviewStudentEmail.trim().toLowerCase();
  const currentStudentReviews = (contractState.institutionalReviews ?? []).filter(
    (r) =>
      r.institutionId === activeOrg.id &&
      r.studentEmail.toLowerCase() === currentReviewStudentEmail.toLowerCase()
  );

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

  const handleRevokeInvitation = (invId: string) => {
    if (!contractState || !activeOrg) return;
    const nextState: AccountContractState = {
      ...contractState,
      invitations: contractState.invitations.map((i) =>
        i.id === invId ? { ...i, status: "revoked" as const } : i
      ),
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail: persona.email,
          action: "REVOKE_STAFF_INVITATION",
          details: { invitationId: invId, orgId: activeOrg.id },
          timestamp: new Date().toISOString(),
        },
        ...contractState.auditLogs,
      ],
    };
    setContractState(nextState);
    saveContractState(nextState);
    setFeedback({ type: "info", msg: "Staff invitation revoked." });
  };

  const handleAddStudent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contractState || !activeOrg) return;
    if (!studentFullName.trim() || !studentEmail.trim() || !studentMatric.trim()) {
      setFeedback({ type: "error", msg: "Full name, email, and registration number are required." });
      return;
    }

    const res = addRosterStudent(
      persona.email,
      activeOrg.id,
      {
        fullName: studentFullName.trim(),
        email: studentEmail.trim(),
        matricNumber: studentMatric.trim(),
        department: studentDept.trim(),
        session: studentSession.trim(),
        course: studentCourse.trim() || undefined,
      },
      contractState
    );

    if (res.ok) {
      setContractState(res.state);
      saveContractState(res.state);
      setStudentFullName("");
      setStudentEmail("");
      setStudentMatric("");
      setStudentCourse("");
      setFeedback({
        type: "success",
        msg: `Added student ${studentFullName.trim()} (${studentMatric.trim().toUpperCase()}) to roster. Invitation sent.`,
      });
    } else {
      setFeedback({ type: "error", msg: res.error ?? "Failed to add student to roster." });
    }
  };

  const handleResendInvitation = (recordId: string) => {
    if (!contractState || !activeOrg) return;
    const res = resendStudentInvitation(persona.email, activeOrg.id, recordId, contractState);
    if (res.ok) {
      setContractState(res.state);
      saveContractState(res.state);
      setFeedback({
        type: "success",
        msg: "Student invitation resent successfully.",
      });
    } else {
      setFeedback({ type: "error", msg: res.error ?? "Failed to resend invitation." });
    }
  };

  const handleOpenCorrection = (student: StudentRosterRecord) => {
    setCorrectionStudent(student);
    setEditFullName(student.fullName ?? "");
    setEditMatric(student.matricNumber ?? "");
    setEditEmail(student.email ?? "");
    setEditCourse(student.course ?? student.department ?? "");
    setEditReason("");
    setCorrectionError("");
  };

  const handleSaveCorrection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contractState || !activeOrg || !correctionStudent) return;
    if (!editReason.trim()) {
      setCorrectionError("A mandatory justification reason is required for identity corrections.");
      return;
    }

    const updates: { fullName?: string; matricNumber?: string; email?: string; course?: string } = {};
    if (editFullName.trim() && editFullName.trim() !== correctionStudent.fullName) {
      updates.fullName = editFullName.trim();
    }
    if (editMatric.trim() && editMatric.trim().toUpperCase() !== correctionStudent.matricNumber) {
      updates.matricNumber = editMatric.trim().toUpperCase();
    }
    if (editEmail.trim() && editEmail.trim().toLowerCase() !== correctionStudent.email.toLowerCase()) {
      updates.email = editEmail.trim().toLowerCase();
    }
    if (editCourse.trim() && editCourse.trim() !== correctionStudent.course) {
      updates.course = editCourse.trim();
    }

    if (Object.keys(updates).length === 0) {
      setCorrectionError("No fields were modified.");
      return;
    }

    const res = correctRosterStudentIdentity(
      persona.email,
      activeOrg.id,
      correctionStudent.id ?? correctionStudent.email,
      updates,
      editReason.trim(),
      contractState
    );

    if (res.ok) {
      setContractState(res.state);
      saveContractState(res.state);
      setFeedback({
        type: "success",
        msg: `Audited identity correction saved for ${correctionStudent.matricNumber}. Reason logged in audit history.`,
      });
      setCorrectionStudent(null);
      setEditReason("");
      setCorrectionError("");
    } else {
      setCorrectionError(res.error ?? "Failed to save identity correction.");
    }
  };

  const handleSubmitReview = (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmail = selectedReviewStudentEmail || currentReviewStudentEmail;
    if (!contractState || !activeOrg || !targetEmail) return;

    if (!reviewRemarks.trim()) {
      setReviewError("Review remarks are mandatory.");
      return;
    }

    if (persona.email.trim().toLowerCase() === targetEmail.trim().toLowerCase()) {
      setReviewError("Self-review is prohibited. An institutional reviewer cannot grade their own student record.");
      return;
    }

    const res = submitInstitutionalReview(
      persona.email,
      activeOrg.id,
      targetEmail,
      reviewPeriod.trim() || "Final Institutional Assessment",
      1,
      reviewDecision,
      reviewRemarks.trim(),
      contractState
    );

    if (res.ok) {
      setContractState(res.state);
      saveContractState(res.state);
      setReviewRemarks("");
      setReviewError("");
      setFeedback({
        type: "success",
        msg: `Institutional review (${reviewDecision.toUpperCase()}) recorded and persisted for ${targetEmail}.`,
      });
    } else {
      setReviewError(res.error ?? "Failed to submit institutional review.");
      setFeedback({ type: "error", msg: res.error ?? "Failed to submit institutional review." });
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

  const handleAssignTemplate = (templateId: string) => {
    const res = assignInstitutionTemplate(persona.email, activeOrg.id, templateId, contractState);
    if (res.ok) {
      setContractState(res.state);
      saveContractState(res.state);
      setFeedback({
        type: "success",
        msg: `Template ${templateId} is now set as the active default for ${activeOrg.name}.`,
      });
    } else {
      setFeedback({ type: "error", msg: res.error ?? "Failed to assign template." });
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
              <div className="stack">
                <section className="panel">
                  <span className="eyebrow">
                    {isOwner ? "INSTITUTION OWNER DELEGATION" : "STAFF ACCESS MANAGER SCOPE"}
                  </span>
                  <h2>Active Institutional Staff ({staffMemberships.length})</h2>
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

                <section className="panel">
                  <span className="eyebrow">PENDING INVITATIONS</span>
                  <h2>Pending Staff Invitations ({pendingStaffInvitations.length})</h2>
                  <p style={{ fontSize: "13px", color: "#4f656b" }}>
                    Staff invited to join the institution who have not yet claimed their account invitation token.
                  </p>

                  <div className="record-list" style={{ marginTop: "16px" }}>
                    {pendingStaffInvitations.map((i) => (
                      <div key={i.id} className="record">
                        <div>
                          <strong>{i.recipientName || i.recipientEmail}</strong>
                          <p style={{ margin: "2px 0", color: "#4d646b", fontSize: "12px" }}>{i.recipientEmail}</p>
                          <small style={{ color: "#2d5e6b" }}>
                            Role: {ROLE_LABELS[i.role] ?? i.role} &bull; Scope: {(i.scope as any)?.department ?? "All Institution"}
                          </small>
                          <div style={{ marginTop: "3px", fontSize: "11px", color: "#72878d" }}>
                            Expires: {i.expiresAt.slice(0, 10)}
                          </div>
                        </div>

                        <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                          <span className="badge waiting">Pending</span>
                          <button
                            className="button outline"
                            style={{ color: "#8a2424", borderColor: "#c29b9b", minHeight: "32px", fontSize: "12px" }}
                            onClick={() => handleRevokeInvitation(i.id)}
                          >
                            Revoke
                          </button>
                        </div>
                      </div>
                    ))}
                    {pendingStaffInvitations.length === 0 && (
                      <p className="hint">No pending staff invitations.</p>
                    )}
                  </div>
                </section>
              </div>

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
                  Students provisioned on the roster claim their account using verified identity data. School managers maintain authoritative student identity.
                </p>

                <div className="record-list" style={{ marginTop: "18px" }}>
                  {orgRoster.map((r) => {
                    const invStatus = r.invitationStatus ?? (r.status === "claimed" ? "claimed" : "sent");
                    return (
                      <div key={r.id || r.email} className="record" style={{ flexDirection: "column", alignItems: "stretch", gap: "10px" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px", flexWrap: "wrap" }}>
                          <div>
                            <strong style={{ fontSize: "15px" }}>{r.fullName || r.matricNumber}</strong>
                            <p style={{ margin: "2px 0", color: "#364e54", fontSize: "13px" }}>
                              <strong>{r.matricNumber}</strong> &bull; {r.email}
                            </p>
                            <p style={{ margin: "2px 0", color: "#546a70", fontSize: "12px" }}>
                              Dept: {r.department} {r.course && `(${r.course})`} &bull; Session: {r.session}
                            </p>
                            <div style={{ display: "flex", gap: "6px", marginTop: "6px", alignItems: "center", flexWrap: "wrap" }}>
                              <span
                                className={`badge ${r.status === "claimed" ? "success" : r.status === "eligible" ? "waiting" : "alert"}`}
                              >
                                {r.status}
                              </span>
                              <span
                                className={`badge ${invStatus === "claimed" ? "success" : invStatus === "failed" ? "alert" : "neutral"}`}
                              >
                                Invitation: {invStatus}
                              </span>
                              {r.corrections && r.corrections.length > 0 && (
                                <span className="badge neutral" title={`${r.corrections.length} audited correction(s)`}>
                                  {r.corrections.length} correction(s)
                                </span>
                              )}
                            </div>
                          </div>

                          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", justifyContent: "flex-end" }}>
                            <button
                              type="button"
                              className="button outline"
                              style={{ minHeight: "32px", fontSize: "12px", padding: "6px 10px" }}
                              onClick={() => handleOpenCorrection(r)}
                            >
                              Correct Identity
                            </button>

                            {r.status === "eligible" && (
                              <button
                                type="button"
                                className="button outline"
                                style={{ minHeight: "32px", fontSize: "12px", padding: "6px 10px" }}
                                onClick={() => handleResendInvitation(r.id || r.email)}
                              >
                                Resend Invite
                              </button>
                            )}

                            {r.status !== "deactivated" && (
                              <button
                                type="button"
                                className="button outline"
                                style={{ color: "#8a2424", borderColor: "#c29b9b", minHeight: "32px", fontSize: "12px", padding: "6px 10px" }}
                                onClick={() => handleDeactivateStudent(r.email)}
                              >
                                Deactivate
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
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
                      Student Full Name:
                      <input
                        type="text"
                        placeholder="e.g. Amara Okafor"
                        value={studentFullName}
                        onChange={(e) => setStudentFullName(e.target.value)}
                        required
                      />
                    </label>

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
                      Course of Study:
                      <input
                        type="text"
                        placeholder="e.g. B.Eng Computer Engineering"
                        value={studentCourse}
                        onChange={(e) => setStudentCourse(e.target.value)}
                      />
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
                      Showing students scoped to {persona.department ?? "all departments"}. Reviewers evaluate progress, handle concerns, and submit institutional reviews.
                    </p>

                    <div className="record-list" style={{ marginTop: "18px" }}>
                      {departmentStudents.map((s) => {
                        const sEntries = contractState.dailyEntries.filter(
                          (e) => e.studentEmail.toLowerCase() === s.email.toLowerCase()
                        );
                        const sSignOffs = contractState.signOffs.filter(
                          (so) => so.studentEmail.toLowerCase() === s.email.toLowerCase()
                        );
                        const isSelected = (currentReviewStudentEmail || "").toLowerCase() === s.email.toLowerCase();

                        return (
                          <div
                            key={s.email}
                            className="record"
                            style={{
                              background: isSelected ? "#eef6f6" : "#f8faf8",
                              border: isSelected ? "2px solid #28646b" : "1px solid #e2ebe8",
                              padding: "16px",
                              borderRadius: "14px",
                              cursor: "pointer",
                            }}
                            onClick={() => setSelectedReviewStudentEmail(s.email)}
                          >
                            <div>
                              <strong>{s.fullName || s.matricNumber}</strong> &mdash; <small>{s.matricNumber}</small>
                              <p style={{ margin: "2px 0", color: "#3e565c", fontSize: "12px" }}>{s.email}</p>
                              <div style={{ fontSize: "12px", color: "#4e676e", margin: "6px 0" }}>
                                Total Daily Entries: <strong>{sEntries.length}</strong> &bull; Weekly Sign-offs:{" "}
                                <strong>{sSignOffs.length}</strong>
                              </div>
                              <div className="chips">
                                <span>Dept: {s.department}</span>
                                {s.course && <span>{s.course}</span>}
                              </div>
                            </div>

                            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                              <button
                                type="button"
                                className="button outline"
                                style={{ minHeight: "32px", fontSize: "12px" }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  alert(
                                    `Student Logbook View for ${s.fullName || s.email} (${s.matricNumber}):\n\n` +
                                      (sEntries.length === 0
                                        ? "No daily entries recorded yet."
                                        : sEntries
                                            .map((entry) => `[${entry.date}] (v${entry.version}, ${entry.status}): ${entry.summary} | Skills: ${entry.skills}`)
                                            .join("\n\n"))
                                  );
                                }}
                              >
                                View Entries ({sEntries.length})
                              </button>
                            </div>
                          </div>
                        );
                      })}
                      {departmentStudents.length === 0 && (
                        <p className="hint">No students registered in this academic scope.</p>
                      )}
                    </div>
                  </section>

                  {/* Institutional Review Sign-Off & Form */}
                  <section className="panel">
                    <span className="eyebrow">INSTITUTIONAL ASSESSMENT</span>
                    <h2>Submit Academic Review</h2>
                    <p style={{ fontSize: "13px", color: "#4f656b" }}>
                      Institutional reviewers evaluate academic rigor and university reporting. Self-review is strictly prohibited.
                    </p>

                    {reviewError && (
                      <div className="notice alert" style={{ marginTop: "14px" }}>
                        <span>{reviewError}</span>
                      </div>
                    )}

                    {isSelfReview && (
                      <div className="notice alert" style={{ marginTop: "14px" }}>
                        Self-review is prohibited. An institutional reviewer cannot grade their own student record.
                      </div>
                    )}

                    <form onSubmit={handleSubmitReview} className="form-block" style={{ marginTop: "16px" }}>
                      <label>
                        Selected Student:
                        <select
                          value={currentReviewStudentEmail}
                          onChange={(e) => setSelectedReviewStudentEmail(e.target.value)}
                        >
                          {departmentStudents.map((s) => (
                            <option key={s.email} value={s.email}>
                              {s.fullName ? `${s.fullName} (${s.matricNumber})` : s.email}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label>
                        Review Period / Scope:
                        <input
                          type="text"
                          value={reviewPeriod}
                          onChange={(e) => setReviewPeriod(e.target.value)}
                          placeholder="e.g. Final Institutional Assessment"
                          required
                        />
                      </label>

                      <label>
                        Review Decision:
                        <select
                          value={reviewDecision}
                          onChange={(e) => setReviewDecision(e.target.value as "approved" | "needs_changes")}
                        >
                          <option value="approved">Approved &mdash; Satisfactory Technical Performance</option>
                          <option value="needs_changes">Needs Changes &mdash; Deficiencies Noted</option>
                        </select>
                      </label>

                      <label>
                        Reviewer Academic Remarks &amp; Grade Evaluation:
                        <textarea
                          rows={4}
                          placeholder="The student's logbook demonstrates rigorous practical experience in distributed systems, networking, and IT security. All weekly reviews confirmed..."
                          value={reviewRemarks}
                          onChange={(e) => setReviewRemarks(e.target.value)}
                          required
                        />
                      </label>

                      <button
                        type="submit"
                        className="button dark"
                        disabled={isSelfReview || !currentReviewStudentEmail}
                        style={{ marginTop: "8px" }}
                      >
                        Submit Institutional Review
                      </button>
                    </form>

                    {/* Previous Institutional Reviews */}
                    <div style={{ marginTop: "24px", paddingTop: "18px", borderTop: "1px solid #dfe9e7" }}>
                      <span className="eyebrow">PERSISTENT REVIEWS ({currentStudentReviews.length})</span>
                      <div className="record-list" style={{ marginTop: "12px" }}>
                        {currentStudentReviews.map((rev) => (
                          <div key={rev.id} className="record" style={{ background: "#f8fbf9", padding: "12px" }}>
                            <div>
                              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                <strong>{rev.period}</strong>
                                <span className={`badge ${rev.decision === "approved" ? "success" : "alert"}`}>
                                  {rev.decision.toUpperCase()}
                                </span>
                              </div>
                              <p style={{ margin: "4px 0", color: "#364e54", fontSize: "13px" }}>
                                <em>&ldquo;{rev.remarks}&rdquo;</em>
                              </p>
                              <small style={{ color: "#2d5e68" }}>
                                Evaluated by {rev.reviewerName} ({rev.reviewerEmail}) on {rev.reviewedAt.slice(0, 10)}
                              </small>
                            </div>
                          </div>
                        ))}
                        {currentStudentReviews.length === 0 && (
                          <p className="hint">No institutional reviews recorded for this student yet.</p>
                        )}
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
                <h2>{activeOrg.name} Standard &amp; Custom Layouts</h2>
                <p style={{ fontSize: "13px", color: "#4f656b" }}>
                  {isOwner
                    ? "Preview approved templates, publish official standards, and assign the active default logbook for student logbook generation."
                    : "Template Editors can draft and preview custom blank forms. Publishing approved templates requires Institution Owner sign-off."}
                </p>

                <div className="record-list" style={{ marginTop: "18px" }}>
                  {orgTemplates.map((tmpl) => (
                    <div key={tmpl.id} className="record" style={{ background: "#f8faf8", padding: "16px", borderRadius: "14px" }}>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                          <strong>
                            {tmpl.name || "SIWES Logbook"} (v{tmpl.version})
                          </strong>
                          {tmpl.id === activeOrg.assignedTemplateId && (
                            <span className="badge success" style={{ fontSize: "11px" }}>
                              ★ Assigned Default
                            </span>
                          )}
                        </div>
                        <p style={{ margin: "4px 0", color: "#546a70", fontSize: "12px" }}>
                          Renderer: <code>{tmpl.rendererKey}</code> &bull; Sections: {tmpl.sections ? tmpl.sections.map((s) => s.title || s.id).join(", ") : "Student Particulars, Weekly Entries, Supervisor Questions, Supervisory Visits, ITF Certification"}
                        </p>
                        <small>
                          Status:{" "}
                          <span className={`badge ${tmpl.status === "published" ? "success" : "waiting"}`}>
                            {tmpl.status}
                          </span>
                          {" "}Approval:{" "}
                          <span className="badge info">
                            {tmpl.approvalStatus || "school_approved"}
                          </span>
                          {tmpl.publishedAt && ` &bull; Published on ${tmpl.publishedAt.slice(0, 10)}`}
                        </small>
                      </div>

                      <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="button outline"
                          style={{ minHeight: "36px" }}
                          onClick={() => setPreviewingTemplate(tmpl as TemplateDefinition)}
                        >
                          Preview Blank
                        </button>
                        {isOwner && tmpl.status === "draft" && (
                          <button
                            type="button"
                            className="button dark"
                            style={{ minHeight: "36px" }}
                            onClick={() => handlePublishTemplate(tmpl.id)}
                          >
                            Publish Approved Version
                          </button>
                        )}
                        {isOwner && tmpl.status === "published" && tmpl.id !== activeOrg.assignedTemplateId && (
                          <button
                            type="button"
                            className="button dark"
                            style={{ minHeight: "36px" }}
                            onClick={() => handleAssignTemplate(tmpl.id)}
                          >
                            Set as Default
                          </button>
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
                      <li>Dated Daily Entries (Up to 500 chars)</li>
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

          {/* Identity Correction Modal */}
          {correctionStudent && (
            <div
              style={{
                position: "fixed",
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                background: "rgba(0, 0, 0, 0.55)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                zIndex: 1000,
                padding: "20px",
              }}
            >
              <div
                style={{
                  background: "#fff",
                  borderRadius: "16px",
                  maxWidth: "620px",
                  width: "100%",
                  maxHeight: "90vh",
                  overflowY: "auto",
                  padding: "28px",
                  boxShadow: "0 20px 40px rgba(0,0,0,0.2)",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
                  <div>
                    <span className="eyebrow" style={{ color: "#2d5e68" }}>AUDITED CORRECTION</span>
                    <h2 style={{ margin: "4px 0 0", fontSize: "20px" }}>Correct Student Identity</h2>
                  </div>
                  <button
                    onClick={() => setCorrectionStudent(null)}
                    style={{
                      background: "transparent",
                      border: 0,
                      fontSize: "24px",
                      cursor: "pointer",
                      color: "#6b7c82",
                    }}
                    aria-label="Close modal"
                  >
                    &times;
                  </button>
                </div>

                <p style={{ fontSize: "13px", color: "#546a70", marginBottom: "18px" }}>
                  Updating student identity attributes generates an immutable audit record. The student's official matriculation number, name, and email will be updated across institutional records.
                </p>

                {correctionError && (
                  <div className="notice alert" style={{ marginBottom: "16px" }}>
                    <span>{correctionError}</span>
                  </div>
                )}

                <form onSubmit={handleSaveCorrection} className="form-block">
                  <label>
                    Full Name:
                    <input
                      type="text"
                      value={editFullName}
                      onChange={(e) => setEditFullName(e.target.value)}
                      required
                    />
                  </label>

                  <label>
                    Registration / Matric Number:
                    <input
                      type="text"
                      value={editMatric}
                      onChange={(e) => setEditMatric(e.target.value)}
                      required
                    />
                  </label>

                  <label>
                    Student Institutional Email:
                    <input
                      type="email"
                      value={editEmail}
                      onChange={(e) => setEditEmail(e.target.value)}
                      required
                    />
                  </label>

                  <label>
                    Course of Study:
                    <input
                      type="text"
                      value={editCourse}
                      onChange={(e) => setEditCourse(e.target.value)}
                      placeholder="e.g. Computer Engineering"
                    />
                  </label>

                  <label>
                    Mandatory Reason for Correction:
                    <textarea
                      rows={3}
                      placeholder="Provide verified administrative reason (e.g. School registrar updated spelling of surname; official matric number corrected per faculty roster)..."
                      value={editReason}
                      onChange={(e) => setEditReason(e.target.value)}
                      required
                    />
                  </label>

                  <div style={{ display: "flex", gap: "10px", marginTop: "16px" }}>
                    <button type="submit" className="button dark" style={{ flex: 1 }}>
                      Save Identity Correction
                    </button>
                    <button
                      type="button"
                      className="button outline"
                      onClick={() => setCorrectionStudent(null)}
                    >
                      Cancel
                    </button>
                  </div>
                </form>

                {correctionStudent.corrections && correctionStudent.corrections.length > 0 && (
                  <div style={{ marginTop: "24px", paddingTop: "18px", borderTop: "1px solid #e1e9ea" }}>
                    <span className="eyebrow">AUDIT HISTORY ({correctionStudent.corrections.length})</span>
                    <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "10px" }}>
                      {correctionStudent.corrections.map((c, idx) => (
                        <div
                          key={idx}
                          style={{
                            background: "#f7faf9",
                            padding: "12px",
                            borderRadius: "8px",
                            border: "1px solid #dce8e4",
                            fontSize: "12px",
                          }}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", color: "#4f656b", marginBottom: "4px" }}>
                            <strong>{c.actorEmail}</strong>
                            <span>{c.timestamp.slice(0, 10)}</span>
                          </div>
                          <div style={{ color: "#253b40", marginBottom: "4px" }}>
                            <em>&ldquo;{c.reason}&rdquo;</em>
                          </div>
                          <div style={{ color: "#5a7076", fontSize: "11px" }}>
                            {Object.keys(c.newValues).map((key) => {
                              const k = key as keyof typeof c.newValues;
                              return (
                                <span key={k} style={{ display: "inline-block", marginRight: "8px" }}>
                                  <strong>{k}:</strong> {String(c.oldValues[k] ?? "")} &rarr; {String(c.newValues[k] ?? "")}
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TEMPLATE PREVIEW MODAL */}
          {previewingTemplate && (
            <div
              style={{
                position: "fixed",
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                background: "rgba(10, 24, 28, 0.75)",
                backdropFilter: "blur(4px)",
                zIndex: 1000,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: "20px",
              }}
            >
              <div
                style={{
                  background: "#ffffff",
                  borderRadius: "16px",
                  maxWidth: "960px",
                  width: "100%",
                  maxHeight: "90vh",
                  display: "flex",
                  flexDirection: "column",
                  boxShadow: "0 20px 40px rgba(0,0,0,0.25)",
                }}
              >
                <div
                  style={{
                    padding: "16px 24px",
                    borderBottom: "1px solid #e1e9ea",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <div>
                    <span className="eyebrow">TEMPLATE PREVIEW</span>
                    <h3 style={{ margin: 0, fontSize: "18px", color: "#19353b" }}>
                      {previewingTemplate.name} (v{previewingTemplate.version})
                    </h3>
                    <span style={{ fontSize: "12px", color: "#546a70" }}>
                      Renderer: <code>{previewingTemplate.rendererKey}</code> | Status: {previewingTemplate.status}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="button outline"
                    style={{ minHeight: "32px", padding: "0 14px" }}
                    onClick={() => setPreviewingTemplate(null)}
                  >
                    Close Preview
                  </button>
                </div>

                <div style={{ flex: 1, overflowY: "auto", padding: "20px", background: "#f5f7f7" }}>
                  <div style={{ maxWidth: "800px", margin: "0 auto", background: "#fff", padding: "24px", boxShadow: "0 2px 12px rgba(0,0,0,0.06)", borderRadius: "8px" }}>
                    {(() => {
                      const sampleState = initialDemoState();
                      return (
                        <LogbookDocument
                          state={{
                            ...sampleState,
                            student: {
                              ...sampleState.student,
                              institution: previewingTemplate.branding.institutionName,
                            },
                          }}
                          evidence={[]}
                          role="student"
                          readonly={true}
                          pinnedTemplateId={previewingTemplate.id}
                          pinnedTemplateVersion={previewingTemplate.version}
                        />
                      );
                    })()}
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
