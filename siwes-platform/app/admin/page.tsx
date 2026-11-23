"use client";

import Link from "next/link";
import ManagementShell, { type ManagementNavItem } from "@/components/management-shell";
import { useEffect, useMemo, useState } from "react";
import "./admin.css";
import {
  AccountContractState,
  loadContractState,
  saveContractState,
  resetContractState,
  verifyOrganization,
  suspendOrganization,
  restoreOrganization,
  toggleOrganizationPublication,
  reissueInvitation,
  recordSupportAccess,
  flagDuplicateOrganization,
  computeContentHash,
  Organization,
  ROLE_LABELS,
  adminAddInstitution,
  recordTeamPayment,
  type TeamPaymentRecord,
  type InstitutionEntitlement,
  uploadTemplateReference,
  registerTemplateRendererToDraft,
  publishInstitutionTemplate,
  assignInstitutionTemplate,
  migrateStudentTemplate,
  retireInstitutionTemplate,
} from "@/lib/account-contract";
import {
  listRegisteredRendererKeys,
  type TemplateDefinition,
} from "@/lib/template-registry";
import { initialDemoState } from "@/lib/demo";
import LogbookDocument from "../logbook-document";
import AdminWaitlist from "@/components/admin-waitlist";

type TabId = "queue" | "waitlist" | "directory" | "templates" | "audit" | "support";
const ADMIN_NAV: ManagementNavItem[] = [
  { id: "queue", label: "Verification queue", shortLabel: "Review", icon: "clipboard" },
  { id: "waitlist", label: "Waitlist", shortLabel: "Waitlist", icon: "users" },
  { id: "directory", label: "Organization directory", shortLabel: "Directory", icon: "briefcase" },
  { id: "templates", label: "University templates", shortLabel: "Templates", icon: "document" },
  { id: "audit", label: "Activity log", shortLabel: "Activity", icon: "document" },
  { id: "support", label: "Support & system", shortLabel: "Support", icon: "settings" },
];

function formatLagosDateTime(dateStr?: string | Date): string {
  if (!dateStr) return "N/A";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return (
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Africa/Lagos",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(d) + " WAT"
  );
}

export default function AdminConsolePage() {
  const [state, setState] = useState<AccountContractState | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>("queue");
  const [selectedOrgId, setSelectedOrgId] = useState<string>("sahel-data");
  const [notice, setNotice] = useState<{ type: "success" | "error" | "info"; text: string } | null>(null);

  // Verification form state
  const [approveEvidence, setApproveEvidence] = useState("");
  const [approveReason, setApproveReason] = useState("");
  const [returnReason, setReturnReason] = useState("");
  const [rejectReason, setRejectReason] = useState("");

  // Directory filter state
  const [dirSearch, setDirSearch] = useState("");
  const [dirType, setDirType] = useState<"all" | "business" | "institution">("all");
  const [dirStatus, setDirStatus] = useState<"all" | "verified" | "pending" | "returned" | "rejected" | "suspended">("all");
  const [queueFilter, setQueueFilter] = useState<"all" | "business" | "institution">("all");

  // Modals
  const [suspendModal, setSuspendModal] = useState<{ orgId: string; name: string } | null>(null);
  const [suspendReason, setSuspendReason] = useState("");
  const [restoreModal, setRestoreModal] = useState<{ orgId: string; name: string } | null>(null);
  const [restoreReason, setRestoreReason] = useState("");
  const [switcherOpen, setSwitcherOpen] = useState(false);

  // Add Institution Modal state
  const [addInstOpen, setAddInstOpen] = useState(false);
  const [newSchoolName, setNewSchoolName] = useState("");
  const [newOfficialContactEmail, setNewOfficialContactEmail] = useState("");
  const [newIntendedOwnerName, setNewIntendedOwnerName] = useState("");
  const [newIntendedOwnerEmail, setNewIntendedOwnerEmail] = useState("");
  const [newSchoolDomain, setNewSchoolDomain] = useState("");
  const [newEvidenceRecord, setNewEvidenceRecord] = useState("");
  const [addInstError, setAddInstError] = useState("");

  // Record Team Payment Modal state
  const [paymentModalOrg, setPaymentModalOrg] = useState<Organization | null>(null);
  const [paymentAmount, setPaymentAmount] = useState<number>(250000);
  const [paymentMethod, setPaymentMethod] = useState<TeamPaymentRecord["paymentMethod"]>("bank_transfer");
  const [paymentReceivedDate, setPaymentReceivedDate] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );
  const [paymentReceiptRef, setPaymentReceiptRef] = useState("");
  const [paymentNotes, setPaymentNotes] = useState("");
  const [paymentError, setPaymentError] = useState("");

  // Duplicate detection state
  const [duplicateScanRan, setDuplicateScanRan] = useState(false);
  const [duplicateMatches, setDuplicateMatches] = useState<
    Array<{ orgA: Organization; orgB: Organization; reason: string }>
  >([]);

  // Support access state
  const [supportScope, setSupportScope] = useState("caritas-uni / Computer Engineering");
  const [supportUser, setSupportUser] = useState("school@example.test");
  const [supportReason, setSupportReason] = useState("");
  const [activeSupportSessions, setActiveSupportSessions] = useState<
    Array<{ id: string; targetScope: string; reason: string; timestamp: string; hash: string }>
  >([]);

  // Audit filter state
  const [auditSearch, setAuditSearch] = useState("");
  const [auditActionFilter, setAuditActionFilter] = useState("all");

  // University Templates Admin State
  const [templateInstId, setTemplateInstId] = useState<string>("caritas-uni");
  const [scanFileName, setScanFileName] = useState("caritas-logbook-scan-blank.pdf");
  const [scanFileSizeMb, setScanFileSizeMb] = useState<number>(3.5);
  const [scanNotes, setScanNotes] = useState("Scanned official blank SIWES logbook provided by Dean");
  const [selectedDraftId, setSelectedDraftId] = useState<string>("");
  const [selectedRendererKey, setSelectedRendererKey] = useState<string>("caritas-renderer");
  const [adminPreviewTemplate, setAdminPreviewTemplate] = useState<TemplateDefinition | null>(null);

  // Student Migration modal state
  const [migrationModalOpen, setMigrationModalOpen] = useState(false);
  const [migrationStudentEmail, setMigrationStudentEmail] = useState("");
  const [migrationTargetTmplId, setMigrationTargetTmplId] = useState("");
  const [migrationReason, setMigrationReason] = useState("");
  const [migrationError, setMigrationError] = useState("");

  // Load contract state
  useEffect(() => {
    const loaded = loadContractState();
    setState(loaded);
  }, []);

  // Update default form inputs when selected organization changes
  useEffect(() => {
    if (!state) return;
    const org = state.organizations.find((o) => o.id === selectedOrgId);
    if (!org) return;

    if (org.type === "business") {
      setApproveEvidence(
        `CAC Registration Certificate ${org.metadata?.cacNumber ?? "RC-891044"} verified via independent registry; physical training premises inspected at ${org.metadata?.physicalAddress ?? "training site"} with utility corroboration; applicant authority confirmed.`
      );
      setApproveReason("Full compliance with business training branch standards and identity requirements.");
      setReturnReason("Physical workshop photos and utility bill mismatch the registered address; please re-upload valid proof of address.");
      setRejectReason("CAC registration number invalid or business does not provide qualified technical SIWES training.");
    } else {
      setApproveEvidence(
        `Formal university senate participation appointment ${org.metadata?.institutionAuthorityRecord ?? "Senate Directive"} confirmed with official institution domain registrar.`
      );
      setApproveReason("Verified institutional authority record and designated SIWES coordinator credentials.");
      setReturnReason("Applicant email is not authorized on the institutional senate roster; please supply official appointment letter.");
      setRejectReason("Institution domain is invalid or unaccredited by the National Universities Commission / NBTE.");
    }
  }, [selectedOrgId, state]);

  // Derived collections
  const organizations = state?.organizations ?? [];
  const invitations = state?.invitations ?? [];

  const queueOrgs = useMemo(() => {
    return organizations.filter((org) => {
      const isQueueStatus = org.verificationStatus === "pending" || org.verificationStatus === "returned";
      if (!isQueueStatus) return false;
      if (queueFilter === "business") return org.type === "business";
      if (queueFilter === "institution") return org.type === "institution";
      return true;
    });
  }, [organizations, queueFilter]);

  const selectedOrg = useMemo(() => {
    return organizations.find((o) => o.id === selectedOrgId) ?? queueOrgs[0] ?? organizations[0];
  }, [organizations, selectedOrgId, queueOrgs]);

  const filteredDirectoryOrgs = useMemo(() => {
    return organizations.filter((org) => {
      if (dirType !== "all" && org.type !== dirType) return false;
      if (dirStatus !== "all" && org.verificationStatus !== dirStatus) return false;
      if (dirSearch.trim()) {
        const q = dirSearch.toLowerCase();
        const matchesName = org.name.toLowerCase().includes(q);
        const matchesEmail = org.ownerEmail.toLowerCase().includes(q);
        const matchesCac = org.metadata?.cacNumber?.toLowerCase().includes(q) ?? false;
        const matchesDomain = org.metadata?.schoolDomain?.toLowerCase().includes(q) ?? false;
        if (!matchesName && !matchesEmail && !matchesCac && !matchesDomain) return false;
      }
      return true;
    });
  }, [organizations, dirType, dirStatus, dirSearch]);

  // Combined audit trail
  const combinedAuditLogs = useMemo(() => {
    if (!state) return [];
    const logs: Array<{
      id: string;
      timestamp: string;
      actorEmail: string;
      organizationName: string;
      action: string;
      details: string;
      evidence: string;
      hash: string;
    }> = [];

    // Add org verification histories
    for (const org of state.organizations) {
      for (const rec of org.verificationHistory) {
        logs.push({
          id: `hist-${org.id}-${rec.timestamp}`,
          timestamp: rec.timestamp,
          actorEmail: rec.adminEmail,
          organizationName: `${org.name} (${org.type})`,
          action: rec.decision.toUpperCase(),
          details: rec.reason,
          evidence: rec.evidence,
          hash: computeContentHash(`${org.id}-${rec.timestamp}-${rec.decision}-${rec.reason}`),
        });
      }
    }

    // Add state audit logs
    for (const al of state.auditLogs) {
      logs.push({
        id: al.id,
        timestamp: al.timestamp,
        actorEmail: al.actorEmail,
        organizationName: (al.details?.orgId as string) ?? "System / Administrative",
        action: al.action,
        details: JSON.stringify(al.details),
        evidence: (al.details?.evidence as string) ?? "Direct Admin Audit Trail",
        hash: computeContentHash(`${al.id}-${al.timestamp}-${al.action}`),
      });
    }

    // Sort descending by timestamp
    logs.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    return logs.filter((log) => {
      if (auditActionFilter !== "all" && !log.action.toLowerCase().includes(auditActionFilter.toLowerCase())) {
        return false;
      }
      if (auditSearch.trim()) {
        const q = auditSearch.toLowerCase();
        return (
          log.organizationName.toLowerCase().includes(q) ||
          log.actorEmail.toLowerCase().includes(q) ||
          log.details.toLowerCase().includes(q) ||
          log.action.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [state, auditActionFilter, auditSearch]);

  // Actions
  function handleApprove(org: Organization) {
    if (!state) return;
    const res = verifyOrganization(
      "admin@siwit.test",
      org.id,
      "verified",
      approveReason || "Approved after thorough corroboration",
      approveEvidence || "Independent corroboration record",
      state
    );
    if (!res.ok) {
      setNotice({ type: "error", text: res.error ?? "Failed to approve organization" });
      return;
    }
    saveContractState(res.state);
    setState(res.state);
    setNotice({
      type: "success",
      text: `Approved & Verified ${org.name}. Reviewing admin recorded as admin@siwit.test. Operational and signing grants unlocked.`,
    });
  }

  function handleReturn(org: Organization) {
    if (!state) return;
    if (!returnReason.trim()) {
      setNotice({ type: "error", text: "Please enter a specific reason when returning an application for information." });
      return;
    }
    const res = verifyOrganization(
      "admin@siwit.test",
      org.id,
      "returned",
      returnReason,
      "Returned for applicant correction/clarification",
      state
    );
    if (!res.ok) {
      setNotice({ type: "error", text: res.error ?? "Failed to return organization" });
      return;
    }
    saveContractState(res.state);
    setState(res.state);
    setNotice({
      type: "info",
      text: `Returned ${org.name} for information. Reason recorded: "${returnReason}".`,
    });
  }

  function handleReject(org: Organization) {
    if (!state) return;
    if (!rejectReason.trim()) {
      setNotice({ type: "error", text: "Please enter a specific rejection reason." });
      return;
    }
    const res = verifyOrganization(
      "admin@siwit.test",
      org.id,
      "rejected",
      rejectReason,
      "Application rejected by platform administration",
      state
    );
    if (!res.ok) {
      setNotice({ type: "error", text: res.error ?? "Failed to reject organization" });
      return;
    }
    saveContractState(res.state);
    setState(res.state);
    setNotice({
      type: "error",
      text: `Rejected ${org.name}. State updated to rejected. Formal resubmission required.`,
    });
  }

  // Demonstration of self-verification denial (Rule 1)
  function handleTestSelfVerify(org: Organization) {
    if (!state) return;
    const res = verifyOrganization(
      org.ownerEmail,
      org.id,
      "verified",
      "Attempted self-verification",
      "None",
      state
    );
    if (!res.ok) {
      setNotice({
        type: "error",
        text: `🛡️ Security Rule Enforced: ${res.error}`,
      });
    }
  }

  function handleSuspendConfirm() {
    if (!state || !suspendModal) return;
    if (!suspendReason.trim()) {
      setNotice({ type: "error", text: "Mandatory suspension reason is required." });
      return;
    }
    const res = suspendOrganization("admin@siwit.test", suspendModal.orgId, suspendReason.trim(), state);
    if (!res.ok) {
      setNotice({ type: "error", text: res.error ?? "Suspension failed" });
      return;
    }
    saveContractState(res.state);
    setState(res.state);
    setNotice({
      type: "error",
      text: `Audited suspension enforced on ${suspendModal.name}. New intake, staff operations, and trusted sign-offs are blocked.`,
    });
    setSuspendModal(null);
    setSuspendReason("");
  }

  function handleRestoreConfirm() {
    if (!state || !restoreModal) return;
    if (!restoreReason.trim()) {
      setNotice({ type: "error", text: "Mandatory restoration reason is required." });
      return;
    }
    const res = restoreOrganization("admin@siwit.test", restoreModal.orgId, restoreReason.trim(), state);
    if (!res.ok) {
      setNotice({ type: "error", text: res.error ?? "Restoration failed" });
      return;
    }
    saveContractState(res.state);
    setState(res.state);
    setNotice({
      type: "success",
      text: `Audited restoration complete for ${restoreModal.name}. Organization returned to verified status.`,
    });
    setRestoreModal(null);
    setRestoreReason("");
  }

  function handleTogglePublication(org: Organization) {
    if (!state) return;
    const res = toggleOrganizationPublication("admin@siwit.test", org.id, state);
    if (!res.ok) {
      setNotice({ type: "error", text: res.error ?? "Failed to toggle publication" });
      return;
    }
    saveContractState(res.state);
    setState(res.state);
    const updated = res.state.organizations.find((o) => o.id === org.id);
    setNotice({
      type: "success",
      text: `${org.name} publication updated: ${updated?.published ? "Published on public map directory" : "Unpublished (internal only)"}.`,
    });
  }

  function handleRunDuplicateScan() {
    if (!state) return;
    const matches: Array<{ orgA: Organization; orgB: Organization; reason: string }> = [];
    const orgs = state.organizations;

    for (let i = 0; i < orgs.length; i++) {
      for (let j = i + 1; j < orgs.length; j++) {
        const a = orgs[i];
        const b = orgs[j];

        // Check CAC match
        if (a.metadata?.cacNumber && b.metadata?.cacNumber && a.metadata.cacNumber === b.metadata.cacNumber) {
          matches.push({ orgA: a, orgB: b, reason: `Exact matching CAC Registration: ${a.metadata.cacNumber}` });
          continue;
        }

        // Check school domain match
        if (a.metadata?.schoolDomain && b.metadata?.schoolDomain && a.metadata.schoolDomain === b.metadata.schoolDomain) {
          matches.push({ orgA: a, orgB: b, reason: `Shared school domain: ${a.metadata.schoolDomain}` });
          continue;
        }

        // Check name similarity
        const cleanA = a.name.toLowerCase().replace(/university|polytechnic|systems|digital|works|ltd|limited/g, "").trim();
        const cleanB = b.name.toLowerCase().replace(/university|polytechnic|systems|digital|works|ltd|limited/g, "").trim();
        if (cleanA.length > 3 && cleanB.length > 3 && (cleanA.includes(cleanB) || cleanB.includes(cleanA))) {
          matches.push({ orgA: a, orgB: b, reason: `Substantial name similarity: "${a.name}" & "${b.name}"` });
          continue;
        }

        // Check owner email domain
        const domainA = a.ownerEmail.split("@")[1];
        const domainB = b.ownerEmail.split("@")[1];
        if (domainA && domainB && domainA === domainB && !["example.test", "gmail.com", "yahoo.com"].includes(domainA)) {
          matches.push({ orgA: a, orgB: b, reason: `Matching owner email domain: @${domainA}` });
        }
      }
    }

    setDuplicateMatches(matches);
    setDuplicateScanRan(true);
    setNotice({
      type: "info",
      text: `Duplicate scan complete: found ${matches.length} potential duplicate or related entities across ${orgs.length} organizations.`,
    });
  }

  function handleFlagDuplicate(orgId: string, flagged: boolean) {
    if (!state) return;
    const res = flagDuplicateOrganization(
      "admin@siwit.test",
      orgId,
      flagged,
      flagged ? "Flagged via admin duplicate scanner for manual verification review" : "Flag cleared by admin",
      state
    );
    if (!res.ok) {
      setNotice({ type: "error", text: res.error ?? "Failed to flag duplicate" });
      return;
    }
    saveContractState(res.state);
    setState(res.state);
    setNotice({
      type: "info",
      text: flagged ? "Organization flagged as potential duplicate." : "Duplicate flag cleared.",
    });
  }

  function handleReissueInvitationCode(invId: string) {
    if (!state) return;
    const res = reissueInvitation("admin@siwit.test", invId, state);
    if (!res.ok) {
      setNotice({ type: "error", text: res.error ?? "Failed to reissue invitation" });
      return;
    }
    saveContractState(res.state);
    setState(res.state);
    const token = res.value as string;
    const claimLink = `/sign-in?claim=${token}`;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(claimLink).catch(() => {});
    }
    setNotice({
      type: "success",
      text: `Reissued invitation! New token generated with +7 days validity. Demo claim path: ${claimLink}`,
    });
  }

  function handleStartSupportSession() {
    if (!state) return;
    if (!supportReason.trim() || supportReason.trim().length < 8) {
      setNotice({
        type: "error",
        text: "Exceptional support access requires a mandatory, detailed reason (minimum 8 characters).",
      });
      return;
    }
    const res = recordSupportAccess("admin@siwit.test", supportScope, supportReason, state);
    if (!res.ok) {
      setNotice({ type: "error", text: res.error ?? "Failed to record support session" });
      return;
    }
    saveContractState(res.state);
    setState(res.state);
    const newSession = {
      id: `supp-${Date.now()}`,
      targetScope: supportScope,
      reason: supportReason.trim(),
      timestamp: new Date().toISOString(),
      hash: computeContentHash(`${supportScope}-${supportReason}-${Date.now()}`),
    };
    setActiveSupportSessions([newSession, ...activeSupportSessions]);
    setSupportReason("");
    setNotice({
      type: "success",
      text: `Exceptional scoped support session authorized and logged in immutable audit trail. Scope: ${supportScope}.`,
    });
  }

  function handleAddInstitutionSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!state) return;

    const name = newSchoolName.trim();
    if (name.length < 3) {
      setAddInstError("School name must be at least 3 characters.");
      return;
    }
    const contactEmail = newOfficialContactEmail.trim();
    if (!contactEmail || !contactEmail.includes("@")) {
      setAddInstError("A valid official contact email is required.");
      return;
    }
    const adminName = newIntendedOwnerName.trim();
    if (adminName.length < 2) {
      setAddInstError("Intended school administrator name is required.");
      return;
    }
    const adminEmail = newIntendedOwnerEmail.trim();
    if (!adminEmail || !adminEmail.includes("@")) {
      setAddInstError("A valid intended school administrator email is required.");
      return;
    }

    // Duplicate warnings / checks
    const nameDup = state.organizations.some(
      (o) => o.type === "institution" && o.name.trim().toLowerCase() === name.toLowerCase()
    );
    if (nameDup) {
      setAddInstError(`An institution named "${name}" already exists.`);
      return;
    }

    const domain = newSchoolDomain.trim();
    if (domain) {
      const domainDup = state.organizations.some(
        (o) => o.type === "institution" && o.metadata?.schoolDomain?.trim().toLowerCase() === domain.toLowerCase()
      );
      if (domainDup) {
        setAddInstError(`An institution with domain "${domain}" already exists.`);
        return;
      }
    }

    const res = adminAddInstitution(
      "admin@siwit.test",
      {
        name,
        officialContactEmail: contactEmail,
        intendedOwnerName: adminName,
        intendedOwnerEmail: adminEmail,
        domain: domain || undefined,
        evidenceRecord: newEvidenceRecord.trim() || undefined,
      },
      state
    );

    if (!res.ok) {
      setAddInstError(res.error ?? "Failed to add institution.");
      return;
    }

    saveContractState(res.state);
    setState(res.state);
    const createdOrg = res.value as Organization;
    if (createdOrg?.id) {
      setSelectedOrgId(createdOrg.id);
    }
    setNotice({
      type: "success",
      text: `Successfully created institution "${name}". Intended administrator: ${adminEmail}. Waiting for administrator to activate account.`,
    });
    setAddInstOpen(false);
    setNewSchoolName("");
    setNewOfficialContactEmail("");
    setNewIntendedOwnerName("");
    setNewIntendedOwnerEmail("");
    setNewSchoolDomain("");
    setNewEvidenceRecord("");
    setAddInstError("");
  }

  function handleRecordPaymentSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!state || !paymentModalOrg) return;

    if (!paymentAmount || paymentAmount <= 0) {
      setPaymentError("Payment amount must be a positive number.");
      return;
    }
    const receipt = paymentReceiptRef.trim();
    if (!receipt) {
      setPaymentError("Receipt reference is required and must be unique.");
      return;
    }

    const res = recordTeamPayment(
      "admin@siwit.test",
      paymentModalOrg.id,
      {
        amount: paymentAmount,
        paymentMethod,
        receivedDate: paymentReceivedDate,
        receiptReference: receipt,
        notes: paymentNotes.trim() || undefined,
      },
      state
    );

    if (!res.ok) {
      setPaymentError(res.error ?? "Failed to record team payment.");
      return;
    }

    saveContractState(res.state);
    setState(res.state);
    setNotice({
      type: "success",
      text: `Recorded team payment of ₦${paymentAmount.toLocaleString()} for ${paymentModalOrg.name} (Receipt: ${receipt}). Entitlement activated.`,
    });
    setPaymentModalOrg(null);
    setPaymentReceiptRef("");
    setPaymentNotes("");
    setPaymentError("");
  }

  function handleUploadScan(e: React.FormEvent) {
    e.preventDefault();
    if (!state || !templateInstId) return;

    if (!scanFileName.trim()) {
      setNotice({ type: "error", text: "Scan file name is required." });
      return;
    }

    const ext = scanFileName.toLowerCase().slice(scanFileName.lastIndexOf("."));
    if (![".pdf", ".png", ".jpg", ".jpeg"].includes(ext)) {
      setNotice({ type: "error", text: "Uploaded reference must be a valid PDF or image file (.pdf, .png, .jpg, .jpeg)." });
      return;
    }

    if (scanFileSizeMb <= 0 || scanFileSizeMb > 50) {
      setNotice({ type: "error", text: "File size must be greater than 0MB and not exceed 50MB." });
      return;
    }

    const res = uploadTemplateReference(
      "admin@siwit.test",
      templateInstId,
      {
        fileName: scanFileName.trim(),
        fileSize: Math.round(scanFileSizeMb * 1024 * 1024),
        notes: scanNotes.trim() || undefined,
      },
      state
    );

    if (!res.ok) {
      setNotice({ type: "error", text: res.error ?? "Failed to upload template reference." });
      return;
    }

    saveContractState(res.state);
    setState(res.state);
    setNotice({
      type: "success",
      text: `Scanned reference recorded for ${templateInstId}. Status: source_uploaded (awaiting code renderer registration).`,
    });
  }

  function handleRegisterRenderer(e: React.FormEvent) {
    e.preventDefault();
    if (!state || !templateInstId || !selectedDraftId || !selectedRendererKey) {
      setNotice({ type: "error", text: "Please select both a draft template and a registered renderer key." });
      return;
    }

    const res = registerTemplateRendererToDraft(
      "admin@siwit.test",
      templateInstId,
      selectedDraftId,
      selectedRendererKey,
      state
    );

    if (!res.ok) {
      setNotice({ type: "error", text: res.error ?? "Failed to register renderer." });
      return;
    }

    saveContractState(res.state);
    setState(res.state);
    setNotice({
      type: "success",
      text: `Renderer '${selectedRendererKey}' connected to template ${selectedDraftId}. Status updated to draft_ready.`,
    });
  }

  function handleAdminPublishTemplate(templateId: string) {
    if (!state || !templateInstId) return;

    const res = publishInstitutionTemplate("admin@siwit.test", templateInstId, templateId, state);
    if (!res.ok) {
      setNotice({ type: "error", text: res.error ?? "Failed to publish template." });
      return;
    }

    saveContractState(res.state);
    setState(res.state);
    setNotice({
      type: "success",
      text: `Template ${templateId} published with approval status 'platform_published'. It is now selectable for institutional assignment.`,
    });
  }

  function handleAdminAssignTemplate(templateId: string) {
    if (!state || !templateInstId) return;

    const res = assignInstitutionTemplate("admin@siwit.test", templateInstId, templateId, state);
    if (!res.ok) {
      setNotice({ type: "error", text: res.error ?? "Failed to assign template." });
      return;
    }

    saveContractState(res.state);
    setState(res.state);
    const orgName = state.organizations.find((o) => o.id === templateInstId)?.name ?? templateInstId;
    setNotice({
      type: "success",
      text: `Template ${templateId} assigned as the active logbook default for ${orgName}. New student records will inherit this template.`,
    });
  }

  function handleAdminRetireTemplate(templateId: string) {
    if (!state || !templateInstId) return;

    const res = retireInstitutionTemplate("admin@siwit.test", templateInstId, templateId, state);
    if (!res.ok) {
      setNotice({ type: "error", text: res.error ?? "Failed to retire template." });
      return;
    }

    saveContractState(res.state);
    setState(res.state);
    setNotice({
      type: "info",
      text: `Template ${templateId} has been marked as retired. Existing pinned student logbooks remain unchanged.`,
    });
  }

  function handleMigrateStudentSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!state || !templateInstId || !migrationStudentEmail || !migrationTargetTmplId || !migrationReason.trim()) {
      setMigrationError("All migration fields (student, target template, and audit reason) are required.");
      return;
    }

    const res = migrateStudentTemplate(
      "admin@siwit.test",
      templateInstId,
      migrationStudentEmail,
      migrationTargetTmplId,
      migrationReason.trim(),
      state
    );

    if (!res.ok) {
      setMigrationError(res.error ?? "Migration blocked.");
      return;
    }

    saveContractState(res.state);
    setState(res.state);
    setNotice({
      type: "success",
      text: `Migrated ${migrationStudentEmail} to template ${migrationTargetTmplId}. Permanent audit log entry recorded.`,
    });
    setMigrationModalOpen(false);
    setMigrationStudentEmail("");
    setMigrationTargetTmplId("");
    setMigrationReason("");
    setMigrationError("");
  }

  function handleResetContractState() {
    if (typeof window !== "undefined") {
      const confirmReset = window.confirm(
        "Are you sure you want to reset all platform data to the default demonstration fixtures? This will restore Sahel Data Works and Eastern Polytechnic to pending."
      );
      if (!confirmReset) return;
    }
    const fresh = resetContractState();
    setState(fresh);
    setSelectedOrgId("sahel-data");
    setNotice({ type: "info", text: "Platform contract state has been reset to default initial fixtures." });
  }

  if (!state) {
    return (
      <div className="admin-workspace" style={{ display: "grid", placeItems: "center", minHeight: "100vh" }}>
        <p style={{ color: "#0a0a0a", fontWeight: 700 }}>Loading SIWIT Platform Administration Console...</p>
      </div>
    );
  }

  return (
    <ManagementShell context="PLATFORM ADMIN SPACE" name="SIWIT administration" role="Platform Admin" initials="SA" items={ADMIN_NAV} activeId={activeTab} onNavigate={(id) => setActiveTab(id as TabId)} intro="Review organizations and manage platform access."
      actions={<button className="button outline" onClick={() => setSwitcherOpen(true)}>Demo roles</button>}
    >
      <div className="admin-main">
          {/* Notification Banner */}
          {notice && (
            <div className={`admin-banner ${notice.type}`} role="alert">
              <div>
                <strong>{notice.type === "success" ? "✓ Success: " : notice.type === "error" ? "⚠ Notice: " : "ℹ Info: "}</strong>
                {notice.text}
              </div>
              <button onClick={() => setNotice(null)} aria-label="Dismiss notice">
                ✕
              </button>
            </div>
          )}

          {activeTab === "waitlist" && <AdminWaitlist />}

          {/* TAB 1: ENTITY VERIFICATION QUEUE */}
          {activeTab === "queue" && (
            <div>
              {/* Boundary Rules Notice Box */}
              <details className="admin-boundary-box"><summary>Verification requirements</summary>
                <ul>
                  <li>
                    <strong>Owners CANNOT self-verify:</strong> Organization owners are strictly prohibited from approving their own business or institution.
                  </li>
                  <li>
                    <strong>Pre-verification restrictions:</strong> Pending/returned applicants can complete profile onboarding but CANNOT activate staff/supervisor grants, load real student rosters, accept student placements, or issue trusted logbook sign-offs.
                  </li>
                  <li>
                    <strong>Corroboration requirement:</strong> A website, domain email, uploaded certificate or Google pin alone is insufficient; platform admin must record independently corroborated evidence notes and specific decision reasons.
                  </li>
                </ul>
              </details>

              <div className="admin-panel">
                <div className="admin-panel-head">
                  <div>
                    <span className="eyebrow">Onboarding Review</span>
                    <h2>Entity Verification Queue</h2>
                  </div>
                  <div className="admin-queue-filters">
                    <button
                      className={`admin-filter-pill ${queueFilter === "all" ? "active" : ""}`}
                      onClick={() => setQueueFilter("all")}
                    >
                      All in Queue ({organizations.filter((o) => o.verificationStatus === "pending" || o.verificationStatus === "returned").length})
                    </button>
                    <button
                      className={`admin-filter-pill ${queueFilter === "business" ? "active" : ""}`}
                      onClick={() => setQueueFilter("business")}
                    >
                      Businesses ({organizations.filter((o) => (o.verificationStatus === "pending" || o.verificationStatus === "returned") && o.type === "business").length})
                    </button>
                    <button
                      className={`admin-filter-pill ${queueFilter === "institution" ? "active" : ""}`}
                      onClick={() => setQueueFilter("institution")}
                    >
                      Institutions ({organizations.filter((o) => (o.verificationStatus === "pending" || o.verificationStatus === "returned") && o.type === "institution").length})
                    </button>
                  </div>
                </div>

                <div className="admin-queue-grid">
                  {/* Entity List */}
                  <div className="admin-queue-sidebar">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontSize: "12px", fontWeight: 700, color: "#0a0a0a" }}>
                        Applications Waiting ({queueOrgs.length})
                      </span>
                    </div>

                    <div className="admin-entity-list">
                      {queueOrgs.length === 0 ? (
                        <div style={{ textAlign: "center", padding: "30px 10px", color: "#525252", fontSize: "12.5px" }}>
                          ✓ No organizations pending verification in this queue view.
                        </div>
                      ) : (
                        queueOrgs.map((org) => {
                          const isSelected = org.id === selectedOrg?.id;
                          return (
                            <button
                              key={org.id}
                              className={`admin-entity-card ${isSelected ? "selected" : ""}`}
                              onClick={() => setSelectedOrgId(org.id)}
                            >
                              <div className="admin-entity-card-top">
                                <span className={`admin-badge type-${org.type}`}>{org.type}</span>
                                <span className={`admin-badge ${org.verificationStatus}`}>{org.verificationStatus}</span>
                              </div>
                              <strong>{org.name}</strong>
                              <small>{org.ownerEmail}</small>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Detailed Inspection Card */}
                  {selectedOrg ? (
                    <div className="admin-inspect-container">
                      <div className="admin-inspect-header">
                        <div>
                          <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "6px" }}>
                            <span className={`admin-badge type-${selectedOrg.type}`}>{selectedOrg.type}</span>
                            <span className={`admin-badge ${selectedOrg.verificationStatus}`}>
                              Status: {selectedOrg.verificationStatus}
                            </span>
                            {selectedOrg.metadata?.flaggedDuplicate && (
                              <span className="admin-badge rejected">⚠ Potential Duplicate</span>
                            )}
                          </div>
                          <h3>{selectedOrg.name}</h3>
                          <p>
                            Owner / Submitting Contact: <strong>{selectedOrg.ownerEmail}</strong> • ID: <code>{selectedOrg.id}</code>
                          </p>
                        </div>

                        <button
                          className="admin-btn outline"
                          onClick={() => handleTestSelfVerify(selectedOrg)}
                          title="Simulate what happens if owner tries to verify their own entity"
                        >
                          🧪 Test Self-Verify Denial
                        </button>
                      </div>

                      {/* Deep Inspection Data Grid */}
                      <div className="admin-data-grid">
                        {selectedOrg.type === "business" ? (
                          <>
                            <div className="admin-data-item">
                              <span>Business Registration / Identity</span>
                              <strong>{selectedOrg.metadata?.cacNumber ?? "RC-891044 (Corporate Affairs Commission)"}</strong>
                            </div>
                            <div className="admin-data-item">
                              <span>Official Corporate Website</span>
                              <strong>
                                <a
                                  href={selectedOrg.metadata?.website ?? "https://saheldataworks.ng"}
                                  target="_blank"
                                  rel="noreferrer"
                                  style={{ color: "#525252", textDecoration: "underline" }}
                                >
                                  {selectedOrg.metadata?.website ?? "https://saheldataworks.ng"} ↗
                                </a>
                              </strong>
                            </div>
                            <div className="admin-data-item">
                              <span>Corporate Domain Email</span>
                              <strong>{selectedOrg.metadata?.businessEmail ?? selectedOrg.ownerEmail}</strong>
                            </div>
                            <div className="admin-data-item">
                              <span>Applicant Authority / Representative</span>
                              <strong>{selectedOrg.metadata?.applicantAuthority ?? "Managing Director / Board Resolution on file"}</strong>
                            </div>
                            <div className="admin-data-item span-2">
                              <span>Physical Training Location / Workshop Address</span>
                              <strong>{selectedOrg.metadata?.physicalAddress ?? "Suite 401, Northern Technology Park, Kano Central"}</strong>
                            </div>
                            <div className="admin-data-item">
                              <span>Geographical / Map Reference</span>
                              <strong>{selectedOrg.metadata?.mapReference ?? "12.0022° N, 8.5920° E (Kano Municipal)"}</strong>
                            </div>
                            <div className="admin-data-item">
                              <span>Approved Branches / Intake Capacity</span>
                              <strong>
                                {selectedOrg.units.length > 0 ? `${selectedOrg.units.length} branches defined` : "Direct single-facility branch"} • Max capacity: {selectedOrg.capacityLimit ?? 5} students
                              </strong>
                            </div>
                            <div className="admin-data-item span-2">
                              <span>Verified Technical Training Activities</span>
                              <div className="admin-tag-list">
                                {(
                                  selectedOrg.metadata?.trainingActivities ?? [
                                    "Data Engineering",
                                    "Cloud Infrastructure",
                                    "Applied Machine Learning",
                                    "Hardware Systems",
                                  ]
                                ).map((act, i) => (
                                  <span key={i} className="admin-tag">
                                    • {act}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </>
                        ) : (
                          <>
                            {/* Block 1: Institution Verification Status */}
                            <div className="admin-data-item span-2" style={{ background: "#ffffff", border: "1px solid #e5e5e5", borderRadius: "10px", padding: "14px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                              <div style={{ gridColumn: "span 2", display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "1px solid #e5e5e5", paddingBottom: "8px" }}>
                                <strong style={{ fontSize: "13px", color: "#0a0a0a" }}>1. 🏛️ Institution Verification Status</strong>
                                <span className={`admin-badge ${selectedOrg.verificationStatus}`}>
                                  STATUS: {selectedOrg.verificationStatus.toUpperCase()}
                                </span>
                              </div>
                              <div>
                                <span style={{ fontSize: "11px", color: "#525252" }}>Reviewing Administrator</span>
                                <strong style={{ display: "block", fontSize: "12px" }}>
                                  {selectedOrg.verificationHistory?.at(-1)?.adminEmail ?? selectedOrg.createdByAdminEmail ?? "admin@siwit.test"}
                                </strong>
                              </div>
                              <div>
                                <span style={{ fontSize: "11px", color: "#525252" }}>Official School Domain / Website</span>
                                <strong style={{ display: "block", fontSize: "12px" }}>
                                  {selectedOrg.metadata?.schoolDomain ?? "Not configured"}
                                </strong>
                              </div>
                              <div>
                                <span style={{ fontSize: "11px", color: "#525252" }}>Official Contact Email</span>
                                <strong style={{ display: "block", fontSize: "12px" }}>
                                  {selectedOrg.officialContactEmail ?? selectedOrg.metadata?.officialContactEmail ?? selectedOrg.ownerEmail}
                                </strong>
                              </div>
                              <div>
                                <span style={{ fontSize: "11px", color: "#525252" }}>Campus Physical Location</span>
                                <strong style={{ display: "block", fontSize: "12px" }}>
                                  {selectedOrg.metadata?.physicalAddress ?? "Campus Way, Main Campus"}
                                </strong>
                              </div>
                              <div style={{ gridColumn: "span 2" }}>
                                <span style={{ fontSize: "11px", color: "#525252" }}>Corroborated Evidence Record Checked</span>
                                <strong style={{ display: "block", fontSize: "12px", color: "#0a0a0a" }}>
                                  {selectedOrg.metadata?.institutionAuthorityRecord ?? selectedOrg.verificationHistory?.at(-1)?.evidence ?? "Official accreditation record"}
                                </strong>
                              </div>
                            </div>

                            {/* Block 2: Owner Activation Status */}
                            <div className="admin-data-item span-2" style={{ background: "#ffffff", border: "1px solid #e5e5e5", borderRadius: "10px", padding: "14px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                              <div style={{ gridColumn: "span 2", display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "1px solid #e5e5e5", paddingBottom: "8px" }}>
                                <strong style={{ fontSize: "13px", color: "#0a0a0a" }}>2. 👤 Owner Activation Status</strong>
                                <span className={`admin-badge ${selectedOrg.ownerClaimed ? "verified" : "returned"}`}>
                                  {selectedOrg.ownerClaimed ? "OWNER CLAIMED" : "PENDING OWNER CLAIM"}
                                </span>
                              </div>
                              <div>
                                <span style={{ fontSize: "11px", color: "#525252" }}>Intended School Administrator</span>
                                <strong style={{ display: "block", fontSize: "12px" }}>
                                  {selectedOrg.intendedOwnerName ?? selectedOrg.metadata?.intendedOwnerName ?? "Designated Administrator"}
                                </strong>
                              </div>
                              <div>
                                <span style={{ fontSize: "11px", color: "#525252" }}>Administrator Email Address</span>
                                <strong style={{ display: "block", fontSize: "12px" }}>
                                  {selectedOrg.intendedOwnerEmail ?? selectedOrg.ownerEmail}
                                </strong>
                              </div>
                              {!selectedOrg.ownerClaimed ? (
                                <div style={{ gridColumn: "span 2", padding: "10px 14px", background: "#f5f5f5", border: "1px solid #e5e5e5", borderRadius: "8px", fontSize: "12px", color: "#0a0a0a" }}>
                                  ℹ <strong>Waiting for intended administrator {selectedOrg.intendedOwnerEmail ?? selectedOrg.ownerEmail} to sign in and activate ownership</strong>
                                </div>
                              ) : (
                                <div style={{ gridColumn: "span 2", padding: "10px 14px", background: "#f5f5f5", border: "1px solid #e5e5e5", borderRadius: "8px", fontSize: "12px", color: "#0a0a0a" }}>
                                  ✓ Ownership claimed by <strong>{selectedOrg.ownerEmail}</strong>{selectedOrg.ownerClaimedAt ? ` on ${formatLagosDateTime(selectedOrg.ownerClaimedAt)}` : ""}.
                                </div>
                              )}
                            </div>

                            {/* Block 3: Payment & Entitlement Status */}
                            {(() => {
                              const instEnt = state.entitlements.find((e) => e.institutionId === selectedOrg.id);
                              const isEntActive = instEnt && instEnt.status === "active" && (!instEnt.expiresAt || Date.parse(instEnt.expiresAt) > Date.now());
                              const isEntExpired = instEnt && (instEnt.status === "expired" || (instEnt.expiresAt && Date.parse(instEnt.expiresAt) <= Date.now()));
                              const payments = state.teamPayments?.filter((tp) => tp.institutionId === selectedOrg.id) ?? [];

                              return (
                                <div className="admin-data-item span-2" style={{ background: "#ffffff", border: "1px solid #e5e5e5", borderRadius: "10px", padding: "14px", display: "grid", gap: "12px" }}>
                                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "1px solid #e5e5e5", paddingBottom: "8px" }}>
                                    <strong style={{ fontSize: "13px", color: "#0a0a0a" }}>3. 💳 Payment &amp; Entitlement Status</strong>
                                    <span className={`admin-badge ${isEntActive ? "verified" : isEntExpired ? "rejected" : "returned"}`}>
                                      {isEntActive
                                        ? `ACTIVE (UNTIL ${instEnt?.expiresAt?.slice(0, 10)})`
                                        : isEntExpired
                                        ? `EXPIRED (${instEnt?.expiresAt?.slice(0, 10)})`
                                        : "UNPAID / INACTIVE"}
                                    </span>
                                  </div>

                                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                                    <div>
                                      <span style={{ fontSize: "11px", color: "#525252" }}>Access Entitlement Plan</span>
                                      <strong style={{ display: "block", fontSize: "12px" }}>
                                        {instEnt?.provider ?? "Standard Institutional Team Plan"}
                                      </strong>
                                      <span style={{ color: "#525252", fontSize: "11px", fontStyle: "italic" }}>
                                        Early renewal preserves remaining paid time.
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      className="admin-btn primary"
                                      onClick={() => {
                                        setPaymentModalOrg(selectedOrg);
                                        setPaymentAmount(250000);
                                        setPaymentReceiptRef(`REC-${selectedOrg.name.slice(0, 3).toUpperCase()}-${Date.now().toString().slice(-4)}`);
                                        setPaymentNotes("");
                                        setPaymentError("");
                                      }}
                                    >
                                      💳 Record Team Payment / Mark as Paid
                                    </button>
                                  </div>

                                  {/* Team Payment History Table */}
                                  <div style={{ marginTop: "6px" }}>
                                    <div style={{ fontSize: "11px", fontWeight: 700, color: "#0a0a0a", textTransform: "uppercase", marginBottom: "6px" }}>
                                      Recorded Team Payments ({payments.length})
                                    </div>
                                    {payments.length === 0 ? (
                                      <div style={{ fontSize: "12px", color: "#525252", padding: "8px 0" }}>
                                        No team payments recorded for this institution yet.
                                      </div>
                                    ) : (
                                      <table className="admin-table" style={{ fontSize: "11.5px" }}>
                                        <thead>
                                          <tr>
                                            <th>Receipt Ref</th>
                                            <th>Amount</th>
                                            <th>Method</th>
                                            <th>Received Date</th>
                                            <th>Access Period</th>
                                            <th>Admin</th>
                                          </tr>
                                        </thead>
                                        <tbody>
                                          {payments.map((tp) => (
                                            <tr key={tp.id}>
                                              <td><code>{tp.receiptReference}</code></td>
                                              <td><strong>₦{tp.amount.toLocaleString()} {tp.currency}</strong></td>
                                              <td style={{ textTransform: "capitalize" }}>{tp.paymentMethod.replace("_", " ")}</td>
                                              <td>{tp.receivedDate}</td>
                                              <td>{tp.startsAt.slice(0, 10)} to {tp.expiresAt.slice(0, 10)}</td>
                                              <td><small>{tp.recordingAdminEmail}</small></td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    )}
                                  </div>
                                </div>
                              );
                            })()}
                          </>
                        )}
                      </div>

                      {/* Verification Decision Action Deck */}
                      <div className="admin-action-deck">
                        {/* Approve */}
                        <div className="admin-action-card approve">
                          <h4><span>✅</span> Approve & Verify</h4>
                          <label>
                            Corroborated Evidence Notes:
                            <textarea
                              value={approveEvidence}
                              onChange={(e) => setApproveEvidence(e.target.value)}
                              placeholder="Enter evidence checked..."
                            />
                          </label>
                          <label>
                            Decision Reason:
                            <input
                              type="text"
                              value={approveReason}
                              onChange={(e) => setApproveReason(e.target.value)}
                              placeholder="e.g. Meets verification criteria"
                            />
                          </label>
                          <button
                            className="admin-btn success"
                            style={{ marginTop: "auto" }}
                            onClick={() => handleApprove(selectedOrg)}
                          >
                            Approve & Verify Organization
                          </button>
                        </div>

                        {/* Return */}
                        <div className="admin-action-card return">
                          <h4><span>↩</span> Return for Information</h4>
                          <label>
                            Information Request Reason (Mandatory):
                            <textarea
                              value={returnReason}
                              onChange={(e) => setReturnReason(e.target.value)}
                              placeholder="Explain what specific corrections are required..."
                            />
                          </label>
                          <button
                            className="admin-btn warning"
                            style={{ marginTop: "auto" }}
                            onClick={() => handleReturn(selectedOrg)}
                          >
                            Return for Clarification
                          </button>
                        </div>

                        {/* Reject */}
                        <div className="admin-action-card reject">
                          <h4><span>⛔</span> Reject Application</h4>
                          <label>
                            Specific Rejection Reason (Mandatory):
                            <textarea
                              value={rejectReason}
                              onChange={(e) => setRejectReason(e.target.value)}
                              placeholder="State specific grounds for rejection..."
                            />
                          </label>
                          <button
                            className="admin-btn danger"
                            style={{ marginTop: "auto" }}
                            onClick={() => handleReject(selectedOrg)}
                          >
                            Reject Application
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div style={{ textAlign: "center", padding: "40px", color: "#525252" }}>
                      Select an organization from the queue to view its detailed inspection card.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: ORGANIZATIONS DIRECTORY & STATUS MANAGEMENT */}
          {activeTab === "directory" && (
            <div>
              {/* Summary Stats */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                  gap: "16px",
                  marginBottom: "24px",
                }}
              >
                <div style={{ background: "#f5f5f5", border: "1px solid #e5e5e5", borderRadius: "22px", padding: "18px" }}>
                  <span style={{ fontSize: "11px", fontWeight: 700, color: "#525252", textTransform: "uppercase" }}>
                    Total Registered
                  </span>
                  <div className="admin-metric-badge" style={{ marginTop: "8px" }}>{organizations.length}</div>
                </div>
                <div style={{ background: "#ffffff", border: "1px solid #e5e5e5", borderRadius: "14px", padding: "18px" }}>
                  <span style={{ fontSize: "11px", fontWeight: 700, color: "#0a0a0a", textTransform: "uppercase" }}>
                    Verified Entities
                  </span>
                  <div className="admin-metric-badge" style={{ marginTop: "8px", color: "#0a0a0a" }}>
                    {organizations.filter((o) => o.verificationStatus === "verified").length}
                  </div>
                </div>
                <div style={{ background: "#ffffff", border: "1px solid #e5e5e5", borderRadius: "14px", padding: "18px" }}>
                  <span style={{ fontSize: "11px", fontWeight: 700, color: "#0a0a0a", textTransform: "uppercase" }}>
                    Pending Review
                  </span>
                  <div className="admin-metric-badge" style={{ marginTop: "8px", color: "#0a0a0a" }}>
                    {organizations.filter((o) => o.verificationStatus === "pending").length}
                  </div>
                </div>
                <div style={{ background: "#f5f5f5", border: "1px solid #e5e5e5", borderRadius: "14px", padding: "18px" }}>
                  <span style={{ fontSize: "11px", fontWeight: 700, color: "#0a0a0a", textTransform: "uppercase" }}>
                    Published on Map
                  </span>
                  <div className="admin-metric-badge" style={{ marginTop: "8px", color: "#525252" }}>
                    {organizations.filter((o) => o.published).length}
                  </div>
                </div>
                <div style={{ background: "#fdecee", border: "1px solid #d90429", borderRadius: "14px", padding: "18px" }}>
                  <span style={{ fontSize: "11px", fontWeight: 700, color: "#a80320", textTransform: "uppercase" }}>
                    Suspended
                  </span>
                  <div className="admin-metric-badge" style={{ marginTop: "8px", color: "#a80320" }}>
                    {organizations.filter((o) => o.verificationStatus === "suspended").length}
                  </div>
                </div>
              </div>

              {/* Duplicate Scanner Callout */}
              <div
                style={{
                  background: "#f5f5f5",
                  border: "1px solid #e5e5e5",
                  borderRadius: "14px",
                  padding: "18px 22px",
                  marginBottom: "24px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "16px",
                  flexWrap: "wrap",
                }}
              >
                <div>
                  <strong style={{ fontSize: "14px", color: "#0a0a0a", display: "block" }}>
                    🔍 Duplicate Organization Detection & Registry Flagging
                  </strong>
                  <span style={{ fontSize: "12px", color: "#525252" }}>
                    Cross-checks entity names, shared owner email domains, and CAC registry numbers for collision risks.
                  </span>
                </div>
                <button className="admin-btn primary" onClick={handleRunDuplicateScan}>
                  Run Duplicate Scan
                </button>
              </div>

              {/* Duplicate scan results if any */}
              {duplicateScanRan && (
                <div style={{ marginBottom: "24px" }}>
                  {duplicateMatches.length === 0 ? (
                    <div style={{ padding: "12px 18px", background: "#f5f5f5", border: "1px solid #e5e5e5", borderRadius: "10px", color: "#0a0a0a", fontSize: "12.5px" }}>
                      ✓ No duplicate registry entries detected across the current database.
                    </div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                      {duplicateMatches.map((m, idx) => (
                        <div
                          key={idx}
                          style={{
                            background: "#ffffff",
                            border: "1px solid #e5e5e5",
                            borderRadius: "12px",
                            padding: "14px 18px",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: "12px",
                            flexWrap: "wrap",
                          }}
                        >
                          <div>
                            <span style={{ fontSize: "11px", fontWeight: 800, color: "#525252", textTransform: "uppercase" }}>
                              Potential Collision Match
                            </span>
                            <div style={{ fontSize: "13px", fontWeight: 700, color: "#0a0a0a", marginTop: "2px" }}>
                              {m.orgA.name} ↔ {m.orgB.name}
                            </div>
                            <span style={{ fontSize: "11.5px", color: "#525252" }}>Reason: {m.reason}</span>
                          </div>
                          <div style={{ display: "flex", gap: "8px" }}>
                            <button
                              className="admin-btn warning"
                              onClick={() => handleFlagDuplicate(m.orgA.id, true)}
                            >
                              Flag {m.orgA.name}
                            </button>
                            <button
                              className="admin-btn outline"
                              onClick={() => handleFlagDuplicate(m.orgA.id, false)}
                            >
                              Clear Flag
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Directory Filter Bar */}
              <div className="admin-panel">
                <div className="admin-panel-head">
                  <div>
                    <span className="eyebrow">Registry Management</span>
                    <h2>Organizations Directory & Status</h2>
                  </div>
                  <button
                    type="button"
                    className="admin-btn primary"
                    onClick={() => {
                      setAddInstOpen(true);
                      setAddInstError("");
                    }}
                  >
                    + Add Institution
                  </button>
                </div>

                <div className="admin-search-bar">
                  <input
                    type="search"
                    className="admin-search-input"
                    placeholder="Search by organization name, email, domain, or CAC number..."
                    value={dirSearch}
                    onChange={(e) => setDirSearch(e.target.value)}
                  />
                  <select
                    className="admin-select"
                    value={dirType}
                    onChange={(e) => setDirType(e.target.value as any)}
                  >
                    <option value="all">All Entity Types</option>
                    <option value="business">Businesses Only</option>
                    <option value="institution">Institutions Only</option>
                  </select>
                  <select
                    className="admin-select"
                    value={dirStatus}
                    onChange={(e) => setDirStatus(e.target.value as any)}
                  >
                    <option value="all">All Statuses</option>
                    <option value="verified">Verified</option>
                    <option value="pending">Pending</option>
                    <option value="returned">Returned</option>
                    <option value="rejected">Rejected</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </div>

                {/* Directory Table */}
                <div className="admin-table-container">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Organization</th>
                        <th>Type</th>
                        <th>Owner Email</th>
                        <th>Status</th>
                        <th>Map Publication</th>
                        <th>Units / Depts</th>
                        <th style={{ textAlign: "right" }}>Administrative Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredDirectoryOrgs.length === 0 ? (
                        <tr>
                          <td colSpan={7} style={{ textAlign: "center", padding: "30px", color: "#525252" }}>
                            No organizations found matching search criteria.
                          </td>
                        </tr>
                      ) : (
                        filteredDirectoryOrgs.map((org) => {
                          const isVerified = org.verificationStatus === "verified";
                          const isSuspended = org.verificationStatus === "suspended";
                          return (
                            <tr key={org.id}>
                              <td>
                                <strong>{org.name}</strong>
                                {org.metadata?.flaggedDuplicate && (
                                  <span style={{ marginLeft: "6px", color: "#a80320", fontSize: "11px", fontWeight: 700 }}>
                                    ⚠ Flagged
                                  </span>
                                )}
                                <div style={{ fontSize: "11px", color: "#525252", fontFamily: "monospace" }}>{org.id}</div>
                              </td>
                              <td>
                                <span className={`admin-badge type-${org.type}`}>{org.type}</span>
                              </td>
                              <td>{org.ownerEmail}</td>
                              <td>
                                <span className={`admin-badge ${org.verificationStatus}`}>{org.verificationStatus}</span>
                              </td>
                              <td>
                                {org.type === "business" ? (
                                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                    <span
                                      className="admin-badge"
                                      style={{
                                        background: org.published ? "#f5f5f5" : "#f5f5f5",
                                        borderColor: org.published ? "#e5e5e5" : "#e5e5e5",
                                        color: org.published ? "#0a0a0a" : "#525252",
                                      }}
                                    >
                                      {org.published ? "Published" : "Unpublished"}
                                    </span>
                                    <button
                                      className="admin-btn outline"
                                      style={{ padding: "3px 8px", fontSize: "10.5px" }}
                                      onClick={() => handleTogglePublication(org)}
                                      title={
                                        !isVerified
                                          ? "Boundary rule: Only verified businesses can publish branches"
                                          : "Toggle publication on public map"
                                      }
                                    >
                                      {org.published ? "Unpublish" : "Publish"}
                                    </button>
                                  </div>
                                ) : (
                                  <span style={{ color: "#6b6b6b", fontSize: "11.5px" }}>N/A (Institution)</span>
                                )}
                              </td>
                              <td>
                                {org.type === "business"
                                  ? `${org.units.length} branches/units`
                                  : `${org.departments.length} departments`}
                              </td>
                              <td style={{ textAlign: "right" }}>
                                <div style={{ display: "inline-flex", gap: "6px", justifyContent: "flex-end" }}>
                                  <button
                                    className="admin-btn outline"
                                    onClick={() => {
                                      setSelectedOrgId(org.id);
                                      setActiveTab("queue");
                                    }}
                                  >
                                    Inspect
                                  </button>

                                  {org.type === "institution" && (
                                    <button
                                      type="button"
                                      className="admin-btn primary"
                                      onClick={() => {
                                        setPaymentModalOrg(org);
                                        setPaymentAmount(250000);
                                        setPaymentReceiptRef(`REC-${org.name.slice(0, 3).toUpperCase()}-${Date.now().toString().slice(-4)}`);
                                        setPaymentNotes("");
                                        setPaymentError("");
                                      }}
                                    >
                                      Record Payment
                                    </button>
                                  )}

                                  {!isSuspended ? (
                                    <button
                                      className="admin-btn danger"
                                      onClick={() => setSuspendModal({ orgId: org.id, name: org.name })}
                                    >
                                      Suspend
                                    </button>
                                  ) : (
                                    <button
                                      className="admin-btn success"
                                      onClick={() => setRestoreModal({ orgId: org.id, name: org.name })}
                                    >
                                      Restore
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB: UNIVERSITY LOGBOOK TEMPLATES */}
          {activeTab === "templates" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
              {/* Header Policy Box */}
              <div
                className="admin-boundary-box"
                style={{
                  background: "#ffffff",
                  borderColor: "#e5e5e5",
                  borderLeftColor: "#8a8a8a",
                  color: "#0a0a0a",
                }}
              >
                <strong style={{ color: "#0a0a0a" }}>
                  🏛 Assisted School Onboarding &amp; University Template Management:
                </strong>{" "}
                Platform Verification Admins register, preview, publish, and assign faithfully implemented
                logbook templates. Uploading a scanned blank logbook PDF records an audited source reference;
                trusted executable layouts enter strictly through reviewed application code renderers.
                Template updates do NOT silently mutate historical or signed student records.
              </div>

              {/* Institution Selector & Current Assignment Overview */}
              <div className="admin-panel" style={{ margin: 0 }}>
                <div className="admin-panel-head">
                  <div>
                    <span className="eyebrow">Target Institution</span>
                    <h2 style={{ fontSize: "18px" }}>Select University / Institution</h2>
                  </div>
                  <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                    <label style={{ fontSize: "13px", fontWeight: 600, color: "#0a0a0a" }}>
                      Institution:
                    </label>
                    <select
                      className="admin-select"
                      value={templateInstId}
                      onChange={(e) => {
                        setTemplateInstId(e.target.value);
                        setSelectedDraftId("");
                      }}
                      style={{ minWidth: "280px" }}
                    >
                      {state.organizations
                        .filter((o) => o.type === "institution")
                        .map((inst) => (
                          <option key={inst.id} value={inst.id}>
                            {inst.name} ({inst.id})
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                {(() => {
                  const targetInst = state.organizations.find((o) => o.id === templateInstId);
                  const instTemplates = state.templates.filter(
                    (t) => t.institutionId === templateInstId || t.institutionId === "*"
                  );
                  const assignedTmpl = state.templates.find(
                    (t) => t.id === targetInst?.assignedTemplateId
                  );

                  return (
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "16px", marginTop: "12px" }}>
                      <div style={{ background: "#ffffff", padding: "12px 16px", borderRadius: "8px", border: "1px solid #e5e5e5" }}>
                        <span style={{ fontSize: "11px", color: "#525252", textTransform: "uppercase", fontWeight: 700 }}>
                          Selected Institution
                        </span>
                        <div style={{ fontWeight: 700, fontSize: "15px", color: "#0a0a0a", marginTop: "4px" }}>
                          {targetInst?.name ?? templateInstId}
                        </div>
                        <div style={{ fontSize: "12px", color: "#525252", marginTop: "2px" }}>
                          Domain: {targetInst?.metadata?.schoolDomain || "N/A"}
                        </div>
                      </div>

                      <div style={{ background: "#ffffff", padding: "12px 16px", borderRadius: "8px", border: "1px solid #e5e5e5" }}>
                        <span style={{ fontSize: "11px", color: "#525252", textTransform: "uppercase", fontWeight: 700 }}>
                          Assigned Logbook Template
                        </span>
                        <div style={{ fontWeight: 700, fontSize: "15px", color: "#0a0a0a", marginTop: "4px" }}>
                          {assignedTmpl ? `${assignedTmpl.name} (v${assignedTmpl.version})` : "SIWIT Standard Fallback (v1)"}
                        </div>
                        <div style={{ fontSize: "12px", color: "#6b6b6b", marginTop: "2px" }}>
                          {assignedTmpl ? `ID: ${assignedTmpl.id}` : "Using generic fallback"}
                        </div>
                      </div>

                      <div style={{ background: "#ffffff", padding: "12px 16px", borderRadius: "8px", border: "1px solid #e5e5e5" }}>
                        <span style={{ fontSize: "11px", color: "#525252", textTransform: "uppercase", fontWeight: 700 }}>
                          Available Templates
                        </span>
                        <div style={{ fontWeight: 700, fontSize: "15px", color: "#0a0a0a", marginTop: "4px" }}>
                          {instTemplates.length} registered
                        </div>
                        <div style={{ fontSize: "12px", color: "#525252", marginTop: "2px" }}>
                          {instTemplates.filter((t) => t.status === "published").length} published
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Two Workflow Panels: Upload Scan & Register Code Renderer */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))", gap: "20px" }}>
                {/* 1. Upload Scan Reference Form */}
                <div className="admin-panel" style={{ margin: 0 }}>
                  <div className="admin-panel-head">
                    <div>
                      <span className="eyebrow">Step 1: Source Ingestion</span>
                      <h3 style={{ fontSize: "16px", margin: 0 }}>Attach Blank Reference Scan</h3>
                    </div>
                  </div>

                  <form onSubmit={handleUploadScan} style={{ display: "flex", flexDirection: "column", gap: "12px", marginTop: "12px" }}>
                    <p style={{ fontSize: "12px", color: "#525252", margin: 0, lineHeight: 1.5 }}>
                      Upload the verified blank scanned logbook PDF or image bundle collected from the university.
                      File size limit: 50MB. This creates an audited draft reference awaiting code implementation.
                    </p>

                    <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 600 }}>
                      Scan File Name:
                      <input
                        type="text"
                        className="admin-search-input"
                        value={scanFileName}
                        onChange={(e) => setScanFileName(e.target.value)}
                        placeholder="e.g. caritas-logbook-scan-blank.pdf"
                        required
                      />
                    </label>

                    <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 600 }}>
                      File Size (MB):
                      <input
                        type="number"
                        step="0.1"
                        min="0.1"
                        max="50"
                        className="admin-search-input"
                        value={scanFileSizeMb}
                        onChange={(e) => setScanFileSizeMb(parseFloat(e.target.value) || 0)}
                        required
                      />
                    </label>

                    <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 600 }}>
                      Verification / Archival Notes:
                      <textarea
                        className="admin-search-input"
                        style={{ minHeight: "60px", resize: "vertical" }}
                        value={scanNotes}
                        onChange={(e) => setScanNotes(e.target.value)}
                        placeholder="e.g. Scanned official blank SIWES logbook provided by Dean"
                      />
                    </label>

                    <button type="submit" className="admin-btn primary" style={{ marginTop: "4px" }}>
                      Upload &amp; Record Source Draft
                    </button>
                  </form>
                </div>

                {/* 2. Register Code Renderer to Draft Form */}
                <div className="admin-panel" style={{ margin: 0 }}>
                  <div className="admin-panel-head">
                    <div>
                      <span className="eyebrow">Step 2: Connect Renderer</span>
                      <h3 style={{ fontSize: "16px", margin: 0 }}>Register Code Renderer to Draft</h3>
                    </div>
                  </div>

                  <form onSubmit={handleRegisterRenderer} style={{ display: "flex", flexDirection: "column", gap: "12px", marginTop: "12px" }}>
                    <p style={{ fontSize: "12px", color: "#525252", margin: 0, lineHeight: 1.5 }}>
                      Pair an ingested draft template with a registered executable React renderer component from
                      the reviewed application deployment. Promotes the draft to <code>draft_ready</code>.
                    </p>

                    {(() => {
                      const pendingDrafts = state.templates.filter(
                        (t) =>
                          t.institutionId === templateInstId &&
                          (t.status === "source_uploaded" || t.status === "renderer_not_implemented" || t.status === "draft_ready")
                      );

                      return (
                        <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 600 }}>
                          Select Draft Template:
                          <select
                            className="admin-select"
                            value={selectedDraftId}
                            onChange={(e) => setSelectedDraftId(e.target.value)}
                            required
                          >
                            <option value="">-- Select Draft Template --</option>
                            {pendingDrafts.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.name} ({d.id}) - {d.status}
                              </option>
                            ))}
                          </select>
                        </label>
                      );
                    })()}

                    <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 600 }}>
                      Registered Application Renderer Key:
                      <select
                        className="admin-select"
                        value={selectedRendererKey}
                        onChange={(e) => setSelectedRendererKey(e.target.value)}
                        required
                      >
                        <option value="">-- Select Code Renderer --</option>
                        {listRegisteredRendererKeys().map((key) => (
                          <option key={key} value={key}>
                            {key}
                          </option>
                        ))}
                      </select>
                    </label>

                    <div style={{ fontSize: "11px", color: "#525252", background: "#ffffff", padding: "8px 12px", borderRadius: "6px" }}>
                      Registered in Codebase: <code>{listRegisteredRendererKeys().join(", ")}</code>
                    </div>

                    <button type="submit" className="admin-btn primary" style={{ marginTop: "4px" }}>
                      Connect Renderer &amp; Mark Draft Ready
                    </button>
                  </form>
                </div>
              </div>

              {/* Templates Catalog Table */}
              <div className="admin-panel" style={{ margin: 0 }}>
                <div className="admin-panel-head">
                  <div>
                    <span className="eyebrow">Institutional Templates</span>
                    <h3 style={{ fontSize: "16px", margin: 0 }}>Templates Catalog &amp; Publication</h3>
                  </div>
                </div>

                <div className="admin-table-container" style={{ marginTop: "14px" }}>
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Template ID &amp; Name</th>
                        <th>Ver.</th>
                        <th>Lifecycle Status</th>
                        <th>Approval</th>
                        <th>Renderer Key</th>
                        <th>Source Reference</th>
                        <th style={{ textAlign: "right" }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(() => {
                        const targetInst = state.organizations.find((o) => o.id === templateInstId);
                        const templates = state.templates.filter(
                          (t) => t.institutionId === templateInstId || t.institutionId === "*"
                        );

                        if (templates.length === 0) {
                          return (
                            <tr>
                              <td colSpan={7} style={{ textAlign: "center", color: "#525252", padding: "20px" }}>
                                No templates found for this institution. Upload a reference scan above to begin.
                              </td>
                            </tr>
                          );
                        }

                        return templates.map((tmpl) => {
                          const isAssigned = targetInst?.assignedTemplateId === tmpl.id;

                          return (
                            <tr key={tmpl.id}>
                              <td>
                                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                  <strong>{tmpl.name}</strong>
                                  {isAssigned && (
                                    <span className="admin-badge verified" style={{ fontSize: "10px", padding: "2px 6px" }}>
                                      ★ Assigned Default
                                    </span>
                                  )}
                                </div>
                                <div style={{ fontSize: "11px", color: "#525252", fontFamily: "monospace", marginTop: "2px" }}>
                                  {tmpl.id} {tmpl.institutionId === "*" && "(Generic)"}
                                </div>
                              </td>

                              <td style={{ fontWeight: 600 }}>v{tmpl.version}</td>

                              <td>
                                <span
                                  className={`admin-badge ${
                                    tmpl.status === "published"
                                      ? "verified"
                                      : tmpl.status === "draft_ready"
                                      ? "pending"
                                      : tmpl.status === "retired"
                                      ? "suspended"
                                      : "returned"
                                  }`}
                                >
                                  {tmpl.status}
                                </span>
                              </td>

                              <td>
                                <span
                                  className={`admin-badge ${
                                    tmpl.approvalStatus === "platform_published"
                                      ? "verified"
                                      : tmpl.approvalStatus === "school_approved"
                                      ? "pending"
                                      : "returned"
                                  }`}
                                >
                                  {tmpl.approvalStatus}
                                </span>
                              </td>

                              <td>
                                <code style={{ fontSize: "11px", background: "#f5f5f5", padding: "2px 6px", borderRadius: "4px" }}>
                                  {tmpl.rendererKey}
                                </code>
                              </td>

                              <td style={{ fontSize: "12px", color: "#0a0a0a" }}>
                                {tmpl.sourceReference ? (
                                  <div>
                                    <span style={{ fontWeight: 500 }}>{tmpl.sourceReference.fileName}</span>
                                    <div style={{ fontSize: "11px", color: "#6b6b6b" }}>
                                      {(tmpl.sourceReference.fileSize / (1024 * 1024)).toFixed(1)} MB &bull; {tmpl.sourceReference.uploadedAt?.slice(0, 10)}
                                    </div>
                                  </div>
                                ) : (
                                  <span style={{ color: "#6b6b6b", fontStyle: "italic" }}>Code fixture</span>
                                )}
                              </td>

                              <td style={{ textAlign: "right" }}>
                                <div style={{ display: "flex", gap: "6px", justifyContent: "flex-end", flexWrap: "wrap" }}>
                                  <button
                                    className="admin-btn outline"
                                    style={{ padding: "4px 8px", fontSize: "11px" }}
                                    onClick={() => setAdminPreviewTemplate(tmpl)}
                                  >
                                    Preview Blank
                                  </button>

                                  {tmpl.status === "draft_ready" && (
                                    <button
                                      className="admin-btn success"
                                      style={{ padding: "4px 8px", fontSize: "11px" }}
                                      onClick={() => handleAdminPublishTemplate(tmpl.id)}
                                    >
                                      Publish (Admin)
                                    </button>
                                  )}

                                  {tmpl.status === "published" && !isAssigned && (
                                    <button
                                      className="admin-btn primary"
                                      style={{ padding: "4px 8px", fontSize: "11px" }}
                                      onClick={() => handleAdminAssignTemplate(tmpl.id)}
                                    >
                                      Assign Default
                                    </button>
                                  )}

                                  {tmpl.status === "published" && (
                                    <button
                                      className="admin-btn danger"
                                      style={{ padding: "4px 8px", fontSize: "11px" }}
                                      onClick={() => handleAdminRetireTemplate(tmpl.id)}
                                    >
                                      Retire
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        });
                      })()}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* In-Progress Student Template Migration */}
              <div className="admin-panel" style={{ margin: 0 }}>
                <div className="admin-panel-head">
                  <div>
                    <span className="eyebrow">Version Pinning &amp; Migration</span>
                    <h3 style={{ fontSize: "16px", margin: 0 }}>In-Progress Student Template Migration</h3>
                  </div>
                </div>

                <div style={{ fontSize: "12.5px", color: "#0a0a0a", lineHeight: 1.5, marginTop: "8px" }}>
                  Active student training records are pinned to a specific template version when enrolled.
                  If an institution updates its official layout mid-stream, students with in-progress logbooks
                  can be safely migrated with an audited administrative justification.
                  <strong> Completed and digitally signed logbooks are permanently immutable and cannot be migrated.</strong>
                </div>

                <div className="admin-table-container" style={{ marginTop: "14px" }}>
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Student Name &amp; Email</th>
                        <th>Matric / Dept</th>
                        <th>Pinned Template ID</th>
                        <th>Ver.</th>
                        <th>Training Status</th>
                        <th style={{ textAlign: "right" }}>Migration Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(() => {
                        const students = state.rosterRecords.filter(
                          (r) => r.institutionId === templateInstId
                        );

                        if (students.length === 0) {
                          return (
                            <tr>
                              <td colSpan={6} style={{ textAlign: "center", color: "#525252", padding: "20px" }}>
                                No rostered students found for this institution.
                              </td>
                            </tr>
                          );
                        }

                        return students.map((student) => {
                          const isCompleted = state.signOffs?.some(
                            (s) => s.studentEmail.toLowerCase() === student.email.toLowerCase()
                          );

                          return (
                            <tr key={student.email}>
                              <td>
                                <strong>{student.fullName}</strong>
                                <div style={{ fontSize: "11px", color: "#525252" }}>{student.email}</div>
                              </td>

                              <td style={{ fontSize: "12px" }}>
                                <div>{student.matricNumber}</div>
                                <div style={{ color: "#525252" }}>{student.department}</div>
                              </td>

                              <td>
                                <code style={{ fontSize: "11px", background: "#f5f5f5", padding: "2px 6px", borderRadius: "4px" }}>
                                  {student.pinnedTemplateId || "tmpl-siwit-standard-v1"}
                                </code>
                              </td>

                              <td style={{ fontWeight: 600 }}>
                                v{student.pinnedTemplateVersion || 1}
                              </td>

                              <td>
                                <span className={`admin-badge ${isCompleted ? "verified" : "pending"}`}>
                                  {isCompleted ? "Completed & Signed" : "In Progress"}
                                </span>
                              </td>

                              <td style={{ textAlign: "right" }}>
                                {isCompleted ? (
                                  <span style={{ fontSize: "11px", color: "#6b6b6b", fontStyle: "italic" }}>
                                    Snapshot Locked
                                  </span>
                                ) : (
                                  <button
                                    className="admin-btn outline"
                                    style={{ padding: "4px 10px", fontSize: "11px" }}
                                    onClick={() => {
                                      setMigrationStudentEmail(student.email);
                                      setMigrationTargetTmplId(
                                        state.organizations.find((o) => o.id === templateInstId)?.assignedTemplateId || ""
                                      );
                                      setMigrationReason("");
                                      setMigrationError("");
                                      setMigrationModalOpen(true);
                                    }}
                                  >
                                    Migrate Template...
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        });
                      })()}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: VERIFICATION AUDIT TRAIL */}
          {activeTab === "audit" && (
            <div className="admin-panel">
              <div className="admin-panel-head">
                <div>
                  <span className="eyebrow">Immutable Governance Log</span>
                  <h2>Verification & Security Audit Trail</h2>
                </div>
                <div style={{ fontSize: "12px", color: "#525252", maxWidth: "420px", textAlign: "right" }}>
                  Every verification decision, suspension, restoration, and privileged support action is cryptographically hashed and logged.
                </div>
              </div>

              {/* Audit Filter */}
              <div className="admin-search-bar">
                <input
                  type="search"
                  className="admin-search-input"
                  placeholder="Search audit trail by actor, organization, reason, or action..."
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                />
                <select
                  className="admin-select"
                  value={auditActionFilter}
                  onChange={(e) => setAuditActionFilter(e.target.value)}
                >
                  <option value="all">All Audit Actions</option>
                  <option value="VERIFIED">Verified Decisions</option>
                  <option value="RETURNED">Returned Decisions</option>
                  <option value="REJECTED">Rejected Decisions</option>
                  <option value="SUSPENDED">Suspension Enforcement</option>
                  <option value="RESTORED">Restoration Audits</option>
                  <option value="SUPPORT">Exceptional Support Sessions</option>
                  <option value="PUBLISH">Publication Toggles</option>
                  <option value="INVITATION">Invitation Reissues</option>
                </select>
              </div>

              {/* Audit Table */}
              <div className="admin-table-container">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Timestamp (Lagos / WAT)</th>
                      <th>Admin / Actor</th>
                      <th>Target Organization</th>
                      <th>Action</th>
                      <th>Decision Reason & Justification</th>
                      <th>Corroborated Evidence / Scope</th>
                      <th>Audit Hash</th>
                    </tr>
                  </thead>
                  <tbody>
                    {combinedAuditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={7} style={{ textAlign: "center", padding: "30px", color: "#525252" }}>
                          No audit records match the selected filter.
                        </td>
                      </tr>
                    ) : (
                      combinedAuditLogs.map((log) => (
                        <tr key={log.id}>
                          <td style={{ whiteSpace: "nowrap", fontFamily: "monospace", fontSize: "11.5px" }}>
                            {formatLagosDateTime(log.timestamp)}
                          </td>
                          <td>
                            <strong>{log.actorEmail}</strong>
                          </td>
                          <td>{log.organizationName}</td>
                          <td>
                            <span
                              className="admin-badge"
                              style={{
                                background: log.action.includes("VERIF")
                                  ? "#f5f5f5"
                                  : log.action.includes("SUSPEND") || log.action.includes("REJECT")
                                  ? "#fadee0"
                                  : log.action.includes("SUPPORT")
                                  ? "#e6edfb"
                                  : "#edf2f4",
                                color: log.action.includes("VERIF")
                                  ? "#0a0a0a"
                                  : log.action.includes("SUSPEND") || log.action.includes("REJECT")
                                  ? "#832227"
                                  : log.action.includes("SUPPORT")
                                  ? "#25448c"
                                  : "#2f4650",
                              }}
                            >
                              {log.action}
                            </span>
                          </td>
                          <td style={{ maxWidth: "260px" }}>{log.details}</td>
                          <td style={{ maxWidth: "220px", fontSize: "11.5px", color: "#525252" }}>{log.evidence}</td>
                          <td style={{ fontFamily: "monospace", fontSize: "10.5px", color: "#525252" }}>
                            <code>sha256:{log.hash}</code>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: ADMINISTRATIVE SUPPORT & INTEGRATION STATUS */}
          {activeTab === "support" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
              {/* Top Warning Banner on Support Boundaries */}
              <div className="admin-boundary-box" style={{ background: "#f5f5f5", borderColor: "#e5e5e5", borderLeftColor: "#616161", color: "#0a0a0a" }}>
                <strong style={{ color: "#0a0a0a" }}>
                  ⚖ Strict Administrative Boundary (Account Contract §3, Platform Verification Admin):
                </strong>
                Platform administrators are provisioned privately. Platform administration conveys{" "}
                <strong>no unrestricted routine browsing of all student logbooks</strong> and{" "}
                <strong>no authority to silently sign or grade entries on behalf of others</strong>. Any exceptional support access must have an explicit scope, ticket reason, and permanent audit entry.
              </div>

              {/* Sub-panels in 2-column grid */}
              <div className="admin-support-grid">
                {/* 1. Invitation Recovery Support */}
                <div className="admin-panel" style={{ margin: 0 }}>
                  <div className="admin-panel-head">
                    <div>
                      <span className="eyebrow">Recovery Tooling</span>
                      <h2 style={{ fontSize: "18px" }}>Invitation Recovery Support</h2>
                    </div>
                  </div>
                  <p style={{ fontSize: "12.5px", color: "#525252", margin: "0 0 16px" }}>
                    Reissue or refresh expired and misplaced invitation claim tokens for invited institution staff and workplace supervisors.
                  </p>

                  <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                    {invitations.length === 0 ? (
                      <div style={{ padding: "20px", textAlign: "center", color: "#525252", fontSize: "12px" }}>
                        No invitations recorded in current system state.
                      </div>
                    ) : (
                      invitations.map((inv) => {
                        const org = organizations.find((o) => o.id === inv.organizationId);
                        const isExpired = inv.status === "expired" || inv.expiresAt < new Date().toISOString();
                        return (
                          <div
                            key={inv.id}
                            style={{
                              background: "#ffffff",
                              border: "1px solid #e5e5e5",
                              borderRadius: "10px",
                              padding: "14px",
                              display: "flex",
                              flexDirection: "column",
                              gap: "8px",
                            }}
                          >
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                              <span className={`admin-badge ${inv.status}`}>{inv.status}</span>
                              <small style={{ color: "#525252", fontSize: "11px" }}>
                                Expires: {new Date(inv.expiresAt).toLocaleDateString()}
                              </small>
                            </div>
                            <div style={{ fontSize: "13px", fontWeight: 700, color: "#0a0a0a" }}>
                              {inv.recipientEmail}
                            </div>
                            <div style={{ fontSize: "11.5px", color: "#525252" }}>
                              Role: <strong>{ROLE_LABELS[inv.role] ?? inv.role}</strong> • Org:{" "}
                              {org?.name ?? inv.organizationId}
                            </div>
                            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "4px" }}>
                              <code
                                style={{
                                  background: "#f5f5f5",
                                  padding: "3px 8px",
                                  borderRadius: "4px",
                                  fontSize: "11px",
                                  color: "#0a0a0a",
                                  flex: 1,
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                }}
                              >
                                {inv.token}
                              </code>
                              <button
                                className="admin-btn primary"
                                style={{ padding: "5px 10px", fontSize: "11px" }}
                                onClick={() => handleReissueInvitationCode(inv.id)}
                              >
                                Reissue Demo Code
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* 2. Exceptional Scoped Support Access */}
                <div className="admin-panel" style={{ margin: 0 }}>
                  <div className="admin-panel-head">
                    <div>
                      <span className="eyebrow">Controlled Escalation</span>
                      <h2 style={{ fontSize: "18px" }}>Exceptional Scoped Support Access</h2>
                    </div>
                  </div>
                  <p style={{ fontSize: "12.5px", color: "#525252", margin: "0 0 16px" }}>
                    Authorize a time-bounded administrative support session to assist with stuck department mapping or invitation delivery.
                  </p>

                  <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                    <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "11.5px", fontWeight: 700, color: "#0a0a0a" }}>
                      Target Resource Scope:
                      <input
                        type="text"
                        className="admin-search-input"
                        style={{ minHeight: "36px", fontSize: "12px" }}
                        value={supportScope}
                        onChange={(e) => setSupportScope(e.target.value)}
                        placeholder="e.g. caritas-uni / Computer Engineering"
                      />
                    </label>

                    <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "11.5px", fontWeight: 700, color: "#0a0a0a" }}>
                      Assisted User Email (Optional):
                      <input
                        type="email"
                        className="admin-search-input"
                        style={{ minHeight: "36px", fontSize: "12px" }}
                        value={supportUser}
                        onChange={(e) => setSupportUser(e.target.value)}
                        placeholder="e.g. school@example.test"
                      />
                    </label>

                    <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "11.5px", fontWeight: 700, color: "#0a0a0a" }}>
                      Mandatory Justification / Ticket Reference:
                      <textarea
                        className="admin-search-input"
                        style={{ minHeight: "70px", padding: "8px", fontSize: "12px", resize: "vertical" }}
                        value={supportReason}
                        onChange={(e) => setSupportReason(e.target.value)}
                        placeholder="State specific ticket number and reason (e.g. Ticket #SIW-9042: Assist coordinator with stuck department mapping)"
                      />
                    </label>

                    <button className="admin-btn primary" onClick={handleStartSupportSession}>
                      Authorize Scoped Support Session
                    </button>

                    {activeSupportSessions.length > 0 && (
                      <div style={{ marginTop: "12px", borderTop: "1px solid #e5e5e5", paddingTop: "12px" }}>
                        <span style={{ fontSize: "11px", fontWeight: 800, color: "#0a0a0a", textTransform: "uppercase" }}>
                          Active Recorded Sessions ({activeSupportSessions.length}):
                        </span>
                        {activeSupportSessions.map((s) => (
                          <div
                            key={s.id}
                            style={{
                              background: "#f5f5f5",
                              border: "1px solid #e5e5e5",
                              borderRadius: "8px",
                              padding: "10px",
                              marginTop: "6px",
                              fontSize: "11.5px",
                            }}
                          >
                            <strong>Scope: {s.targetScope}</strong>
                            <div style={{ color: "#525252" }}>{s.reason}</div>
                            <small style={{ color: "#6b6b6b", fontFamily: "monospace" }}>
                              {formatLagosDateTime(s.timestamp)} • sha:{s.hash}
                            </small>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* 3. System Status & Architecture Dashboard */}
                <div className="admin-panel" style={{ margin: 0 }}>
                  <div className="admin-panel-head">
                    <div>
                      <span className="eyebrow">Runtime Architecture</span>
                      <h2 style={{ fontSize: "18px" }}>Platform System Status</h2>
                    </div>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: "10px", fontSize: "12.5px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid #e5e5e5" }}>
                      <span>Next.js 16 (React 19) App Router</span>
                      <span className="admin-badge verified">● Operational</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid #e5e5e5" }}>
                      <span>Browser-Local Simulated Storage Engine</span>
                      <span className="admin-badge verified">● Active (58 Tests Passed)</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid #e5e5e5" }}>
                      <span>PostgreSQL & RLS Enforcement</span>
                      <span className="admin-badge pending">⏳ Pending Backend Service</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid #e5e5e5" }}>
                      <span>Ed25519 Server Signatures & TSA</span>
                      <span className="admin-badge pending">⏳ Pending Backend Service</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid #e5e5e5" }}>
                      <span>Brevo / Mailgun Transactional Gateway</span>
                      <span className="admin-badge pending">⏳ Pending Backend Service</span>
                    </div>
                  </div>

                  <div style={{ marginTop: "20px", paddingTop: "14px", borderTop: "1px solid #e5e5e5" }}>
                    <button className="admin-btn outline" onClick={handleResetContractState} style={{ width: "100%" }}>
                      🔄 Reset All Data to Demo Initial State
                    </button>
                  </div>
                </div>

                {/* 4. ITF Status (Industrial Training Fund) */}
                <div className="admin-panel" style={{ margin: 0, background: "#ffffff", borderColor: "#e5e5e5" }}>
                  <div className="admin-panel-head" style={{ borderColor: "#e5e5e5" }}>
                    <div>
                      <span className="eyebrow" style={{ color: "#0a0a0a" }}>Statutory Regulatory Alignment</span>
                      <h2 style={{ fontSize: "18px", color: "#0a0a0a" }}>ITF Integration Status</h2>
                    </div>
                    <span className="admin-badge" style={{ background: "#f5f5f5", border: "1px solid #e5e5e5", color: "#0a0a0a" }}>
                      Future Preview / Demonstration
                    </span>
                  </div>

                  <div style={{ fontSize: "12.5px", color: "#0a0a0a", lineHeight: 1.55 }}>
                    <p style={{ margin: "0 0 12px" }}>
                      <strong>Small-Business Pilot & Academic Verification Phase:</strong>
                    </p>
                    <p style={{ margin: "0 0 10px" }}>
                      The platform currently coordinates small businesses, enterprise multi-branch employers, and pilot universities under standard SIWES logbook conventions.
                    </p>
                    <p style={{ margin: "0 0 10px" }}>
                      Official Industrial Training Fund (ITF) Form 8 digital transmission, ITF area office verification, and direct inspectorate access are scheduled for national integration in Phase 3.
                    </p>
                    <p style={{ margin: 0, fontStyle: "italic", color: "#525252" }}>
                      Note: This demonstration prototype truthfully models the local university and workplace supervisor signing boundaries without simulating or claiming live government API connections.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
      </div>

      {/* Audited Suspension Modal */}
      {suspendModal && (
        <div className="admin-modal-backdrop" role="dialog" aria-modal="true">
          <div className="admin-modal">
            <h3 style={{ color: "#a80320" }}>⚠ Audited Organization Suspension</h3>
            <p>
              You are about to enforce a formal suspension on <strong>{suspendModal.name}</strong>.
            </p>
            <div className="admin-boundary-box" style={{ background: "#fdecee", borderColor: "#d90429", color: "#a80320", margin: "0 0 16px" }}>
              <strong>Impact of Suspension:</strong>
              <ul>
                <li>Blocks all new student placement requests and intake.</li>
                <li>Prevents workplace supervisors from issuing trusted logbook sign-offs.</li>
                <li>Restricts staff operational access until restored.</li>
              </ul>
            </div>
            <label style={{ display: "flex", flexDirection: "column", gap: "6px", fontSize: "12px", fontWeight: 700, color: "#0a0a0a" }}>
              Mandatory Suspension Reason (Recorded in Immutable Audit Trail):
              <textarea
                className="admin-search-input"
                style={{ minHeight: "80px", padding: "8px", fontSize: "12px", resize: "vertical" }}
                value={suspendReason}
                onChange={(e) => setSuspendReason(e.target.value)}
                placeholder="State specific compliance or regulatory inquiry grounds..."
              />
            </label>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "20px" }}>
              <button
                className="admin-btn outline"
                onClick={() => {
                  setSuspendModal(null);
                  setSuspendReason("");
                }}
              >
                Cancel
              </button>
              <button className="admin-btn danger" onClick={handleSuspendConfirm}>
                Confirm Suspension
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Audited Restoration Modal */}
      {restoreModal && (
        <div className="admin-modal-backdrop" role="dialog" aria-modal="true">
          <div className="admin-modal">
            <h3 style={{ color: "#0a0a0a" }}>✓ Audited Organization Restoration</h3>
            <p>
              You are about to restore <strong>{restoreModal.name}</strong> back to verified status.
            </p>
            <label style={{ display: "flex", flexDirection: "column", gap: "6px", fontSize: "12px", fontWeight: 700, color: "#0a0a0a" }}>
              Mandatory Restoration Reason (Recorded in Immutable Audit Trail):
              <textarea
                className="admin-search-input"
                style={{ minHeight: "80px", padding: "8px", fontSize: "12px", resize: "vertical" }}
                value={restoreReason}
                onChange={(e) => setRestoreReason(e.target.value)}
                placeholder="State resolution of previous inquiry or cleared compliance..."
              />
            </label>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "20px" }}>
              <button
                className="admin-btn outline"
                onClick={() => {
                  setRestoreModal(null);
                  setRestoreReason("");
                }}
              >
                Cancel
              </button>
              <button className="admin-btn success" onClick={handleRestoreConfirm}>
                Confirm Restoration
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Institution Modal */}
      {addInstOpen && (
        <div className="admin-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setAddInstOpen(false)}>
          <div className="admin-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: "560px" }}>
            <h3 style={{ color: "#0a0a0a" }}>🏛️ Add New Institution</h3>
            <p style={{ fontSize: "12px", color: "#525252" }}>
              Provision an accredited university, polytechnic, or college of education. The designated administrator will receive ownership upon signing in.
            </p>

            <form onSubmit={handleAddInstitutionSubmit} style={{ display: "flex", flexDirection: "column", gap: "12px", marginTop: "12px" }}>
              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 700, color: "#0a0a0a" }}>
                School Name *
                <input
                  type="text"
                  required
                  className="admin-search-input"
                  value={newSchoolName}
                  onChange={(e) => setNewSchoolName(e.target.value)}
                  placeholder="e.g. University of Ibadan"
                />
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 700, color: "#0a0a0a" }}>
                Official Contact Email *
                <input
                  type="email"
                  required
                  className="admin-search-input"
                  value={newOfficialContactEmail}
                  onChange={(e) => setNewOfficialContactEmail(e.target.value)}
                  placeholder="e.g. registrar@ui.edu.ng"
                />
              </label>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 700, color: "#0a0a0a" }}>
                  Intended Administrator Name *
                  <input
                    type="text"
                    required
                    className="admin-search-input"
                    value={newIntendedOwnerName}
                    onChange={(e) => setNewIntendedOwnerName(e.target.value)}
                    placeholder="e.g. Prof. A. Adebayo"
                  />
                </label>

                <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 700, color: "#0a0a0a" }}>
                  Intended Administrator Email *
                  <input
                    type="email"
                    required
                    className="admin-search-input"
                    value={newIntendedOwnerEmail}
                    onChange={(e) => setNewIntendedOwnerEmail(e.target.value)}
                    placeholder="e.g. dean.siwes@ui.edu.ng"
                  />
                </label>
              </div>

              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 700, color: "#0a0a0a" }}>
                Official Domain / Website (Optional)
                <input
                  type="text"
                  className="admin-search-input"
                  value={newSchoolDomain}
                  onChange={(e) => setNewSchoolDomain(e.target.value)}
                  placeholder="e.g. ui.edu.ng"
                />
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 700, color: "#0a0a0a" }}>
                Authority Evidence Record (Optional)
                <input
                  type="text"
                  className="admin-search-input"
                  value={newEvidenceRecord}
                  onChange={(e) => setNewEvidenceRecord(e.target.value)}
                  placeholder="e.g. Senate Appointment Letter ref SA/2026/01"
                />
              </label>

              {addInstError && (
                <div style={{ padding: "8px 12px", background: "#fdecee", border: "1px solid #d90429", borderRadius: "8px", color: "#a80320", fontSize: "12px" }}>
                  ⚠ {addInstError}
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "12px" }}>
                <button
                  type="button"
                  className="admin-btn outline"
                  onClick={() => setAddInstOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="admin-btn primary">
                  Create Institution &amp; Provision Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Team Payment Modal */}
      {paymentModalOrg && (
        <div className="admin-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setPaymentModalOrg(null)}>
          <div className="admin-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: "520px" }}>
            <h3 style={{ color: "#0a0a0a" }}>💳 Record Team Payment</h3>
            <p style={{ fontSize: "12px", color: "#525252" }}>
              Record official bank transfer or offline team payment for <strong>{paymentModalOrg.name}</strong>.
            </p>

            <form onSubmit={handleRecordPaymentSubmit} style={{ display: "flex", flexDirection: "column", gap: "12px", marginTop: "12px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 700, color: "#0a0a0a" }}>
                  Amount (NGN) *
                  <input
                    type="number"
                    required
                    min={1}
                    className="admin-search-input"
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(Number(e.target.value))}
                  />
                </label>

                <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 700, color: "#0a0a0a" }}>
                  Payment Method *
                  <select
                    className="admin-select"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as any)}
                  >
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="direct_deposit">Direct Deposit</option>
                    <option value="cheque">Cheque</option>
                    <option value="pos">POS</option>
                    <option value="other">Other</option>
                  </select>
                </label>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 700, color: "#0a0a0a" }}>
                  Received Date *
                  <input
                    type="date"
                    required
                    className="admin-search-input"
                    value={paymentReceivedDate}
                    onChange={(e) => setPaymentReceivedDate(e.target.value)}
                  />
                </label>

                <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 700, color: "#0a0a0a" }}>
                  Receipt / Reference *
                  <input
                    type="text"
                    required
                    className="admin-search-input"
                    value={paymentReceiptRef}
                    onChange={(e) => setPaymentReceiptRef(e.target.value)}
                    placeholder="e.g. CBN/REV/2026/0912"
                  />
                </label>
              </div>

              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 700, color: "#0a0a0a" }}>
                Notes / Audit Remarks (Optional)
                <textarea
                  className="admin-search-input"
                  style={{ minHeight: "60px", resize: "vertical" }}
                  value={paymentNotes}
                  onChange={(e) => setPaymentNotes(e.target.value)}
                  placeholder="e.g. 2026/2027 institutional subscription confirmed via treasury teller"
                />
              </label>

              <div style={{ padding: "8px 12px", background: "#f5f5f5", border: "1px solid #e5e5e5", borderRadius: "8px", fontSize: "11.5px", color: "#0a0a0a" }}>
                ℹ <strong>Note on early renewal:</strong> Early renewal preserves remaining paid time.
              </div>

              {paymentError && (
                <div style={{ padding: "8px 12px", background: "#fdecee", border: "1px solid #d90429", borderRadius: "8px", color: "#a80320", fontSize: "12px" }}>
                  ⚠ {paymentError}
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "12px" }}>
                <button
                  type="button"
                  className="admin-btn outline"
                  onClick={() => setPaymentModalOrg(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="admin-btn success">
                  Record Payment &amp; Activate Entitlement
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Template Preview Modal */}
      {adminPreviewTemplate && (
        <div
          className="admin-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setAdminPreviewTemplate(null)}
          style={{ zIndex: 1100 }}
        >
          <div
            className="admin-modal"
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: "960px",
              width: "95%",
              maxHeight: "92vh",
              display: "flex",
              flexDirection: "column",
              padding: 0,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                padding: "16px 24px",
                borderBottom: "1px solid #e5e5e5",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                background: "#ffffff",
              }}
            >
              <div>
                <span className="eyebrow" style={{ color: "#0a0a0a" }}>PLATFORM ADMIN PREVIEW (FICTIONAL DATA)</span>
                <h3 style={{ margin: "2px 0 0", fontSize: "18px", color: "#0a0a0a" }}>
                  {adminPreviewTemplate.name} (v{adminPreviewTemplate.version})
                </h3>
                <span style={{ fontSize: "12px", color: "#525252" }}>
                  Renderer: <code>{adminPreviewTemplate.rendererKey}</code> &bull; Status: {adminPreviewTemplate.status} &bull; Approval: {adminPreviewTemplate.approvalStatus}
                </span>
              </div>
              <button
                type="button"
                className="admin-btn outline"
                style={{ padding: "6px 14px" }}
                onClick={() => setAdminPreviewTemplate(null)}
              >
                Close Preview
              </button>
            </div>

            <div style={{ flex: 1, overflowY: "auto", padding: "20px", background: "#f5f5f5" }}>
              <div
                style={{
                  maxWidth: "800px",
                  margin: "0 auto",
                  background: "#ffffff",
                  padding: "24px",
                  boxShadow: "0 4px 16px rgba(0,0,0,0.08)",
                  borderRadius: "8px",
                }}
              >
                {(() => {
                  const sampleState = initialDemoState();
                  return (
                    <LogbookDocument
                      state={{
                        ...sampleState,
                        student: {
                          ...sampleState.student,
                          institution: adminPreviewTemplate.branding.institutionName,
                        },
                      }}
                      evidence={[]}
                      role="student"
                      readonly={true}
                      pinnedTemplateId={adminPreviewTemplate.id}
                      pinnedTemplateVersion={adminPreviewTemplate.version}
                    />
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Student Migration Modal */}
      {migrationModalOpen && (
        <div
          className="admin-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setMigrationModalOpen(false)}
        >
          <div className="admin-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: "540px" }}>
            <h3 style={{ color: "#0a0a0a" }}>🔄 Migrate Student Template</h3>
            <p style={{ fontSize: "12.5px", color: "#0a0a0a" }}>
              Migrate in-progress student record <strong>{migrationStudentEmail}</strong> to a published template version.
              An immutable audit log entry will be permanently written.
            </p>

            <div
              className="admin-boundary-box"
              style={{
                background: "#f5f5f5",
                borderColor: "#e5e5e5",
                borderLeftColor: "#8a8a8a",
                color: "#0a0a0a",
                margin: "10px 0 16px",
                fontSize: "12px",
              }}
            >
              <strong>Policy Guard:</strong> Only in-progress logbooks may be migrated. Completed and signed training records retain their historical snapshot forever.
            </div>

            <form onSubmit={handleMigrateStudentSubmit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 700, color: "#0a0a0a" }}>
                Target Template:
                <select
                  className="admin-select"
                  value={migrationTargetTmplId}
                  onChange={(e) => setMigrationTargetTmplId(e.target.value)}
                  required
                >
                  <option value="">-- Select Target Template --</option>
                  {state.templates
                    .filter(
                      (t) =>
                        t.status === "published" &&
                        (t.institutionId === templateInstId || t.institutionId === "*")
                    )
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} (v{t.version}) - {t.id}
                      </option>
                    ))}
                </select>
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "12px", fontWeight: 700, color: "#0a0a0a" }}>
                Administrative Justification / Reason:
                <textarea
                  className="admin-search-input"
                  style={{ minHeight: "75px", resize: "vertical" }}
                  placeholder="e.g. Dean requested all 2026 intake students be aligned to newly approved Caritas v1 format"
                  value={migrationReason}
                  onChange={(e) => setMigrationReason(e.target.value)}
                  required
                />
              </label>

              {migrationError && (
                <div style={{ padding: "8px 12px", background: "#fdecee", border: "1px solid #d90429", borderRadius: "6px", color: "#a80320", fontSize: "12px" }}>
                  ⚠ {migrationError}
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px" }}>
                <button
                  type="button"
                  className="admin-btn outline"
                  onClick={() => setMigrationModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="admin-btn primary">
                  Confirm Audited Migration
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Role Switcher Modal */}
      {switcherOpen && (
        <div className="admin-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setSwitcherOpen(false)}>
          <div className="admin-modal" onClick={(e) => e.stopPropagation()}>
            <h3>Explore Other Roles & Dashboards</h3>
            <p>
              Switch perspective to present the full end-to-end industrial training flow across different stakeholder dashboards.
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <Link
                href="/student"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "12px",
                  padding: "12px",
                  background: "#ffffff",
                  border: "1px solid #e5e5e5",
                  borderRadius: "10px",
                  color: "#0a0a0a",
                  textDecoration: "none",
                }}
              >
                <span style={{ fontSize: "20px" }}>🎓</span>
                <div>
                  <strong>Student Dashboard</strong>
                  <div style={{ fontSize: "11px", color: "#525252" }}>Daily training entries, date-based attendance claims, report export</div>
                </div>
              </Link>

              <Link
                href="/workplace"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "12px",
                  padding: "12px",
                  background: "#ffffff",
                  border: "1px solid #e5e5e5",
                  borderRadius: "10px",
                  color: "#0a0a0a",
                  textDecoration: "none",
                }}
              >
                <span style={{ fontSize: "20px" }}>💼</span>
                <div>
                  <strong>Workplace Supervisor / Business Management</strong>
                  <div style={{ fontSize: "11px", color: "#525252" }}>Weekly logbook review, branch supervisor delegation, intake queues</div>
                </div>
              </Link>

              <Link
                href="/institution"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "12px",
                  padding: "12px",
                  background: "#ffffff",
                  border: "1px solid #e5e5e5",
                  borderRadius: "10px",
                  color: "#0a0a0a",
                  textDecoration: "none",
                }}
              >
                <span style={{ fontSize: "20px" }}>🏫</span>
                <div>
                  <strong>Institution Owner / Staff Dashboard</strong>
                  <div style={{ fontSize: "11px", color: "#525252" }}>Student roster management, department access managers, visiting officers</div>
                </div>
              </Link>
            </div>

            <div style={{ marginTop: "18px", textAlign: "right" }}>
              <button className="admin-btn outline" onClick={() => setSwitcherOpen(false)}>
                Close Switcher
              </button>
            </div>
          </div>
        </div>
      )}
    </ManagementShell>
  );
}
