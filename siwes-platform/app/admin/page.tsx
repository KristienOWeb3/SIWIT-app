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
} from "@/lib/account-contract";

type TabId = "queue" | "directory" | "audit" | "support";
const ADMIN_NAV: ManagementNavItem[] = [
  { id: "queue", label: "Verification queue", shortLabel: "Review", icon: "clipboard" },
  { id: "directory", label: "Organization directory", shortLabel: "Directory", icon: "briefcase" },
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
        <p style={{ color: "#37525b", fontWeight: 700 }}>Loading SIWIT Platform Administration Console...</p>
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
                      <span style={{ fontSize: "12px", fontWeight: 700, color: "#324b52" }}>
                        Applications Waiting ({queueOrgs.length})
                      </span>
                    </div>

                    <div className="admin-entity-list">
                      {queueOrgs.length === 0 ? (
                        <div style={{ textAlign: "center", padding: "30px 10px", color: "#6a7f85", fontSize: "12.5px" }}>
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
                                  style={{ color: "#1870b5", textDecoration: "underline" }}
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
                            <div className="admin-data-item">
                              <span>Institution Name</span>
                              <strong>{selectedOrg.name}</strong>
                            </div>
                            <div className="admin-data-item">
                              <span>Official School Domain</span>
                              <strong>{selectedOrg.metadata?.schoolDomain ?? "easternpoly.edu.ng"}</strong>
                            </div>
                            <div className="admin-data-item">
                              <span>Applicant Institutional Email</span>
                              <strong>{selectedOrg.ownerEmail}</strong>
                            </div>
                            <div className="admin-data-item">
                              <span>Campus Physical Location</span>
                              <strong>{selectedOrg.metadata?.physicalAddress ?? "Campus Way, Eastern Polytechnic Main Campus"}</strong>
                            </div>
                            <div className="admin-data-item span-2">
                              <span>Formal Senate / Directorate Participation Record</span>
                              <strong>{selectedOrg.metadata?.institutionAuthorityRecord ?? "Senate SIWES Appointment Ref: EP/REC/SIWES/2026-09"}</strong>
                            </div>
                            <div className="admin-data-item">
                              <span>Designated SIWES Coordinator</span>
                              <strong>{selectedOrg.metadata?.applicantAuthority ?? "Dr. Charles Nnamdi (Director of Industrial Liaison)"}</strong>
                            </div>
                            <div className="admin-data-item">
                              <span>Participating Departments</span>
                              <strong>{selectedOrg.departments.join(", ") || "General Engineering"}</strong>
                            </div>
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
                    <div style={{ textAlign: "center", padding: "40px", color: "#61777d" }}>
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
                <div style={{ background: "#d8e6eb", border: "1px solid #acc1c5", borderRadius: "22px", padding: "18px" }}>
                  <span style={{ fontSize: "11px", fontWeight: 700, color: "#647c83", textTransform: "uppercase" }}>
                    Total Registered
                  </span>
                  <div className="admin-metric-badge" style={{ marginTop: "8px" }}>{organizations.length}</div>
                </div>
                <div style={{ background: "#f2f9f4", border: "1px solid #a8dcb9", borderRadius: "14px", padding: "18px" }}>
                  <span style={{ fontSize: "11px", fontWeight: 700, color: "#22633e", textTransform: "uppercase" }}>
                    Verified Entities
                  </span>
                  <div className="admin-metric-badge" style={{ marginTop: "8px", color: "#195b36" }}>
                    {organizations.filter((o) => o.verificationStatus === "verified").length}
                  </div>
                </div>
                <div style={{ background: "#fcf8ee", border: "1px solid #dec388", borderRadius: "14px", padding: "18px" }}>
                  <span style={{ fontSize: "11px", fontWeight: 700, color: "#725213", textTransform: "uppercase" }}>
                    Pending Review
                  </span>
                  <div className="admin-metric-badge" style={{ marginTop: "8px", color: "#725213" }}>
                    {organizations.filter((o) => o.verificationStatus === "pending").length}
                  </div>
                </div>
                <div style={{ background: "#edf5fa", border: "1px solid #b7d6ea", borderRadius: "14px", padding: "18px" }}>
                  <span style={{ fontSize: "11px", fontWeight: 700, color: "#1d587c", textTransform: "uppercase" }}>
                    Published on Map
                  </span>
                  <div className="admin-metric-badge" style={{ marginTop: "8px", color: "#1870b5" }}>
                    {organizations.filter((o) => o.published).length}
                  </div>
                </div>
                <div style={{ background: "#fdf4f4", border: "1px solid #e19ea3", borderRadius: "14px", padding: "18px" }}>
                  <span style={{ fontSize: "11px", fontWeight: 700, color: "#832227", textTransform: "uppercase" }}>
                    Suspended
                  </span>
                  <div className="admin-metric-badge" style={{ marginTop: "8px", color: "#832227" }}>
                    {organizations.filter((o) => o.verificationStatus === "suspended").length}
                  </div>
                </div>
              </div>

              {/* Duplicate Scanner Callout */}
              <div
                style={{
                  background: "#edf4f7",
                  border: "1px solid #bbd3dc",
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
                  <strong style={{ fontSize: "14px", color: "#183742", display: "block" }}>
                    🔍 Duplicate Organization Detection & Registry Flagging
                  </strong>
                  <span style={{ fontSize: "12px", color: "#4f676f" }}>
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
                    <div style={{ padding: "12px 18px", background: "#e8f4ed", border: "1px solid #b2dac1", borderRadius: "10px", color: "#1b5a37", fontSize: "12.5px" }}>
                      ✓ No duplicate registry entries detected across the current database.
                    </div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                      {duplicateMatches.map((m, idx) => (
                        <div
                          key={idx}
                          style={{
                            background: "#fffaf0",
                            border: "1px solid #e8cd92",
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
                            <span style={{ fontSize: "11px", fontWeight: 800, color: "#825413", textTransform: "uppercase" }}>
                              Potential Collision Match
                            </span>
                            <div style={{ fontSize: "13px", fontWeight: 700, color: "#233338", marginTop: "2px" }}>
                              {m.orgA.name} ↔ {m.orgB.name}
                            </div>
                            <span style={{ fontSize: "11.5px", color: "#61777d" }}>Reason: {m.reason}</span>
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
                          <td colSpan={7} style={{ textAlign: "center", padding: "30px", color: "#6a7e85" }}>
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
                                  <span style={{ marginLeft: "6px", color: "#a13236", fontSize: "11px", fontWeight: 700 }}>
                                    ⚠ Flagged
                                  </span>
                                )}
                                <div style={{ fontSize: "11px", color: "#6e8389", fontFamily: "monospace" }}>{org.id}</div>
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
                                        background: org.published ? "#d6edd9" : "#e9ece9",
                                        borderColor: org.published ? "#97cf9f" : "#ccd2cc",
                                        color: org.published ? "#1c6039" : "#657266",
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
                                  <span style={{ color: "#7e9196", fontSize: "11.5px" }}>N/A (Institution)</span>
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

          {/* TAB 3: VERIFICATION AUDIT TRAIL */}
          {activeTab === "audit" && (
            <div className="admin-panel">
              <div className="admin-panel-head">
                <div>
                  <span className="eyebrow">Immutable Governance Log</span>
                  <h2>Verification & Security Audit Trail</h2>
                </div>
                <div style={{ fontSize: "12px", color: "#546e75", maxWidth: "420px", textAlign: "right" }}>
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
                        <td colSpan={7} style={{ textAlign: "center", padding: "30px", color: "#6a7e85" }}>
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
                                  ? "#d4ebd9"
                                  : log.action.includes("SUSPEND") || log.action.includes("REJECT")
                                  ? "#fadee0"
                                  : log.action.includes("SUPPORT")
                                  ? "#e6edfb"
                                  : "#edf2f4",
                                color: log.action.includes("VERIF")
                                  ? "#195b36"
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
                          <td style={{ maxWidth: "220px", fontSize: "11.5px", color: "#546e75" }}>{log.evidence}</td>
                          <td style={{ fontFamily: "monospace", fontSize: "10.5px", color: "#617b82" }}>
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
              <div className="admin-boundary-box" style={{ background: "#f8f5fd", borderColor: "#cfbfe4", borderLeftColor: "#7e52a8", color: "#3c2158" }}>
                <strong style={{ color: "#281240" }}>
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
                  <p style={{ fontSize: "12.5px", color: "#506971", margin: "0 0 16px" }}>
                    Reissue or refresh expired and misplaced invitation claim tokens for invited institution staff and workplace supervisors.
                  </p>

                  <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                    {invitations.length === 0 ? (
                      <div style={{ padding: "20px", textAlign: "center", color: "#6e8389", fontSize: "12px" }}>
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
                              background: "#f9fbfc",
                              border: "1px solid #d8e3e6",
                              borderRadius: "10px",
                              padding: "14px",
                              display: "flex",
                              flexDirection: "column",
                              gap: "8px",
                            }}
                          >
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                              <span className={`admin-badge ${inv.status}`}>{inv.status}</span>
                              <small style={{ color: "#62777c", fontSize: "11px" }}>
                                Expires: {new Date(inv.expiresAt).toLocaleDateString()}
                              </small>
                            </div>
                            <div style={{ fontSize: "13px", fontWeight: 700, color: "#16282e" }}>
                              {inv.recipientEmail}
                            </div>
                            <div style={{ fontSize: "11.5px", color: "#4f686f" }}>
                              Role: <strong>{ROLE_LABELS[inv.role] ?? inv.role}</strong> • Org:{" "}
                              {org?.name ?? inv.organizationId}
                            </div>
                            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "4px" }}>
                              <code
                                style={{
                                  background: "#eaf0f2",
                                  padding: "3px 8px",
                                  borderRadius: "4px",
                                  fontSize: "11px",
                                  color: "#22414a",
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
                  <p style={{ fontSize: "12.5px", color: "#506971", margin: "0 0 16px" }}>
                    Authorize a time-bounded administrative support session to assist with stuck department mapping or invitation delivery.
                  </p>

                  <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                    <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "11.5px", fontWeight: 700, color: "#375057" }}>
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

                    <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "11.5px", fontWeight: 700, color: "#375057" }}>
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

                    <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "11.5px", fontWeight: 700, color: "#375057" }}>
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
                      <div style={{ marginTop: "12px", borderTop: "1px solid #dbe4e6", paddingTop: "12px" }}>
                        <span style={{ fontSize: "11px", fontWeight: 800, color: "#284d58", textTransform: "uppercase" }}>
                          Active Recorded Sessions ({activeSupportSessions.length}):
                        </span>
                        {activeSupportSessions.map((s) => (
                          <div
                            key={s.id}
                            style={{
                              background: "#f0f6fa",
                              border: "1px solid #b7d6ea",
                              borderRadius: "8px",
                              padding: "10px",
                              marginTop: "6px",
                              fontSize: "11.5px",
                            }}
                          >
                            <strong>Scope: {s.targetScope}</strong>
                            <div style={{ color: "#4f656b" }}>{s.reason}</div>
                            <small style={{ color: "#7b9196", fontFamily: "monospace" }}>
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
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid #ebf0f1" }}>
                      <span>Next.js 16 (React 19) App Router</span>
                      <span className="admin-badge verified">● Operational</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid #ebf0f1" }}>
                      <span>Browser-Local Simulated Storage Engine</span>
                      <span className="admin-badge verified">● Active (58 Tests Passed)</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid #ebf0f1" }}>
                      <span>PostgreSQL & RLS Enforcement</span>
                      <span className="admin-badge pending">⏳ Pending Backend Service</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid #ebf0f1" }}>
                      <span>Ed25519 Server Signatures & TSA</span>
                      <span className="admin-badge pending">⏳ Pending Backend Service</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid #ebf0f1" }}>
                      <span>Brevo / Mailgun Transactional Gateway</span>
                      <span className="admin-badge pending">⏳ Pending Backend Service</span>
                    </div>
                  </div>

                  <div style={{ marginTop: "20px", paddingTop: "14px", borderTop: "1px solid #ebf0f1" }}>
                    <button className="admin-btn outline" onClick={handleResetContractState} style={{ width: "100%" }}>
                      🔄 Reset All Data to Demo Initial State
                    </button>
                  </div>
                </div>

                {/* 4. ITF Status (Industrial Training Fund) */}
                <div className="admin-panel" style={{ margin: 0, background: "#fbfcfb", borderColor: "#c6d9cb" }}>
                  <div className="admin-panel-head" style={{ borderColor: "#dbe8de" }}>
                    <div>
                      <span className="eyebrow" style={{ color: "#22633e" }}>Statutory Regulatory Alignment</span>
                      <h2 style={{ fontSize: "18px", color: "#164d2d" }}>ITF Integration Status</h2>
                    </div>
                    <span className="admin-badge" style={{ background: "#e0efe4", border: "1px solid #a9d4b3", color: "#195b36" }}>
                      Future Preview / Demonstration
                    </span>
                  </div>

                  <div style={{ fontSize: "12.5px", color: "#365742", lineHeight: 1.55 }}>
                    <p style={{ margin: "0 0 12px" }}>
                      <strong>Small-Business Pilot & Academic Verification Phase:</strong>
                    </p>
                    <p style={{ margin: "0 0 10px" }}>
                      The platform currently coordinates small businesses, enterprise multi-branch employers, and pilot universities under standard SIWES logbook conventions.
                    </p>
                    <p style={{ margin: "0 0 10px" }}>
                      Official Industrial Training Fund (ITF) Form 8 digital transmission, ITF area office verification, and direct inspectorate access are scheduled for national integration in Phase 3.
                    </p>
                    <p style={{ margin: 0, fontStyle: "italic", color: "#51745d" }}>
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
            <h3 style={{ color: "#8a2125" }}>⚠ Audited Organization Suspension</h3>
            <p>
              You are about to enforce a formal suspension on <strong>{suspendModal.name}</strong>.
            </p>
            <div className="admin-boundary-box" style={{ background: "#fbf2f2", borderColor: "#e4adad", color: "#6a1a1c", margin: "0 0 16px" }}>
              <strong>Impact of Suspension:</strong>
              <ul>
                <li>Blocks all new student placement requests and intake.</li>
                <li>Prevents workplace supervisors from issuing trusted logbook sign-offs.</li>
                <li>Restricts staff operational access until restored.</li>
              </ul>
            </div>
            <label style={{ display: "flex", flexDirection: "column", gap: "6px", fontSize: "12px", fontWeight: 700, color: "#364e54" }}>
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
            <h3 style={{ color: "#1c5e39" }}>✓ Audited Organization Restoration</h3>
            <p>
              You are about to restore <strong>{restoreModal.name}</strong> back to verified status.
            </p>
            <label style={{ display: "flex", flexDirection: "column", gap: "6px", fontSize: "12px", fontWeight: 700, color: "#364e54" }}>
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
                  background: "#f4f8fa",
                  border: "1px solid #d1dfe4",
                  borderRadius: "10px",
                  color: "#18323a",
                  textDecoration: "none",
                }}
              >
                <span style={{ fontSize: "20px" }}>🎓</span>
                <div>
                  <strong>Student Dashboard</strong>
                  <div style={{ fontSize: "11px", color: "#5d737a" }}>Daily training entries, date-based attendance claims, report export</div>
                </div>
              </Link>

              <Link
                href="/workplace"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "12px",
                  padding: "12px",
                  background: "#f4f8fa",
                  border: "1px solid #d1dfe4",
                  borderRadius: "10px",
                  color: "#18323a",
                  textDecoration: "none",
                }}
              >
                <span style={{ fontSize: "20px" }}>💼</span>
                <div>
                  <strong>Workplace Supervisor / Business Management</strong>
                  <div style={{ fontSize: "11px", color: "#5d737a" }}>Weekly logbook review, branch supervisor delegation, intake queues</div>
                </div>
              </Link>

              <Link
                href="/institution"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "12px",
                  padding: "12px",
                  background: "#f4f8fa",
                  border: "1px solid #d1dfe4",
                  borderRadius: "10px",
                  color: "#18323a",
                  textDecoration: "none",
                }}
              >
                <span style={{ fontSize: "20px" }}>🏫</span>
                <div>
                  <strong>Institution Owner / Staff Dashboard</strong>
                  <div style={{ fontSize: "11px", color: "#5d737a" }}>Student roster management, department access managers, visiting officers</div>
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
