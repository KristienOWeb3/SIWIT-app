"use client";

import ManagementShell, { type ManagementNavItem } from "./management-shell";
import "@/app/redesign-layout.css";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createSessionFromMembership, getUserMemberships, loadSession, saveSession } from "@/lib/demo-auth";
import { loadDemoState, type DemoState } from "@/lib/demo";
import { useEffect, useMemo, useState } from "react";
import {
  AccountContractState,
  BusinessUnit,
  RolePreset,
  ROLE_LABELS,
  ROLE_TIERS,
  loadContractState,
  saveContractState,
  resetContractState,
  resolveDescendants,
  checkPermission,
  canManageRole,
  delegateSubordinateManager,
  grantSupervisorRole,
  hasBusinessCapability,
  invitePilotSupervisor,
  revokeSupervisorInvitation,
  removeSupervisorRole,
  removeFromUnit,
  removeFromOrganization,
  transferOwnership,
  moveBusinessUnit,
  handleHandoverException,
  getScopedQueues,
} from "@/lib/account-contract";

type TabId =
  | "overview"
  | "sites"
  | "invite"
  | "hierarchy"
  | "delegation"
  | "staff"
  | "handovers"
  | "structure"
  | "owner-ops"
  | "audit";

interface Persona {
  label: string;
  email: string;
  orgId: string;
  description: string;
}

const BUSINESS_NAV: ManagementNavItem[] = [
  { id: "overview", label: "Overview", icon: "house" },
  { id: "sites", label: "Sites", icon: "location-pin" },
  { id: "staff", label: "People", icon: "users" },
  { id: "handovers", label: "Handover", icon: "clipboard" },
  { id: "audit", label: "Activity", icon: "document" },
];

const ADVANCED_NAV: ManagementNavItem[] = [
  { id: "hierarchy", label: "Locations & teams", icon: "location-pin", group: "ADVANCED" },
  { id: "delegation", label: "Manager delegation", icon: "user", group: "ADVANCED" },
  { id: "structure", label: "Business units", icon: "location-pin", group: "ADVANCED" },
  { id: "owner-ops", label: "Ownership & operations", icon: "settings", group: "ADVANCED" },
];

const BUSINESS_DATE = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", day: "numeric", month: "short", year: "numeric" });

const PRESET_PERSONAS: Persona[] = [
  {
    label: "Business Owner",
    email: "business@example.test",
    orgId: "lagoon-systems",
    description: "Full business owner permissions across all districts & units",
  },
  {
    label: "Lagos District Access Manager",
    email: "district-mgr@example.test",
    orgId: "lagoon-systems",
    description: "District manager over Lagos subtree (can delegate subordinate managers)",
  },
  {
    label: "Ikeja Location Access Manager",
    email: "location-mgr@example.test",
    orgId: "lagoon-systems",
    description: "Location manager over Ikeja subtree (local supervisor & staff management)",
  },
  {
    label: "Ikeja Branch Access Manager",
    email: "branch-mgr@example.test",
    orgId: "lagoon-systems",
    description: "Branch manager for Ikeja Branch only",
  },
  {
    label: "Operations Staff",
    email: "ops@example.test",
    orgId: "lagoon-systems",
    description: "Operations staff at Ikeja Branch (no access-management rights)",
  },
  {
    label: "Small Business Owner",
    email: "coal-owner@example.test",
    orgId: "coal-city",
    description: "Owner of Coal City Digital Studio (direct single-branch tree)",
  },
];

export default function BusinessDashboard() {
  const router = useRouter();
  const [state, setState] = useState<AccountContractState | null>(null);
  const [pilotTraining, setPilotTraining] = useState<DemoState | null>(null);
  const [activePersonaEmail, setActivePersonaEmail] = useState<string>("coal-owner@example.test");
  const [signedIn, setSignedIn] = useState(false);
  const [activeOrgId, setActiveOrgId] = useState<string>("coal-city");
  const [selectedUnitId, setSelectedUnitId] = useState<string>("all");
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [advancedAdmin, setAdvancedAdmin] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "error" | "info"; text: string } | null>(null);

  // Forms state
  // Subordinate Delegation
  const [delegationTargetEmail, setDelegationTargetEmail] = useState<string>("");
  const [delegationRole, setDelegationRole] = useState<RolePreset>("location_access_manager");
  const [delegationUnitId, setDelegationUnitId] = useState<string>("");

  // Staff invitation
  const [inviteEmail, setInviteEmail] = useState<string>("");
  const [inviteName, setInviteName] = useState<string>("");
  const [inviteUnitId, setInviteUnitId] = useState<string>("");

  // Removal modal
  const [removalTarget, setRemovalTarget] = useState<{
    type: "supervisor_role" | "unit" | "organization";
    email: string;
    name?: string;
    unitId?: string;
    branchId?: string;
  } | null>(null);
  const [removalReason, setRemovalReason] = useState<string>("");

  // Structure / reparent modal
  const [moveUnitId, setMoveUnitId] = useState<string>("");
  const [moveTargetParentId, setMoveTargetParentId] = useState<string>("root");

  // New unit creation
  const [newUnitName, setNewUnitName] = useState<string>("");
  const [newUnitType, setNewUnitType] = useState<"district" | "location" | "branch">("branch");
  const [newUnitParentId, setNewUnitParentId] = useState<string>("root");
  const [newUnitAddress, setNewUnitAddress] = useState<string>("");

  // Handover exception resolution
  const [resolvingHandoverId, setResolvingHandoverId] = useState<string | null>(null);
  const [handoverDecision, setHandoverDecision] = useState<"approve" | "reject" | "reassign">("reassign");
  const [handoverNotes, setHandoverNotes] = useState<string>("");

  // Ownership transfer
  const [transferTargetEmail, setTransferTargetEmail] = useState<string>("");
  const [retainOwnerAsStaff, setRetainOwnerAsStaff] = useState<boolean>(true);
  const [transferConfirmed, setTransferConfirmed] = useState<boolean>(false);

  // Load contract state on mount
  useEffect(() => {
    const loaded = loadContractState();
    setState(loaded);
    setPilotTraining(loadDemoState());
    const session = loadSession();
    if (session && loaded.organizations.some((org) => org.id === session.orgId && org.type === "business")) {
      setSignedIn(true);
      setActivePersonaEmail(session.email);
      setActiveOrgId(session.orgId);
    }
  }, []);

  const saveAndSync = (newState: AccountContractState, message?: string) => {
    setState(newState);
    saveContractState(newState);
    if (message) {
      setNotice({ type: "success", text: message });
    }
  };

  const currentOrg = useMemo(() => {
    if (!state) return null;
    return state.organizations.find((o) => o.id === activeOrgId) || null;
  }, [state, activeOrgId]);

  const isOwner = useMemo(() => {
    if (!currentOrg) return false;
    return currentOrg.ownerEmail.toLowerCase() === activePersonaEmail.toLowerCase();
  }, [currentOrg, activePersonaEmail]);

  const currentMembership = useMemo(() => {
    if (!state) return null;
    return (
      state.memberships.find(
        (m) =>
          m.organizationId === activeOrgId &&
          m.userEmail.toLowerCase() === activePersonaEmail.toLowerCase() &&
          m.active
      ) || null
    );
  }, [state, activeOrgId, activePersonaEmail]);

  // Actual role display
  const primaryRole: RolePreset = useMemo(() => {
    if (isOwner) return "business_owner";
    if (currentMembership && currentMembership.roles.length > 0) {
      return currentMembership.roles[0];
    }
    return "operations_staff";
  }, [isOwner, currentMembership]);

  const actorRoleLabel = ROLE_LABELS[primaryRole] ?? "Business Staff";

  // Permitted scope units
  const permittedUnits: BusinessUnit[] = useMemo(() => {
    if (!currentOrg) return [];
    if (isOwner) return currentOrg.units;
    if (!currentMembership) return [];

    const unitIds = new Set<string>();
    for (const grant of currentMembership.grants) {
      const u = grant.scope.unitId || grant.scope.branchId;
      if (u) {
        if (grant.scope.includeDescendants) {
          resolveDescendants(u, currentOrg.units).forEach((id) => unitIds.add(id));
        } else {
          unitIds.add(u);
        }
      }
    }
    if (currentMembership.unitId) {
      unitIds.add(currentMembership.unitId);
    }
    return currentOrg.units.filter((u) => unitIds.has(u.id));
  }, [currentOrg, isOwner, currentMembership]);

  // Permitted unit IDs set
  const permittedUnitIds = useMemo(() => new Set(permittedUnits.map((u) => u.id)), [permittedUnits]);

  // Active filter scope
  const activeScopedUnitIds: string[] = useMemo(() => {
    if (!currentOrg) return [];
    if (selectedUnitId === "all") {
      return permittedUnits.map((u) => u.id);
    }
    return resolveDescendants(selectedUnitId, currentOrg.units).filter((id) => permittedUnitIds.has(id));
  }, [currentOrg, selectedUnitId, permittedUnits, permittedUnitIds]);

  const trainingSites = permittedUnits.filter((site) => site.isTrainingSite && site.address?.trim());
  const inviteSite = trainingSites.find((site) => site.id === inviteUnitId) ?? trainingSites[0];

  // Scoped queues
  const queues = useMemo(() => {
    if (!state || !currentOrg) {
      return {
        pendingPlacements: [],
        assignedStudents: [],
        pendingHandovers: [],
        pendingReviews: [],
        escalationCount: 0,
      };
    }
    return getScopedQueues(activePersonaEmail, currentOrg.id, state);
  }, [state, currentOrg, activePersonaEmail]);

  // Staff members within permitted scope
  const scopedStaff = useMemo(() => {
    if (!state || !currentOrg) return [];
    return state.memberships.filter((m) => {
      if (m.organizationId !== currentOrg.id || !m.active) return false;
      if (isOwner) return true;
      if (!m.unitId) return false;
      return permittedUnitIds.has(m.unitId);
    });
  }, [state, currentOrg, isOwner, permittedUnitIds]);

  // Active supervisors shown in advanced administration summaries.
  const activeSupervisors = useMemo(() => {
    if (!state || !currentOrg) return [];
    return state.memberships.filter(
      (m) =>
        m.organizationId === currentOrg.id &&
        m.active &&
        m.roles.includes("workplace_supervisor") &&
        m.grants.some((g) => g.capability === "sign_logbook")
    );
  }, [state, currentOrg]);

  // Switch persona handler
  const handleSelectPersona = (p: Persona) => {
    setActivePersonaEmail(p.email);
    setActiveOrgId(p.orgId);
    setSelectedUnitId("all");
    setActiveTab("overview");
    setNotice({
      type: "info",
      text: `Switched view to ${p.label} (${p.email}) - ${p.description}`,
    });
  };

  function openSupervision(nextState: AccountContractState) {
    const membership = getUserMemberships(activePersonaEmail, nextState).find((item) => item.organizationId === activeOrgId);
    if (membership) saveSession(createSessionFromMembership(membership, activePersonaEmail));
    router.push("/workplace?view=supervisor");
  }

  function handleInviteSupervisor(event: React.FormEvent) {
    event.preventDefault();
    if (!state || !currentOrg) return;
    const siteId = inviteSite?.id ?? "";
    const result = invitePilotSupervisor(activePersonaEmail, currentOrg.id, { name: inviteName, email: inviteEmail, siteId }, state);
    if (!result.ok) { setNotice({ type: "error", text: result.error ?? "Invitation could not be created." }); return; }
    saveAndSync(result.state, `Invitation created for ${inviteEmail}. This browser-local demo sends no email; use that email on Sign in and accept the invitation.`);
    setInviteName(""); setInviteEmail("");
  }

  // Subordinate Manager Delegation Handler
  const handleDelegateSubordinate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!state || !currentOrg) return;
    if (!delegationTargetEmail.trim()) {
      setNotice({ type: "error", text: "Target email is required." });
      return;
    }
    const targetUnit = delegationUnitId || (permittedUnits[0]?.id ?? "");
    if (!targetUnit) {
      setNotice({ type: "error", text: "Target unit must be selected." });
      return;
    }

    const res = delegateSubordinateManager(
      activePersonaEmail,
      currentOrg.id,
      delegationTargetEmail.trim(),
      delegationRole,
      { unitId: targetUnit, businessId: currentOrg.id },
      state
    );

    if (!res.ok) {
      setNotice({
        type: "error",
        text: `Delegation Denied: ${res.error ?? "Failed to delegate subordinate manager."}`,
      });
    } else {
      saveAndSync(
        res.state,
        `Successfully delegated ${ROLE_LABELS[delegationRole]} to ${delegationTargetEmail} for unit ${targetUnit}. Local manager can now grant/remove supervisors without owner approval!`
      );
      setDelegationTargetEmail("");
    }
  };

  // Grant supervisor role handler
  const handleGrantSupervisor = (targetEmail: string, branchId: string) => {
    if (!state || !currentOrg) return;
    const res = grantSupervisorRole(activePersonaEmail, currentOrg.id, targetEmail, branchId, state);
    if (!res.ok) {
      setNotice({ type: "error", text: `Grant Denied: ${res.error}` });
    } else {
      saveAndSync(res.state, `Successfully granted Workplace Supervisor role to ${targetEmail} in ${branchId}.`);
    }
  };

  // Execute removal
  const executeRemoval = () => {
    if (!state || !currentOrg || !removalTarget) return;
    if (!removalReason.trim()) {
      setNotice({ type: "error", text: "A recorded removal reason is strictly required by the contract." });
      return;
    }

    let res;
    if (removalTarget.type === "supervisor_role") {
      const branch = removalTarget.branchId || removalTarget.unitId || "";
      res = removeSupervisorRole(
        activePersonaEmail,
        currentOrg.id,
        removalTarget.email,
        branch,
        removalReason.trim(),
        state
      );
    } else if (removalTarget.type === "unit") {
      const unit = removalTarget.unitId || "";
      res = removeFromUnit(activePersonaEmail, currentOrg.id, removalTarget.email, unit, removalReason.trim(), state);
    } else {
      res = removeFromOrganization(activePersonaEmail, currentOrg.id, removalTarget.email, removalReason.trim(), state);
    }

    if (!res.ok) {
      setNotice({ type: "error", text: `Removal Failed: ${res.error}` });
    } else {
      let msg = "";
      if (removalTarget.type === "supervisor_role") {
        msg = `Supervisor role revoked for ${removalTarget.email}. Active assignments closed, unfinished work transferred to Handover Queue. Other business-staff duties were preserved!`;
      } else if (removalTarget.type === "unit") {
        msg = `Member ${removalTarget.email} removed from unit ${removalTarget.unitId}. Other unit/org grants preserved.`;
      } else {
        msg = `Member ${removalTarget.email} removed from organization.`;
      }
      saveAndSync(res.state, msg);
      setRemovalTarget(null);
      setRemovalReason("");
    }
  };

  // Move business unit handler
  const handleMoveUnit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!state || !currentOrg) return;
    if (!moveUnitId) {
      setNotice({ type: "error", text: "Select a unit to move." });
      return;
    }
    const newParent = moveTargetParentId === "root" ? null : moveTargetParentId;

    const res = moveBusinessUnit(activePersonaEmail, currentOrg.id, moveUnitId, newParent, state);
    if (!res.ok) {
      setNotice({ type: "error", text: `Unit Move Denied: ${res.error}` });
    } else {
      saveAndSync(
        res.state,
        `Successfully reparented unit ${moveUnitId}. Inherited access immediately refreshed; stable IDs and explicit grants preserved.`
      );
      setMoveUnitId("");
    }
  };

  // Create new business unit handler
  const handleCreateUnit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!state || !currentOrg) return;
    if (!isOwner) {
      setNotice({ type: "error", text: "Only Business Owner or structure managers can add new business units." });
      return;
    }
    if (!newUnitName.trim()) {
      setNotice({ type: "error", text: "Unit name is required." });
      return;
    }

    const newUnit: BusinessUnit = {
      id: `unit-${Date.now()}`,
      businessId: currentOrg.id,
      name: newUnitName.trim(),
      type: newUnitType,
      parentId: newUnitParentId === "root" ? null : newUnitParentId,
      address: newUnitAddress.trim() || undefined,
      isTrainingSite: newUnitType === "branch",
    };

    const updatedUnits = [...currentOrg.units, newUnit];
    const updatedOrgs = state.organizations.map((o) => (o.id === currentOrg.id ? { ...o, units: updatedUnits } : o));

    saveAndSync(
      {
        ...state,
        organizations: updatedOrgs,
        businessUnits: [...state.businessUnits, newUnit],
      },
      `Created new ${newUnitType}: "${newUnit.name}" with parent ${newUnit.parentId ?? "Root"}.`
    );
    setNewUnitName("");
    setNewUnitAddress("");
  };

  // Resolve handover exception handler
  const handleResolveHandover = (taskId: string) => {
    if (!state || !currentOrg) return;
    const res = handleHandoverException(
      activePersonaEmail,
      currentOrg.id,
      taskId,
      handoverDecision,
      handoverNotes.trim() || "Handover resolved via coordinator action.",
      state
    );

    if (!res.ok) {
      setNotice({ type: "error", text: `Handover Resolution Failed: ${res.error}` });
    } else {
      saveAndSync(res.state, `Handover task ${taskId} resolved with decision: ${handoverDecision}.`);
      setResolvingHandoverId(null);
      setHandoverNotes("");
    }
  };

  // Ownership transfer handler
  const handleTransferOwnership = (e: React.FormEvent) => {
    e.preventDefault();
    if (!state || !currentOrg) return;
    if (!isOwner) {
      setNotice({ type: "error", text: "Only the current Business Owner can initiate ownership transfer." });
      return;
    }
    if (!transferTargetEmail.trim()) {
      setNotice({ type: "error", text: "Eligible recipient email is required." });
      return;
    }
    if (!transferConfirmed) {
      setNotice({ type: "error", text: "Please confirm understanding of ownership transfer." });
      return;
    }

    const res = transferOwnership(
      activePersonaEmail,
      currentOrg.id,
      transferTargetEmail.trim(),
      retainOwnerAsStaff,
      state
    );

    if (!res.ok) {
      setNotice({ type: "error", text: `Ownership Transfer Denied: ${res.error}` });
    } else {
      saveAndSync(
        res.state,
        `Ownership of ${currentOrg.name} atomically transferred to ${transferTargetEmail}. Previous owner retained as staff: ${retainOwnerAsStaff}.`
      );
      setTransferTargetEmail("");
      setTransferConfirmed(false);
    }
  };

  if (!state || !currentOrg) {
    return <div className="loading"><p>Loading Business Management Dashboard...</p></div>;
  }

  // ---------- Redesigned overview: sites, named people and recent activity ----------
  const orgMembers = state.memberships.filter((m) => m.organizationId === currentOrg.id && m.active);
  const unitName = (id?: string) => currentOrg.units.find((unit) => unit.id === id)?.name ?? "All sites";
  const memberSiteId = (m: (typeof orgMembers)[number]) => m.unitId ?? m.grants.find((g) => g.scope.unitId || g.scope.branchId)?.scope.unitId ?? m.grants.find((g) => g.scope.branchId)?.scope.branchId;
  const supervisorsAt = (siteId: string) => orgMembers.filter((m) => m.roles.includes("workplace_supervisor") && m.grants.some((g) => g.scope.unitId === siteId || g.scope.branchId === siteId));
  const trainingPlacements = pilotTraining ? [pilotTraining.placement, ...(pilotTraining.centerHistory ?? [])].filter((p) => p?.businessId === currentOrg.id && p.status !== "ended") : [];
  const studentsAt = (siteId: string) => trainingPlacements.filter((p) => p.siteId === siteId).length;
  const studentsWith = (email: string) => trainingPlacements.filter((p) => p.supervisorEmail?.toLowerCase() === email.toLowerCase()).length;
  const canLabel = (m: (typeof orgMembers)[number]) => {
    const caps = new Set(m.grants.map((g) => g.capability));
    const can = [caps.has("accept_and_supervise") && "Accept students", caps.has("sign_logbook") && "Sign weeks", (caps.has("grant_supervisor") || caps.has("invite_staff" as never)) && "Send invitations"].filter(Boolean);
    return can.length ? can.join(", ") : m.roles.includes("business_owner") ? "Manage the business" : "View";
  };
  const verifiedRecord = currentOrg.verificationHistory.find((record) => record.decision === "verified");
  const pendingSiteInvites = state.invitations.filter((invitation) => invitation.organizationId === currentOrg.id && invitation.status === "pending");
  const orgEmails = new Set([...orgMembers.map((m) => m.userEmail), currentOrg.ownerEmail]);
  const recentActivity = state.auditLogs.filter((log) => log.details?.organizationId === currentOrg.id || log.details?.businessId === currentOrg.id || orgEmails.has(log.actorEmail)).slice(-5).reverse();
  const handoverLead = queues.pendingHandovers[0];
  const siteCards = <div className="rd-grid-even">{trainingSites.map((site) => <section key={site.id} className="rd-card">
    <div className="rd-card-head" style={{ marginBottom: 8 }}><h3>{site.name}</h3><span className={`rd-pill ${currentOrg.verificationStatus === "verified" ? "is-done" : "is-later"}`}>{currentOrg.verificationStatus === "verified" ? "Verified" : "SIWIT is checking"}</span></div>
    <p>{site.address}</p>
    {currentOrg.verificationStatus === "verified" ? <p style={{ marginTop: 10, color: "var(--ink)" }}><strong>{supervisorsAt(site.id).length}</strong> {supervisorsAt(site.id).length === 1 ? "supervisor" : "supervisors"} · <strong>{studentsAt(site.id)}</strong> {studentsAt(site.id) === 1 ? "student" : "students"}</p> : <p style={{ marginTop: 10 }}>You can invite supervisors once it is verified.</p>}
    {hasBusinessCapability(state, activePersonaEmail, currentOrg.id, "sign_logbook", site.id) && hasBusinessCapability(state, activePersonaEmail, currentOrg.id, "accept_and_supervise", site.id) && <button className="rd-link" style={{ marginTop: 10 }} onClick={() => openSupervision(state)}>Open supervision</button>}
  </section>)}{!trainingSites.length && <section className="rd-card"><h3>No training site yet</h3><p style={{ marginTop: 6 }}>Add the physical address where students train. SIWIT checks it before supervisors can be invited.</p></section>}</div>;
  const peopleTable = <section className="rd-card is-flush">
    <div className="rd-card-head" style={{ padding: "16px 20px 0", marginBottom: 6 }}><div><h3>People</h3><p style={{ marginTop: 4 }}>Only named supervisors can accept students or sign weeks.</p></div><button className="rd-secondary" onClick={() => setActiveTab("invite")}>Invite a supervisor</button></div>
    <div className="rd-table-wrap"><table className="rd-table">
      <thead><tr><th>Name</th><th>Role and site</th><th>Can</th><th>Students</th><th>Status</th></tr></thead>
      <tbody>
        {orgMembers.map((m) => <tr key={m.id}><td><strong>{m.userName ?? m.userEmail}</strong><small>{m.userEmail}</small></td><td>{ROLE_LABELS[m.roles[0]] ?? m.roles[0]} · {m.roles.includes("business_owner") ? "all sites" : unitName(memberSiteId(m))}</td><td>{canLabel(m)}</td><td>{m.roles.includes("workplace_supervisor") ? studentsWith(m.userEmail) : "–"}</td><td>{queues.pendingHandovers.some((task) => task.previousSupervisorEmail === m.userEmail) ? <span className="rd-pill is-attention">Handover needed</span> : <span className="rd-pill is-done">Active</span>}</td></tr>)}
        {pendingSiteInvites.map((invitation) => <tr key={invitation.id}><td><strong>{invitation.recipientName ?? invitation.recipientEmail}</strong><small>{invitation.recipientEmail}</small></td><td>{ROLE_LABELS[invitation.role] ?? invitation.role} · {unitName(invitation.scope.unitId ?? invitation.scope.branchId)}</td><td>{invitation.role === "workplace_supervisor" ? "Accept students, sign weeks" : "–"}</td><td>–</td><td><span className="rd-pill">Invited · expires {BUSINESS_DATE.format(new Date(invitation.expiresAt))}</span> {invitation.role === "workplace_supervisor" && <button className="rd-link" style={{ marginLeft: 8 }} onClick={() => { const result = revokeSupervisorInvitation(activePersonaEmail, invitation.id, state); if (result.ok) saveAndSync(result.state, "Supervisor invitation revoked."); else setNotice({ type: "error", text: result.error ?? "Could not revoke invitation." }); }}>Revoke</button>}</td></tr>)}
      </tbody>
    </table></div>
  </section>;
  return (
    <ManagementShell
      context={currentOrg.name}
      name={currentMembership?.userName ?? activePersonaEmail.split("@")[0]}
      role={actorRoleLabel}
      org={{ name: currentOrg.name, lines: [currentOrg.verificationStatus === "verified" ? "Verified by SIWIT" : `Verification ${currentOrg.verificationStatus}`, `${trainingSites.length} training ${trainingSites.length === 1 ? "site" : "sites"}`] }}
      sideExtra={<div className="rd-advanced"><strong>Advanced</strong><small>Units, delegation and ownership. Most businesses never need these.</small><button onClick={() => { setAdvancedAdmin(!advancedAdmin); setActiveTab("overview"); }}>{advancedAdmin ? "Hide advanced" : "Show advanced"}</button></div>}
      initials={(currentMembership?.userName ?? currentOrg.name).split(" ").slice(0, 2).map((word) => word[0]).join("").toUpperCase()}
      items={advancedAdmin ? [...BUSINESS_NAV, ...ADVANCED_NAV] : BUSINESS_NAV}
      activeId={activeTab}
      onNavigate={(id) => setActiveTab(id as TabId)}
      intro="Manage training sites and invite named supervisors."
      actions={!signedIn ? <details open><summary>Act as</summary><div className="business-personas">{PRESET_PERSONAS.map((persona) => <button key={persona.email} onClick={() => handleSelectPersona(persona)} aria-pressed={activePersonaEmail === persona.email && activeOrgId === persona.orgId}>{persona.label}</button>)}</div><button className="button outline" onClick={() => { const initial = resetContractState(); setState(initial); setNotice({ type: "info", text: "Contract state reset to initial seed data." }); }}>Reset demo data</button></details> : undefined}
    >
        {/* Notice Alert */}
        {notice && (
          <div
            style={{
              padding: "14px 18px",
              borderRadius: "10px",
              marginBottom: "24px",
              background:
                notice.type === "success" ? "#f5f5f5" : notice.type === "error" ? "#fdecee" : "#f5f5f5",
              border: `1px solid ${
                notice.type === "success" ? "#e5e5e5" : notice.type === "error" ? "#d90429" : "#e5e5e5"
              }`,
              color: notice.type === "success" ? "#0a0a0a" : notice.type === "error" ? "#a80320" : "#0a0a0a",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              fontSize: "13px",
              lineHeight: 1.5,
            }}
          >
            <div>
              <strong>{notice.type.toUpperCase()}: </strong>
              {notice.text}
            </div>
            <button
              onClick={() => setNotice(null)}
              aria-label="Dismiss notice"
              style={{
                background: "transparent",
                border: "none",
                fontSize: "16px",
                fontWeight: "bold",
                color: "inherit",
                cursor: "pointer",
                marginLeft: "12px",
              }}
            >
              ✕
            </button>
          </div>
        )}

        {/* Identity & Scope Card: kept for advanced administration; the sidebar names the business and role. */}
        {advancedAdmin && <div className="business-context">
          <div
            style={{
              display: "flex",
              alignItems: "flex-start",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: "20px",
            }}
          >
            <div className="business-identity" style={{ display: "flex", alignItems: "center", gap: "16px" }}>
              <div
                style={{
                  width: "56px",
                  height: "56px",
                  borderRadius: "14px",
                  background: isOwner ? "#0a0a0a" : "#1f1f1f",
                  color: "#ffffff",
                  display: "grid",
                  placeItems: "center",
                  fontSize: "20px",
                  fontWeight: 900,
                  flexShrink: 0,
                }}
              >
                {activePersonaEmail.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                  <h2>
                    {currentMembership?.userName ?? activePersonaEmail}
                  </h2>
                  <span
                    className={`badge ${
                      isOwner ? "success" : primaryRole.includes("manager") ? "waiting" : "neutral"
                    }`}
                    style={{ fontSize: "11px", fontWeight: 800 }}
                  >
                    {actorRoleLabel}
                  </span>
                  <span
                    className={`badge ${
                      currentOrg.verificationStatus === "verified"
                        ? "success"
                        : currentOrg.verificationStatus === "suspended"
                        ? "alert"
                        : "waiting"
                    }`}
                  >
                    Org Status: {currentOrg.verificationStatus.toUpperCase()}
                  </span>
                </div>
                <div style={{ fontSize: "13px", color: "#525252", marginTop: "6px" }}>
                  Demo identity: <strong>{activePersonaEmail}</strong> | Organization:{" "}
                  <strong>{currentOrg.name}</strong>
                </div>
              </div>
            </div>

            {/* Scope Picker Controls */}
            {advancedAdmin && <div className="business-scope">
              <label htmlFor="business-scope"
                style={{
                  fontSize: "11px",
                  fontWeight: 800,
                  letterSpacing: "0.1em",
                  color: "#0a0a0a",
                  display: "block",
                  marginBottom: "6px",
                }}
              >
                ACTIVE SCOPE FILTER:
              </label>
              <select id="business-scope"
                value={selectedUnitId}
                onChange={(e) => setSelectedUnitId(e.target.value)}
                style={{
                  width: "100%",
                  padding: "8px 12px",
                  borderRadius: "8px",
                  border: "1px solid #e5e5e5",
                  fontSize: "13px",
                  fontWeight: 700,
                  color: "#0a0a0a",
                  background: "#ffffff",
                }}
              >
                <option value="all">
                  Entire Permitted Scope ({permittedUnits.length} unit{permittedUnits.length !== 1 ? "s" : ""})
                </option>
                {permittedUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.type.toUpperCase()})
                  </option>
                ))}
              </select>
              <div style={{ fontSize: "11px", color: "#525252", marginTop: "6px" }}>
                {isOwner
                  ? "Owner has full company-wide visibility across all districts."
                  : `Scoped to ${currentMembership?.unitId ?? "assigned units"} and permitted descendants.`}
              </div>
            </div>}
          </div>

          {/* Explicit Role & Anti-Labeling Notice */}
          {advancedAdmin && <details className="business-permissions"><summary>Role and permissions</summary>
          <div
            style={{
              marginTop: "18px",
              paddingTop: "16px",
              borderTop: "1px solid #e5e5e5",
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
              fontSize: "12px",
            }}
          >
            <div style={{ color: "#0a0a0a", maxWidth: "900px", lineHeight: 1.5 }}>
              <span style={{ fontWeight: 800, color: "#0a0a0a" }}>Contract Rule Enforcement: </span>
              Staff are strictly labeled as their actual appointed role (
              <em>"{actorRoleLabel}"</em>). Staff are <strong>NEVER</strong> labeled as "Owner" or "Supervisor" by
              default. Supervisory review rights require an explicit branch signing grant and an accepted student
              assignment.
            </div>
            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
              <span
                style={{
                  background: "#f5f5f5",
                  padding: "4px 8px",
                  borderRadius: "6px",
                  fontSize: "11px",
                  fontWeight: 700,
                  color: "#0a0a0a",
                }}
              >
                Seniority Tier: {ROLE_TIERS[primaryRole] ?? 5}
              </span>
              {currentMembership?.grants.map((g) => (
                <span
                  key={g.id}
                  style={{
                    background: "#f5f5f5",
                    padding: "4px 8px",
                    borderRadius: "6px",
                    fontSize: "10px",
                    fontWeight: 700,
                    color: "#0a0a0a",
                  }}
                  title={`Granted capability: ${g.capability} in ${g.scope.unitId || "all"}`}
                >
                  cap:{g.capability}
                </span>
              ))}
            </div>
          </div>
          </details>}
        </div>}

        {activeTab === "overview" && <div className="rd-wide">
          <div className="rd-split"><span className="rd-eyebrow">{verifiedRecord ? `VERIFIED BY SIWIT · ${BUSINESS_DATE.format(new Date(verifiedRecord.timestamp))}` : `APPLICATION ${currentOrg.verificationStatus.toUpperCase()}`}</span><button className="rd-primary" disabled={currentOrg.verificationStatus !== "verified"} onClick={() => setActiveTab("invite")}>Invite a supervisor</button></div>
          {currentOrg.verificationStatus !== "verified" ? <section className="rd-lead"><span className="rd-eyebrow">SIWIT IS CHECKING</span><h2>Your business is being verified</h2><p>The placement desk checks your business, the named representative and each physical training site. You can invite supervisors once it is verified.</p></section>
          : handoverLead ? <section className="rd-lead is-row"><div style={{ display: "flex", flexDirection: "column", gap: 8 }}><span className="rd-eyebrow">HANDOVER NEEDED</span><h2>{(orgMembers.find((m) => m.userEmail === handoverLead.previousSupervisorEmail)?.userName ?? handoverLead.previousSupervisorEmail)}'s students need a new supervisor</h2><p>{queues.pendingHandovers.length} {queues.pendingHandovers.length === 1 ? "student needs" : "students need"} a named replacement. Weeks already signed stay signed in the original supervisor's name.</p></div><button className="rd-primary" onClick={() => setActiveTab("handovers")}>Plan the handover</button></section>
          : <section className="rd-lead is-row"><div style={{ display: "flex", flexDirection: "column", gap: 8 }}><span className="rd-eyebrow">{pendingSiteInvites.length ? "INVITATIONS OPEN" : "YOUR TRAINING WORKPLACE"}</span><h2>{pendingSiteInvites.length ? `${pendingSiteInvites.length} ${pendingSiteInvites.length === 1 ? "invitation is" : "invitations are"} waiting to be accepted` : supervisorsAt(trainingSites[0]?.id ?? "").length ? "Your supervisors are set up" : "Invite your first supervisor"}</h2><p>{pendingSiteInvites.length ? "Each invited supervisor signs in with the email you used. Resend or revoke from People." : "A named supervisor at a verified site accepts students with their code and signs their weeks."}</p></div>{(pendingSiteInvites.length > 0 || supervisorsAt(trainingSites[0]?.id ?? "").length > 0) && <button className="rd-primary" onClick={() => setActiveTab("staff")}>View people</button>}</section>}
          <div className="rd-split"><h3 style={{ margin: 0 }}>Training sites</h3><button className="rd-link" onClick={() => setActiveTab("sites")}>All sites</button></div>
          {siteCards}
          {peopleTable}
          <section className="rd-card"><h3>Recent activity</h3><ul className="rd-activity" style={{ marginTop: 10 }}>{recentActivity.map((log) => <li key={log.id}><time>{BUSINESS_DATE.format(new Date(log.timestamp))}</time>{orgMembers.find((m) => m.userEmail === log.actorEmail)?.userName ?? log.actorEmail} · {log.action.replaceAll("_", " ").toLowerCase()}</li>)}{!recentActivity.length && <li style={{ color: "var(--muted)" }}>No activity yet.</li>}</ul>{recentActivity.length > 0 && <button className="rd-link" style={{ marginTop: 8 }} onClick={() => setActiveTab("audit")}>Full activity</button>}</section>
        </div>}
        {activeTab === "sites" && <div className="rd-wide">
          <p style={{ margin: 0, color: "var(--muted)", fontSize: 14 }}>Each site is a physical address where students train. SIWIT checks it before you can invite supervisors there. Listing a site doesn't confirm any school's course eligibility.</p>
          {siteCards}
        </div>}

        {activeTab === "invite" && <section className="panel">
          <span className="eyebrow">NAMED WORKPLACE SUPERVISOR</span><h2>Invite supervisor</h2>
          <p className="lead">Give the person permission to accept their own supervisees and review their work at an approved site. They sign in with their personal email and accept your invitation.</p>
          <form className="form-block" onSubmit={handleInviteSupervisor}>
            <label>Supervisor name<input value={inviteName} onChange={(event) => setInviteName(event.target.value)} autoComplete="name" required /></label>
            <label>Personal sign-in email<input type="email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} placeholder="Gmail, Yahoo or their own work email" required /></label>
            <label>Training site<select value={inviteUnitId || currentOrg.units.find((site) => site.isTrainingSite && site.address)?.id || ""} onChange={(event) => setInviteUnitId(event.target.value)} required>
              {currentOrg.units.filter((site) => site.isTrainingSite && site.address).map((site) => <option key={site.id} value={site.id}>{site.name} — {site.address}</option>)}
            </select></label>
            <button className="button dark" type="submit" disabled={currentOrg.verificationStatus !== "verified"}>Create supervisor invitation</button>
          </form>
          <p className="auth-helper">The invitation expires after seven days and is bound to this email. Email OTP establishes identity; the verified workplace invitation establishes supervision authority.</p>
          <div className="stack" style={{ marginTop: 20 }}>{state.invitations.filter((invitation) => invitation.organizationId === currentOrg.id && invitation.role === "workplace_supervisor").map((invitation) => <div className="panel" key={invitation.id}>
            <h3>{invitation.recipientName ?? invitation.recipientEmail}</h3><p>{invitation.recipientEmail} · {invitation.status} · expires {invitation.expiresAt.slice(0, 10)}</p>
            {invitation.status === "pending" && <button className="button outline" onClick={() => { const result = revokeSupervisorInvitation(activePersonaEmail, invitation.id, state); if (result.ok) saveAndSync(result.state, "Supervisor invitation revoked."); else setNotice({ type: "error", text: result.error ?? "Could not revoke invitation." }); }}>Revoke invitation</button>}
          </div>)}</div>
          <Link href="/sign-in">Open Sign in to simulate the invited account</Link>
        </section>}

        {/* TAB 1: ACYCLIC UNIT TREE */}
        {activeTab === "hierarchy" && (
          <div className="dash-grid">
            <div className="dash-left">
              <div className="panel">
                <div className="panel-top">
                  <div>
                    <span className="eyebrow">BUSINESS UNIT HIERARCHY</span>
                    <h2>Business locations and teams</h2>
                  </div>
                  <span className="badge neutral">{currentOrg.units.length} business units</span>
                </div>
                <p className="lead" style={{ marginTop: "8px" }}>
                  Organise your business into districts, locations and branches. Use only the levels your team needs.
                </p>

                {/* Tree render */}
                <div
                  style={{
                    marginTop: "20px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "12px",
                  }}
                >
                  {/* Root business card */}
                  <div
                    style={{
                      background: "#f5f5f5",
                      border: "2px solid #e5e5e5",
                      borderRadius: "12px",
                      padding: "16px",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <div>
                        <strong style={{ fontSize: "16px", color: "#0a0a0a" }}>{currentOrg.name}</strong>
                        <span
                          style={{
                            marginLeft: "8px",
                            fontSize: "11px",
                            background: "#0a0a0a",
                            color: "#ffffff",
                            padding: "2px 6px",
                            borderRadius: "4px",
                          }}
                        >
                          COMPANY ROOT
                        </span>
                      </div>
                      <span style={{ fontSize: "12px", color: "#0a0a0a" }}>
                        Capacity Limit: {currentOrg.capacityLimit ?? "Unlimited"} students
                      </span>
                    </div>
                  </div>

                  {/* Render unit nodes grouped hierarchically */}
                  {currentOrg.units.length === 0 ? (
                    <div className="empty-state">
                      <strong>No business units configured yet.</strong>
                      <span>Use Unit Structure tab to add branches.</span>
                    </div>
                  ) : (
                    currentOrg.units.map((unit) => {
                      const isPermitted = permittedUnitIds.has(unit.id);
                      const isSelected = selectedUnitId === unit.id;
                      const parent = currentOrg.units.find((u) => u.id === unit.parentId);
                      const descendants = resolveDescendants(unit.id, currentOrg.units);

                      return (
                        <div
                          key={unit.id}
                          className="business-tree-row"
                          style={{
                            marginLeft: unit.type === "district" ? "16px" : unit.type === "location" ? "32px" : "48px",
                            background: isSelected ? "#f5f5f5" : "#ffffff",
                            border: `1px solid ${isSelected ? "#616161" : isPermitted ? "#e5e5e5" : "#e5e5e5"}`,
                            borderRadius: "10px",
                            padding: "14px 18px",
                            opacity: isPermitted ? 1 : 0.6,
                            transition: "all 0.2s ease",
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              flexWrap: "wrap",
                              gap: "8px",
                            }}
                          >
                            <div>
                              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                <span
                                  style={{
                                    fontSize: "10px",
                                    fontWeight: 900,
                                    padding: "2px 6px",
                                    borderRadius: "4px",
                                    background:
                                      unit.type === "district"
                                        ? "#f5f5f5"
                                        : unit.type === "location"
                                        ? "#d9e5eb"
                                        : "#e6e0f2",
                                    color:
                                      unit.type === "district"
                                        ? "#0a0a0a"
                                        : unit.type === "location"
                                        ? "#1e3a47"
                                        : "#3d2b5c",
                                  }}
                                >
                                  {unit.type.toUpperCase()}
                                </span>
                                <strong style={{ fontSize: "14px", color: "#0a0a0a" }}>{unit.name}</strong>
                                {unit.isTrainingSite && (
                                  <span
                                    style={{
                                      fontSize: "10px",
                                      background: "#f5f5f5",
                                      color: "#0a0a0a",
                                      padding: "2px 6px",
                                      borderRadius: "10px",
                                      fontWeight: 800,
                                    }}
                                  >
                                    Approved Physical Site ✓
                                  </span>
                                )}
                              </div>
                              <div style={{ fontSize: "11px", color: "#525252", marginTop: "4px" }}>
                                Part of: <strong>{parent ? parent.name : "Main company"}</strong>
                                {unit.address && ` | Address: ${unit.address}`}
                              </div>
                            </div>

                            <div style={{ display: "flex", gap: "6px" }}>
                              {isPermitted ? (
                                <button
                                  onClick={() => setSelectedUnitId(isSelected ? "all" : unit.id)}
                                  className="button outline"
                                  style={{ fontSize: "11px", minHeight: "30px", padding: "4px 10px" }}
                                >
                                  {isSelected ? "Clear Scope Filter" : "Focus Scope Here"}
                                </button>
                              ) : (
                                <span style={{ fontSize: "11px", color: "#6b6b6b" }}>Outside your scope</span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {/* Right summary info */}
            <div className="stack">
              <div className="panel">
                <span className="eyebrow">SCOPED METRICS</span>
                <h2>Work awaiting attention</h2>
                <div style={{ marginTop: "18px", display: "grid", gap: "10px" }}>
                  <div
                    style={{
                      background: "#ffffff",
                      padding: "12px",
                      borderRadius: "8px",
                      display: "flex",
                      justifyContent: "space-between",
                    }}
                  >
                    <span>Pending Student Placements:</span>
                    <strong>{queues.pendingPlacements.length}</strong>
                  </div>
                  <div
                    style={{
                      background: "#ffffff",
                      padding: "12px",
                      borderRadius: "8px",
                      display: "flex",
                      justifyContent: "space-between",
                    }}
                  >
                    <span>Handover Tasks (Unreviewed Work):</span>
                    <strong style={{ color: queues.pendingHandovers.length > 0 ? "#a80320" : "inherit" }}>
                      {queues.pendingHandovers.length}
                    </strong>
                  </div>
                  <div
                    style={{
                      background: "#ffffff",
                      padding: "12px",
                      borderRadius: "8px",
                      display: "flex",
                      justifyContent: "space-between",
                    }}
                  >
                    <span>Staff in Permitted Subtree:</span>
                    <strong>{scopedStaff.length}</strong>
                  </div>
                  <div
                    style={{
                      background: "#ffffff",
                      padding: "12px",
                      borderRadius: "8px",
                      display: "flex",
                      justifyContent: "space-between",
                    }}
                  >
                    <span>Active Workplace Supervisors:</span>
                    <strong>{activeSupervisors.length}</strong>
                  </div>
                </div>
              </div>

              <div className="panel" style={{ background: "#f5f5f5", border: "1px dashed #e5e5e5" }}>
                <span className="eyebrow">SMALL BUSINESS ARCHITECTURE</span>
                <h3>Direct Branch Path Support</h3>
                <p style={{ fontSize: "12px", color: "#525252", lineHeight: 1.6 }}>
                  Notice how <strong>Coal City Digital Studio</strong> uses <code>Business → Enugu Office</code>{" "}
                  directly, without intermediate District or Location tiers. SIWIT gracefully supports both single-branch
                  studios and multi-district enterprise hierarchies without schema changes!
                </p>
                <button
                  onClick={() =>
                    handleSelectPersona(PRESET_PERSONAS.find((p) => p.orgId === "coal-city")!)
                  }
                  className="button dark"
                  style={{ fontSize: "11px", marginTop: "10px" }}
                >
                  Switch to Coal City Digital Studio View
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: SUBORDINATE MANAGER DELEGATION */}
        {activeTab === "delegation" && (
          <div className="content-grid">
            <div className="panel">
              <div className="panel-top">
                <div>
                  <span className="eyebrow">CRITICAL WORKFLOW SCENARIO</span>
                  <h2>Subordinate Manager Delegation</h2>
                </div>
                <span className="badge waiting">Guardrail Enforced</span>
              </div>
              <p className="lead" style={{ marginTop: "8px" }}>
                A senior manager (Owner or District Access Manager) can delegate subordinate managers (e.g. Location or
                Branch Access Managers) <strong>IF</strong> the grantor holds the <code>delegate_managers</code>{" "}
                capability with allowed subordinate roles.
              </p>

              <div
                style={{
                  background: "#f5f5f5",
                  border: "1px solid #e5e5e5",
                  borderRadius: "10px",
                  padding: "14px 18px",
                  margin: "18px 0",
                  fontSize: "13px",
                  color: "#0a0a0a",
                  lineHeight: 1.5,
                }}
              >
                <strong>Exact Scenario Demonstration:</strong>
                <ol style={{ margin: "8px 0 0 18px", padding: 0 }}>
                  <li>Lagos District Access Manager appoints an Ikeja Branch Access Manager.</li>
                  <li>
                    The newly appointed Branch Manager can then locally grant and remove supervisor roles{" "}
                    <strong>without needing per-action owner approval</strong>!
                  </li>
                  <li>
                    Strict guardrails prevent granting an equal/higher tier, peer/senior role, self-edit, or crossing
                    outside the grantor's subtree (e.g. into Abuja District).
                  </li>
                </ol>
              </div>

              {/* Delegation Form */}
              <form onSubmit={handleDelegateSubordinate} className="form-block">
                <label>
                  Target User Email:
                  <input
                    type="email"
                    value={delegationTargetEmail}
                    onChange={(e) => setDelegationTargetEmail(e.target.value)}
                    placeholder="e.g. new-branch-mgr@example.test"
                    required
                  />
                </label>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", width: "100%" }}>
                  <label>
                    Subordinate Role to Appoint:
                    <select
                      value={delegationRole}
                      onChange={(e) => setDelegationRole(e.target.value as RolePreset)}
                      style={{
                        padding: "10px",
                        borderRadius: "8px",
                        border: "1px solid #e5e5e5",
                        background: "#ffffff",
                      }}
                    >
                      <option value="location_access_manager">Location Access Manager (Tier 3)</option>
                      <option value="branch_access_manager">Branch Access Manager (Tier 4)</option>
                      <option value="district_access_manager">District Access Manager (Tier 2 - requires Owner)</option>
                    </select>
                  </label>

                  <label>
                    Target Unit (Within Grantor's Subtree):
                    <select
                      value={delegationUnitId}
                      onChange={(e) => setDelegationUnitId(e.target.value)}
                      style={{
                        padding: "10px",
                        borderRadius: "8px",
                        border: "1px solid #e5e5e5",
                        background: "#ffffff",
                      }}
                    >
                      <option value="">Select target unit...</option>
                      {currentOrg.units.map((u) => {
                        const inScope = permittedUnitIds.has(u.id);
                        return (
                          <option key={u.id} value={u.id} disabled={!inScope}>
                            {u.name} ({u.type}) {!inScope ? "(Outside Scope)" : ""}
                          </option>
                        );
                      })}
                    </select>
                  </label>
                </div>

                <div style={{ marginTop: "14px", display: "flex", gap: "10px" }}>
                  <button type="submit" className="button dark">
                    Appoint Subordinate Manager
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDelegationTargetEmail("ikeja-local@example.test");
                      setDelegationRole("branch_access_manager");
                      setDelegationUnitId("branch-ikeja");
                    }}
                    className="button outline"
                  >
                    Fill Scenario Example (Ikeja Branch Manager)
                  </button>
                </div>
              </form>
            </div>

            {/* Guardrail Denials Demonstration Box */}
            <div className="stack">
              <div className="panel">
                <span className="eyebrow">GUARDRAILS IN ACTION</span>
                <h3>Contract Denial Test Bench</h3>
                <p style={{ fontSize: "12px", color: "#525252" }}>
                  Click below to attempt illegal delegation actions and observe automatic contract rejection:
                </p>

                <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "14px" }}>
                  <button
                    onClick={() => {
                      // Attempt cross-district delegation
                      const res = delegateSubordinateManager(
                        activePersonaEmail,
                        currentOrg.id,
                        "intruder@example.test",
                        "branch_access_manager",
                        { unitId: "branch-maitama" },
                        state
                      );
                      setNotice({
                        type: res.ok ? "success" : "error",
                        text: res.ok ? "Allowed" : `DENIED: ${res.error}`,
                      });
                    }}
                    className="button outline"
                    style={{ fontSize: "11px", textAlign: "left", justifyContent: "flex-start" }}
                  >
                    ❌ Test: Lagos Manager delegating into Abuja District (Cross-District)
                  </button>

                  <button
                    onClick={() => {
                      // Attempt self-delegation or elevation
                      const res = delegateSubordinateManager(
                        activePersonaEmail,
                        currentOrg.id,
                        activePersonaEmail,
                        "business_owner",
                        {},
                        state
                      );
                      setNotice({
                        type: res.ok ? "success" : "error",
                        text: res.ok ? "Allowed" : `DENIED: ${res.error}`,
                      });
                    }}
                    className="button outline"
                    style={{ fontSize: "11px", textAlign: "left", justifyContent: "flex-start" }}
                  >
                    ❌ Test: Manager altering themselves or elevating to Owner
                  </button>

                  <button
                    onClick={() => {
                      // Attempt peer/senior delegation
                      const res = delegateSubordinateManager(
                        activePersonaEmail,
                        currentOrg.id,
                        "district-mgr@example.test",
                        "district_access_manager",
                        { unitId: "unit-lagos-dist" },
                        state
                      );
                      setNotice({
                        type: res.ok ? "success" : "error",
                        text: res.ok ? "Allowed" : `DENIED: ${res.error}`,
                      });
                    }}
                    className="button outline"
                    style={{ fontSize: "11px", textAlign: "left", justifyContent: "flex-start" }}
                  >
                    ❌ Test: Delegating equal/higher tier or modifying peer manager
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: STAFF & SUPERVISORS */}
        {activeTab === "staff" && <div style={{ marginBottom: 24 }}>{peopleTable}</div>}
        {activeTab === "staff" && (
          <div className="panel">
            <div className="panel-top">
              <div>
                <span className="eyebrow">UNIT & ROLE MANAGEMENT</span>
                <h2>Staff & Workplace Supervisors</h2>
              </div>
              <span className="badge neutral">Scope: {scopedStaff.length} Members</span>
            </div>
            <p className="lead" style={{ marginTop: "6px" }}>
              Local managers can grant/remove supervisor roles within their subtree without owner approval. The three
              removal actions are explicitly distinguished to protect staff duties and ensure unreviewed work enters the
              handover queue.
            </p>

            {/* Staff Table */}
            <div style={{ overflowX: "auto", marginTop: "16px" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px", textAlign: "left" }}>
                <thead>
                  <tr style={{ background: "#f5f5f5", borderBottom: "2px solid #e5e5e5" }}>
                    <th style={{ padding: "12px 14px" }}>Member / Email</th>
                    <th style={{ padding: "12px 14px" }}>Current Roles</th>
                    <th style={{ padding: "12px 14px" }}>Assigned Unit</th>
                    <th style={{ padding: "12px 14px" }}>Supervisor Status</th>
                    <th style={{ padding: "12px 14px" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {scopedStaff.map((m) => {
                    const isSupervisor = m.roles.includes("workplace_supervisor");
                    const hasSigningGrant = m.grants.some((g) => g.capability === "sign_logbook");
                    const unit = currentOrg.units.find((u) => u.id === m.unitId);
                    const isMemberOwner = m.userEmail.toLowerCase() === currentOrg.ownerEmail.toLowerCase();

                    return (
                      <tr key={m.id} style={{ borderBottom: "1px solid #e5e5e5" }}>
                        <td style={{ padding: "14px" }}>
                          <strong>{m.userName ?? m.userEmail}</strong>
                          <div style={{ color: "#525252", fontSize: "11px" }}>{m.userEmail}</div>
                          {isMemberOwner && (
                            <span style={{ fontSize: "10px", background: "#f5f5f5", padding: "1px 5px", borderRadius: "3px" }}>
                              OWNER
                            </span>
                          )}
                        </td>
                        <td style={{ padding: "14px" }}>
                          <div style={{ display: "flex", gap: "4px", flexWrap: "wrap" }}>
                            {m.roles.map((r) => (
                              <span
                                key={r}
                                style={{
                                  background: r.includes("owner")
                                    ? "#f5f5f5"
                                    : r.includes("manager")
                                    ? "#f5f5f5"
                                    : "#e2e3e5",
                                  padding: "2px 6px",
                                  borderRadius: "4px",
                                  fontSize: "10px",
                                  fontWeight: 700,
                                }}
                              >
                                {ROLE_LABELS[r] ?? r}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td style={{ padding: "14px" }}>
                          {unit ? (
                            <span>
                              <strong>{unit.name}</strong> ({unit.type})
                            </span>
                          ) : (
                            <span style={{ color: "#6b6b6b" }}>Company Root / All</span>
                          )}
                        </td>
                        <td style={{ padding: "14px" }}>
                          {isSupervisor && hasSigningGrant ? (
                            <span className="badge success">Active Signer ✓</span>
                          ) : isSupervisor ? (
                            <span className="badge waiting">Role without Grant</span>
                          ) : (
                            <span style={{ color: "#6b6b6b" }}>Not Supervisor</span>
                          )}
                        </td>
                        <td style={{ padding: "14px" }}>
                          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                            {/* Grant Supervisor Role Button */}
                            {!isSupervisor && (
                              <button
                                onClick={() => {
                                  const targetBranch = m.unitId || currentOrg.units.find((u) => u.type === "branch")?.id;
                                  if (targetBranch) {
                                    handleGrantSupervisor(m.userEmail, targetBranch);
                                  } else {
                                    setNotice({ type: "error", text: "Select a branch to grant supervisor role." });
                                  }
                                }}
                                className="button outline"
                                style={{ fontSize: "11px", minHeight: "30px", padding: "4px 8px" }}
                              >
                                + Grant Supervisor Role
                              </button>
                            )}

                            {/* Action 1: Remove Supervisor Role */}
                            {isSupervisor && (
                              <button
                                onClick={() => {
                                  setRemovalTarget({
                                    type: "supervisor_role",
                                    email: m.userEmail,
                                    name: m.userName,
                                    unitId: m.unitId,
                                    branchId: m.unitId,
                                  });
                                }}
                                style={{
                                  background: "#f5f5f5",
                                  border: "1px solid #8a8a8a",
                                  color: "#0a0a0a",
                                  borderRadius: "6px",
                                  fontSize: "11px",
                                  padding: "4px 8px",
                                  fontWeight: 700,
                                  cursor: "pointer",
                                }}
                              >
                                1. Revoke Supervisor Role
                              </button>
                            )}

                            {/* Action 2: Remove from Unit */}
                            {m.unitId && !isMemberOwner && (
                              <button
                                onClick={() => {
                                  setRemovalTarget({
                                    type: "unit",
                                    email: m.userEmail,
                                    name: m.userName,
                                    unitId: m.unitId,
                                  });
                                }}
                                style={{
                                  background: "#f5f5f5",
                                  border: "1px solid #e5e5e5",
                                  color: "#0a0a0a",
                                  borderRadius: "6px",
                                  fontSize: "11px",
                                  padding: "4px 8px",
                                  fontWeight: 700,
                                  cursor: "pointer",
                                }}
                              >
                                2. Remove from Unit
                              </button>
                            )}

                            {/* Action 3: Remove from Org */}
                            {!isMemberOwner && isOwner && (
                              <button
                                onClick={() => {
                                  setRemovalTarget({
                                    type: "organization",
                                    email: m.userEmail,
                                    name: m.userName,
                                  });
                                }}
                                style={{
                                  background: "#fdecee",
                                  border: "1px solid #d90429",
                                  color: "#a80320",
                                  borderRadius: "6px",
                                  fontSize: "11px",
                                  padding: "4px 8px",
                                  fontWeight: 700,
                                  cursor: "pointer",
                                }}
                              >
                                3. Remove from Org
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 5: HANDOVER QUEUE */}
        {activeTab === "handovers" && (
          <div className="panel">
            <div className="panel-top">
              <div>
                <span className="eyebrow">UNREVIEWED WORK & RESOLUTION</span>
                <h2>Supervisor Handover Queue</h2>
              </div>
              <span className="badge waiting">{queues.pendingHandovers.length} Pending Tasks</span>
            </div>
            <p className="lead" style={{ marginTop: "6px" }}>
              When a supervisor's role is revoked, their unreviewed student submissions are automatically transferred to
              this Handover Queue. Replacement supervisors can be appointed, or authorized coordinators can resolve the
              handover with an evidence-based exception decision.
            </p>

            {state.handoverTasks.filter((h) => h.businessId === currentOrg.id).length === 0 ? (
              <div className="empty-state">
                <strong>Handover Queue is empty.</strong>
                <span>All past reviews have been settled or assigned cleanly.</span>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "14px", marginTop: "16px" }}>
                {state.handoverTasks
                  .filter((h) => h.businessId === currentOrg.id)
                  .map((task) => {
                    const isPending = task.status === "pending";

                    return (
                      <div
                        key={task.id}
                        style={{
                          border: "1px solid #e5e5e5",
                          borderRadius: "12px",
                          padding: "18px",
                          background: isPending ? "#ffffff" : "#ffffff",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                          <div>
                            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                              <strong style={{ fontSize: "15px", color: "#0a0a0a" }}>
                                Student: {task.studentEmail}
                              </strong>
                              <span
                                className={`badge ${isPending ? "alert" : "success"}`}
                                style={{ fontSize: "10px" }}
                              >
                                {task.status.toUpperCase()}
                              </span>
                            </div>
                            <div style={{ fontSize: "12px", color: "#525252", marginTop: "6px" }}>
                              Previous Supervisor: <strong>{task.previousSupervisorEmail}</strong> | Entry Date:{" "}
                              <code>{task.entryDate}</code> | Reason: <em>{task.reason}</em>
                            </div>
                            {task.exceptionDecision && (
                              <div
                                style={{
                                  marginTop: "8px",
                                  padding: "8px 12px",
                                  background: "#f5f5f5",
                                  borderRadius: "6px",
                                  fontSize: "12px",
                                  color: "#0a0a0a",
                                }}
                              >
                                <strong>Resolved Decision:</strong> {task.exceptionDecision.decision} by{" "}
                                {task.exceptionDecision.decidedBy} ({task.exceptionDecision.notes})
                              </div>
                            )}
                          </div>

                          {isPending && (
                            <button
                              onClick={() => setResolvingHandoverId(task.id)}
                              className="button dark"
                              style={{ fontSize: "11px", minHeight: "30px", padding: "4px 10px" }}
                            >
                              Resolve Handover
                            </button>
                          )}
                        </div>

                        {/* Handover resolution form */}
                        {resolvingHandoverId === task.id && (
                          <div
                            style={{
                              marginTop: "14px",
                              paddingTop: "14px",
                              borderTop: "1px solid #e5e5e5",
                              display: "flex",
                              flexDirection: "column",
                              gap: "10px",
                            }}
                          >
                            <label style={{ fontSize: "12px", fontWeight: 700 }}>
                              Exception Decision:
                              <select
                                value={handoverDecision}
                                onChange={(e) =>
                                  setHandoverDecision(e.target.value as "approve" | "reject" | "reassign")
                                }
                                style={{
                                  padding: "8px",
                                  borderRadius: "6px",
                                  border: "1px solid #e5e5e5",
                                  marginLeft: "8px",
                                }}
                              >
                                <option value="reassign">Reassign to Replacement Supervisor</option>
                                <option value="approve">Evidence-Based Coordinator Approval</option>
                                <option value="reject">Reject Entry</option>
                              </select>
                            </label>
                            <input
                              type="text"
                              value={handoverNotes}
                              onChange={(e) => setHandoverNotes(e.target.value)}
                              placeholder="Notes / evidence justification for exception decision..."
                              style={{
                                padding: "8px 12px",
                                borderRadius: "6px",
                                border: "1px solid #e5e5e5",
                                fontSize: "12px",
                              }}
                            />
                            <div style={{ display: "flex", gap: "8px" }}>
                              <button
                                onClick={() => handleResolveHandover(task.id)}
                                className="button dark"
                                style={{ fontSize: "11px", minHeight: "30px" }}
                              >
                                Commit Resolution
                              </button>
                              <button
                                onClick={() => setResolvingHandoverId(null)}
                                className="button outline"
                                style={{ fontSize: "11px", minHeight: "30px" }}
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        )}

        {/* TAB 6: UNIT STRUCTURE & REPARENT */}
        {activeTab === "structure" && (
          <div className="dash-grid">
            <div className="dash-left">
              <div className="panel">
                <div className="panel-top">
                  <div>
                    <span className="eyebrow">TREE MUTATION</span>
                    <h2>Reparent / Move Business Unit</h2>
                  </div>
                  <span className="badge waiting">Cycle Guarded</span>
                </div>
                <p className="lead" style={{ marginTop: "6px" }}>
                  Move a branch or location under a new parent unit. Inherited permissions are re-evaluated immediately,
                  while stable IDs and explicit branch grants are preserved. Cycle creation and foreign parent units are
                  strictly rejected!
                </p>

                <form onSubmit={handleMoveUnit} className="form-block">
                  <label>
                    Select Unit to Move:
                    <select
                      value={moveUnitId}
                      onChange={(e) => setMoveUnitId(e.target.value)}
                      required
                      style={{ padding: "10px", borderRadius: "8px", border: "1px solid #e5e5e5", background: "#ffffff" }}
                    >
                      <option value="">Select unit...</option>
                      {currentOrg.units.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name} ({u.type.toUpperCase()})
                        </option>
                      ))}
                    </select>
                  </label>

                  <label>
                    New Parent Unit:
                    <select
                      value={moveTargetParentId}
                      onChange={(e) => setMoveTargetParentId(e.target.value)}
                      style={{ padding: "10px", borderRadius: "8px", border: "1px solid #e5e5e5", background: "#ffffff" }}
                    >
                      <option value="root">Company Root (No parent)</option>
                      {currentOrg.units.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name} ({u.type.toUpperCase()})
                        </option>
                      ))}
                    </select>
                  </label>

                  <button type="submit" className="button dark" style={{ marginTop: "10px" }}>
                    Execute Reparent with Impact Check
                  </button>
                </form>
              </div>
            </div>

            {/* Create new unit */}
            <div className="stack">
              <div className="panel">
                <span className="eyebrow">ADD UNIT</span>
                <h2>Add Business Unit</h2>
                <form onSubmit={handleCreateUnit} className="form-block" style={{ marginTop: "14px" }}>
                  <label>
                    Unit Name:
                    <input
                      type="text"
                      value={newUnitName}
                      onChange={(e) => setNewUnitName(e.target.value)}
                      placeholder="e.g. Victoria Island Branch"
                      required
                    />
                  </label>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", width: "100%" }}>
                    <label>
                      Unit Type:
                      <select
                        value={newUnitType}
                        onChange={(e) => setNewUnitType(e.target.value as "district" | "location" | "branch")}
                        style={{ padding: "10px", borderRadius: "8px", border: "1px solid #e5e5e5", background: "#ffffff" }}
                      >
                        <option value="branch">Branch (Training Site)</option>
                        <option value="location">Location (Grouping)</option>
                        <option value="district">District (Regional)</option>
                      </select>
                    </label>

                    <label>
                      Parent Unit:
                      <select
                        value={newUnitParentId}
                        onChange={(e) => setNewUnitParentId(e.target.value)}
                        style={{ padding: "10px", borderRadius: "8px", border: "1px solid #e5e5e5", background: "#ffffff" }}
                      >
                        <option value="root">Company Root</option>
                        {currentOrg.units.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name} ({u.type})
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <label>
                    Physical Address (for training branches):
                    <input
                      type="text"
                      value={newUnitAddress}
                      onChange={(e) => setNewUnitAddress(e.target.value)}
                      placeholder="e.g. 14 Adeola Odeku St, Victoria Island"
                    />
                  </label>

                  <button type="submit" className="button dark" style={{ width: "100%", marginTop: "8px" }}>
                    + Create Unit
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* TAB 7: AGGREGATE OPERATIONS & OWNERSHIP */}
        {activeTab === "owner-ops" && (
          <div className="dash-grid">
            <div className="dash-left">
              <div className="panel">
                <div className="panel-top">
                  <div>
                    <span className="eyebrow">EXECUTIVE SUMMARY</span>
                    <h2>Aggregate Operations (Owner View)</h2>
                  </div>
                  <span className="badge success">CAC Verified RC-192837</span>
                </div>
                <p className="lead" style={{ marginTop: "6px" }}>
                  Company-wide visibility across all districts. Local appointments run without per-action owner
                  approvals, while escalations and verified identity remain under executive governance.
                </p>

                <div className="metric-row" style={{ marginTop: "18px" }}>
                  <div className="metric-panel" style={{ background: "#ffffff", border: "1px solid #e5e5e5" }}>
                    <span className="eyebrow">APPROVED TRAINING SITES</span>
                    <strong>{currentOrg.units.filter((u) => u.isTrainingSite).length}</strong>
                    <span>Verified physical facilities</span>
                  </div>
                  <div className="metric-panel" style={{ background: "#ffffff", border: "1px solid #e5e5e5" }}>
                    <span className="eyebrow">ACTIVE STUDENTS</span>
                    <strong>{state.placements.filter((p) => p.businessId === currentOrg.id && p.status === "active").length}</strong>
                    <span>Currently placed</span>
                  </div>
                  <div className="metric-panel" style={{ background: "#ffffff", border: "1px solid #e5e5e5" }}>
                    <span className="eyebrow">TOTAL STAFF MEMBERS</span>
                    <strong>{state.memberships.filter((m) => m.organizationId === currentOrg.id && m.active).length}</strong>
                    <span>Across all tiers</span>
                  </div>
                  <div className="metric-panel" style={{ background: "#ffffff", border: "1px solid #e5e5e5" }}>
                    <span className="eyebrow">UNRESOLVED HANDOVERS</span>
                    <strong style={{ color: queues.pendingHandovers.length > 0 ? "#a80320" : "inherit" }}>
                      {queues.pendingHandovers.length}
                    </strong>
                    <span>Escalated items</span>
                  </div>
                </div>

                {/* Approved Branch Map Listings */}
                <div style={{ marginTop: "24px" }}>
                  <h3>Approved Physical Training Sites</h3>
                  <div style={{ display: "grid", gap: "10px", marginTop: "10px" }}>
                    {currentOrg.units
                      .filter((u) => u.isTrainingSite)
                      .map((branch) => (
                        <div
                          key={branch.id}
                          style={{
                            padding: "12px 16px",
                            border: "1px solid #e5e5e5",
                            borderRadius: "8px",
                            background: "#ffffff",
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                          }}
                        >
                          <div>
                            <strong>{branch.name}</strong>
                            <div style={{ fontSize: "11px", color: "#525252" }}>{branch.address ?? "Physical training location"}</div>
                          </div>
                          <span className="badge success">Verified Site ✓</span>
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Ownership Transfer Flow */}
            <div className="stack">
              <div className="panel" style={{ border: "1px solid #e5e5e5" }}>
                <span className="eyebrow" style={{ color: "#a80320" }}>
                  CRITICAL GOVERNANCE ACTION
                </span>
                <h2>Ownership Transfer</h2>
                <p style={{ fontSize: "12px", color: "#525252", marginTop: "6px" }}>
                  Transfer the legal ownership of <strong>{currentOrg.name}</strong> to an eligible recipient.
                  Last-owner protection blocks deletion; this transfer is atomic and audited.
                </p>

                <form onSubmit={handleTransferOwnership} className="form-block">
                  <label>
                    New Owner Email Address:
                    <input
                      type="email"
                      value={transferTargetEmail}
                      onChange={(e) => setTransferTargetEmail(e.target.value)}
                      placeholder="e.g. successor@example.test"
                      required
                    />
                  </label>

                  <div className="consent-row" style={{ marginTop: "12px" }}>
                    <input
                      type="checkbox"
                      id="retainStaff"
                      checked={retainOwnerAsStaff}
                      onChange={(e) => setRetainOwnerAsStaff(e.target.checked)}
                    />
                    <label htmlFor="retainStaff" style={{ fontSize: "12px", cursor: "pointer" }}>
                      Retain current owner as active operations staff after transfer
                    </label>
                  </div>

                  <div className="consent-row">
                    <input
                      type="checkbox"
                      id="transferConfirm"
                      checked={transferConfirmed}
                      onChange={(e) => setTransferConfirmed(e.target.checked)}
                      required
                    />
                    <label htmlFor="transferConfirm" style={{ fontSize: "12px", color: "#a80320", cursor: "pointer" }}>
                      I confirm that I am relinquishing primary owner authority over this business entity.
                    </label>
                  </div>

                  <button
                    type="submit"
                    style={{
                      background: "#d90429",
                      color: "#ffffff",
                      border: "none",
                      borderRadius: "8px",
                      padding: "12px 18px",
                      fontWeight: 800,
                      fontSize: "12px",
                      cursor: "pointer",
                      width: "100%",
                      marginTop: "12px",
                    }}
                  >
                    Transfer Business Ownership Now
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* TAB 8: AUDIT LOG */}
        {activeTab === "audit" && (
          <div className="panel">
            <div className="panel-top">
              <div>
                <span className="eyebrow">IMMUTABLE OPERATIONS LOG</span>
                <h2>Organizational Audit History</h2>
              </div>
              <span className="badge neutral">{state.auditLogs.length} Records</span>
            </div>

            <div style={{ marginTop: "18px", display: "flex", flexDirection: "column", gap: "10px" }}>
              {state.auditLogs.length === 0 ? (
                <div className="empty-state">No actions logged yet in this session.</div>
              ) : (
                state.auditLogs.map((log) => (
                  <div
                    key={log.id}
                    style={{
                      borderBottom: "1px solid #e5e5e5",
                      paddingBottom: "10px",
                      fontSize: "12px",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <strong>{log.action}</strong>
                      <span style={{ color: "#6b6b6b", fontSize: "11px" }}>{new Date(log.timestamp).toLocaleString()}</span>
                    </div>
                    <div style={{ color: "#525252", marginTop: "3px" }}>
                      Actor: <strong>{log.actorEmail}</strong>
                    </div>
                    <div
                      style={{
                        background: "#ffffff",
                        padding: "6px 10px",
                        borderRadius: "6px",
                        fontFamily: "monospace",
                        fontSize: "11px",
                        marginTop: "5px",
                        color: "#0a0a0a",
                        overflowX: "auto",
                      }}
                    >
                      {JSON.stringify(log.details)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* REMOVAL MODAL */}
        {removalTarget && (
          <div
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(16, 28, 23, 0.65)",
              display: "grid",
              placeItems: "center",
              zIndex: 100,
              padding: "20px",
            }}
          >
            <div
              style={{
                background: "#ffffff",
                borderRadius: "16px",
                maxWidth: "540px",
                width: "100%",
                padding: "28px",
                boxShadow: "0 20px 40px rgba(0,0,0,0.25)",
              }}
            >
              <h2 style={{ fontSize: "20px", margin: "0 0 10px", color: "#0a0a0a" }}>
                Confirm Scoped Removal:{" "}
                {removalTarget.type === "supervisor_role"
                  ? "Revoke Supervisor Role"
                  : removalTarget.type === "unit"
                  ? "Remove From Unit"
                  : "Remove From Organization"}
              </h2>
              <p style={{ fontSize: "13px", color: "#525252", lineHeight: 1.5, margin: 0 }}>
                Target: <strong>{removalTarget.email}</strong> ({removalTarget.name ?? "Member"})
              </p>

              {/* Impact summary explanation */}
              <div
                style={{
                  background: "#f5f5f5",
                  border: "1px solid #e5e5e5",
                  borderRadius: "8px",
                  padding: "12px 14px",
                  margin: "16px 0",
                  fontSize: "12px",
                  color: "#0a0a0a",
                  lineHeight: 1.5,
                }}
              >
                {removalTarget.type === "supervisor_role" && (
                  <div>
                    <strong>Impact of Revoking Supervisor Role:</strong>
                    <ul style={{ margin: "6px 0 0 16px", padding: 0 }}>
                      <li>Revokes signing grants in branch <code>{removalTarget.branchId}</code>.</li>
                      <li>Closes all active student signing assignments.</li>
                      <li>
                        Moves all pending unreviewed logbook entries into the <strong>Handover Queue</strong>.
                      </li>
                      <li>
                        <strong>PRESERVES</strong> other staff duties (Operations Staff, Intake Manager, or local
                        branch coordination).
                      </li>
                    </ul>
                  </div>
                )}
                {removalTarget.type === "unit" && (
                  <div>
                    <strong>Impact of Unit Removal:</strong> Removes grants tied to unit{" "}
                    <code>{removalTarget.unitId}</code>. Grants and memberships in other units are preserved.
                  </div>
                )}
                {removalTarget.type === "organization" && (
                  <div>
                    <strong>Impact of Organization Removal:</strong> Entirely revokes membership in {currentOrg.name}.
                    Last-owner removal is strictly blocked by the contract.
                  </div>
                )}
              </div>

              <label style={{ display: "block", fontSize: "12px", fontWeight: 700, marginBottom: "6px" }}>
                Recorded Reason (Audited):
                <input
                  type="text"
                  value={removalReason}
                  onChange={(e) => setRemovalReason(e.target.value)}
                  placeholder="e.g. Role rotation, departure, or reallocation..."
                  style={{
                    width: "100%",
                    padding: "10px",
                    borderRadius: "8px",
                    border: "1px solid #e5e5e5",
                    marginTop: "4px",
                  }}
                  required
                />
              </label>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "20px" }}>
                <button
                  type="button"
                  onClick={() => {
                    setRemovalTarget(null);
                    setRemovalReason("");
                  }}
                  className="button outline"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={executeRemoval}
                  style={{
                    background: "#d90429",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "8px",
                    padding: "10px 18px",
                    fontWeight: 800,
                    fontSize: "12px",
                    cursor: "pointer",
                  }}
                >
                  Confirm & Commit Removal
                </button>
              </div>
            </div>
          </div>
        )}
    </ManagementShell>
  );
}
