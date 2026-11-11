"use client";

import { DAILY_ENTRY_MAX_CHARS } from "@/lib/entry-limits";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  loadContractState,
  saveContractState,
  type AccountContractState,
  submitDailyEntry,
  proposeRevision,
  requestPlacement,
  changeStudentTrainingCenter,
  updateStudentPersonalProfile,
  type DailyEntry,
  type AttendanceClaim,
} from "@/lib/account-contract";
import { loadSession } from "@/lib/demo-auth";
import { duplicateEvidenceWeek, type EvidenceImage } from "@/lib/evidence";
import LogbookDocument from "../app/logbook-document";
import type { DemoState, DemoWorkplace } from "@/lib/demo";
import { resolveInstitutionTemplate } from "@/lib/template-registry";

type StudentNavCapsule = "dashboard" | "workplace" | "logbook" | "reports";

interface StudentProfile {
  name: string;
  email: string;
  matricNumber: string;
  department: string;
  institutionName: string;
  session: string;
  photoUrl?: string;
}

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

export default function StudentDashboard() {
  const [contractState, setContractState] = useState<AccountContractState | null>(null);
  const [activeCapsule, setActiveCapsule] = useState<StudentNavCapsule>("dashboard");
  const [profileOpen, setProfileOpen] = useState(false);
  const [noticesOpen, setNoticesOpen] = useState(false);
  const [noticeFeedback, setNoticeFeedback] = useState<{ type: "success" | "error" | "info"; msg: string } | null>(null);

  // Dynamic student identity from session or claimed roster record
  const [activeStudentEmail, setActiveStudentEmail] = useState<string>("amara@example.test");
  const studentEmail = activeStudentEmail;
  const [studentPhoto, setStudentPhoto] = useState<string>("/avatar-amara.png");
  const [editPhotoUrl, setEditPhotoUrl] = useState<string>("/avatar-amara.png");
  const [photoSavedMsg, setPhotoSavedMsg] = useState("");

  // Placement search filters
  const [courseFilterOnly, setCourseFilterOnly] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedBranchId, setSelectedBranchId] = useState("");
  const [desiredStartDate, setDesiredStartDate] = useState("2026-09-07");
  const [desiredEndDate, setDesiredEndDate] = useState("2026-12-07");

  // Logbook form state
  const [entryDate, setEntryDate] = useState("2026-09-14");
  const [summary, setSummary] = useState("");
  const [skills, setSkills] = useState("");
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);

  // Evidence state
  const [evidenceList, setEvidenceList] = useState<EvidenceImage[]>([]);

  // Completion OTP state
  const [completionStep, setCompletionStep] = useState<"idle" | "otp_prompt" | "complete">("idle");
  const [enteredOtp, setEnteredOtp] = useState("");
  const completionOtpSecret = "829104";

  useEffect(() => {
    const loaded = loadContractState();
    setContractState(loaded);

    const session = loadSession();
    if (session?.email) {
      setActiveStudentEmail(session.email);
    } else if (loaded) {
      const claimed = loaded.rosterRecords.find((r) => r.status === "claimed");
      if (claimed) {
        setActiveStudentEmail(claimed.email);
      }
    }

    // Load initial evidence from storage or seed
    try {
      const stored = localStorage.getItem("siwapp-demo-evidence-v1");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) setEvidenceList(parsed);
      } else {
        // Initial sample evidence for Week 1
        setEvidenceList([
          {
            name: "server_rack_cabling_week1.jpg",
            dataUrl: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='400' height='300' viewBox='0 0 400 300'><rect width='400' height='300' fill='%23223330'/><text x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%23aed9cf' font-family='sans-serif' font-size='16'>Server Rack Cabling &amp; Port Setup (Week 1)</text></svg>",
            date: "2026-09-11",
          },
        ]);
      }
    } catch {
      // Storage unavailable
    }
  }, []);

  // Save evidence to localStorage
  useEffect(() => {
    if (evidenceList.length > 0) {
      try {
        localStorage.setItem("siwapp-demo-evidence-v1", JSON.stringify(evidenceList));
      } catch {
        // storage quota exceeded
      }
    }
  }, [evidenceList]);

  const rosterRecord = useMemo(() => {
    if (!contractState) return null;
    return (
      contractState.rosterRecords.find(
        (r) => r.email.toLowerCase() === studentEmail.toLowerCase()
      ) ?? null
    );
  }, [contractState, studentEmail]);

  const studentOrg = useMemo(() => {
    if (!contractState || !rosterRecord) return null;
    return contractState.organizations.find((o) => o.id === rosterRecord.institutionId) ?? null;
  }, [contractState, rosterRecord]);

  const profile: StudentProfile = useMemo(() => {
    const defaultName = rosterRecord?.fullName || (studentEmail.toLowerCase() === "amara@example.test" ? "Amara Okafor" : studentEmail.split("@")[0]);
    return {
      name: defaultName,
      email: studentEmail,
      matricNumber: rosterRecord?.matricNumber ?? (studentEmail.includes("apex") ? "AIT/SE/2026/042" : "CARITAS/CE/2026/001"),
      department: rosterRecord?.department ?? (studentEmail.includes("apex") ? "Software Engineering" : "Computer Engineering"),
      institutionName: studentOrg?.name ?? (studentEmail.includes("apex") ? "Apex Institute of Technology" : "Caritas University"),
      session: rosterRecord?.session ?? "2026/2027",
      photoUrl: studentPhoto,
    };
  }, [rosterRecord, studentOrg, studentEmail, studentPhoto]);

  const studentReviews = useMemo(() => {
    if (!contractState) return [];
    return (contractState.institutionalReviews ?? []).filter(
      (r) => r.studentEmail.toLowerCase() === studentEmail.toLowerCase()
    );
  }, [contractState, studentEmail]);

  const handleUpdatePhoto = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contractState) return;
    const res = updateStudentPersonalProfile(studentEmail, { photoUrl: editPhotoUrl.trim() }, contractState);
    if (res.ok) {
      setContractState(res.state);
      saveContractState(res.state);
      setStudentPhoto(editPhotoUrl.trim());
      setPhotoSavedMsg("Personal profile photo updated.");
      setTimeout(() => setPhotoSavedMsg(""), 3500);
    } else {
      setNoticeFeedback({ type: "error", msg: res.error ?? "Failed to update profile photo." });
    }
  };

  // Current placement
  const placement = useMemo(() => {
    if (!contractState) return null;
    return (
      contractState.placements.find(
        (p) =>
          p.studentEmail.toLowerCase() === studentEmail.toLowerCase() &&
          p.status !== "declined"
      ) ?? null
    );
  }, [contractState, studentEmail]);

  const resolvedTemplateResult = useMemo(() => {
    return resolveInstitutionTemplate({
      institutionId: studentOrg?.id ?? rosterRecord?.institutionId,
      pinnedTemplateId: rosterRecord?.pinnedTemplateId ?? placement?.pinnedTemplateId ?? studentOrg?.assignedTemplateId,
      pinnedTemplateVersion: rosterRecord?.pinnedTemplateVersion ?? placement?.pinnedTemplateVersion,
      stateTemplates: contractState?.templates,
    });
  }, [studentOrg, rosterRecord, placement, contractState]);

  const activeTemplate = resolvedTemplateResult.template;

  // Current workplace & branch
  const activeWorkplace = useMemo(() => {
    if (!contractState || !placement) return null;
    return contractState.organizations.find((o) => o.id === placement.businessId) ?? null;
  }, [contractState, placement]);

  const activeBranch = useMemo(() => {
    if (!activeWorkplace || !placement) return null;
    return activeWorkplace.units.find((u) => u.id === placement.branchId) ?? null;
  }, [activeWorkplace, placement]);

  // Assigned supervisor
  const activeAssignment = useMemo(() => {
    if (!contractState) return null;
    return (
      contractState.supervisorAssignments.find(
        (a) =>
          a.studentEmail.toLowerCase() === studentEmail.toLowerCase() &&
          a.status === "accepted"
      ) ?? null
    );
  }, [contractState, studentEmail]);

  // Available verified training centers for discovery
  const trainingCenters = useMemo(() => {
    if (!contractState) return [];
    return contractState.organizations.filter(
      (o) => o.type === "business" && o.verificationStatus === "verified"
    );
  }, [contractState]);

  // Filtered training centers
  const filteredWorkplaces = useMemo(() => {
    return trainingCenters.filter((biz) => {
      if (courseFilterOnly) {
        // Computer Engineering is relevant to IT, Software, Systems, Digital
        const relevantKeywords = ["systems", "tech", "data", "digital", "engineering", "network"];
        const matchesCourse = relevantKeywords.some((k) =>
          biz.name.toLowerCase().includes(k)
        );
        if (!matchesCourse) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = biz.name.toLowerCase().includes(q);
        const matchesBranch = biz.units.some(
          (u) => u.name.toLowerCase().includes(q) || u.address?.toLowerCase().includes(q)
        );
        if (!matchesName && !matchesBranch) return false;
      }

      return true;
    });
  }, [trainingCenters, courseFilterOnly, searchQuery]);

  // Daily entries for Amara
  const studentEntries = useMemo(() => {
    if (!contractState) return [];
    return contractState.dailyEntries
      .filter((e) => e.studentEmail.toLowerCase() === studentEmail.toLowerCase())
      .sort((a, b) => (a.date > b.date ? -1 : 1));
  }, [contractState, studentEmail]);

  // Attendance claims for Amara
  const attendanceClaims = useMemo(() => {
    if (!contractState) return [];
    return contractState.attendanceClaims.filter(
      (c) => c.studentEmail.toLowerCase() === studentEmail.toLowerCase()
    );
  }, [contractState, studentEmail]);

  // Weekly sign-offs for Amara
  const weeklySignOffs = useMemo(() => {
    if (!contractState) return [];
    return contractState.signOffs.filter(
      (s) => s.studentEmail.toLowerCase() === studentEmail.toLowerCase()
    );
  }, [contractState, studentEmail]);

  // School notices / announcements
  const schoolNotices = useMemo(() => {
    if (!contractState) return [];
    return contractState.announcements ?? [];
  }, [contractState]);

  // Training start date for duplicate evidence calculations
  const trainingStart = placement?.desiredDates.start ?? "2026-09-07";

  // Check completion readiness
  const completionChecks = useMemo(() => {
    const hasActivePlacement = placement?.status === "active";
    const hasEntries = studentEntries.length >= 5;
    const hasReviewed = studentEntries.some((e) => e.status === "approved");
    const hasEvidence = evidenceList.length >= 1;
    const hasAttendance = attendanceClaims.some((c) => c.status === "confirmed");

    const allPassed = hasActivePlacement && hasEntries && hasReviewed && hasEvidence && hasAttendance;

    return {
      hasActivePlacement,
      hasEntries,
      hasReviewed,
      hasEvidence,
      hasAttendance,
      allPassed,
    };
  }, [placement, studentEntries, evidenceList, attendanceClaims]);

  if (!contractState) {
    return (
      <main className="loading" aria-label="Loading Student Dashboard">
        <span>Loading Student Dashboard...</span>
      </main>
    );
  }

  // Action: Request Placement
  const handleRequestPlacement = (businessId: string, branchId: string) => {
    const res = requestPlacement(
      studentEmail,
      businessId,
      branchId,
      { start: desiredStartDate, end: desiredEndDate },
      contractState
    );

    if (res.ok) {
      setContractState(res.state);
      saveContractState(res.state);
      setNoticeFeedback({
        type: "success",
        msg: "Placement request submitted! Awaiting employer intake response.",
      });
    } else {
      setNoticeFeedback({ type: "error", msg: res.error ?? "Failed to request placement." });
    }
  };

  // Action: Accept Changed Terms
  const handleAcceptTerms = () => {
    if (!placement) return;
    const updatedPlacements = contractState.placements.map((p) =>
      p.id === placement.id
        ? { ...p, status: "accepted" as const, desiredDates: p.proposedDates ?? p.desiredDates }
        : p
    );
    const nextState = { ...contractState, placements: updatedPlacements };
    setContractState(nextState);
    saveContractState(nextState);
    setNoticeFeedback({
      type: "success",
      msg: "Proposed terms accepted! Awaiting employer supervisor confirmation.",
    });
  };

  // Action: Submit Daily Entry (or Propose Revision)
  const handleSubmitEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!summary.trim()) {
      setNoticeFeedback({ type: "error", msg: "Daily entry summary cannot be empty." });
      return;
    }

    if (summary.trim().length > DAILY_ENTRY_MAX_CHARS) {
      setNoticeFeedback({ type: "error", msg: `Daily summary cannot exceed ${DAILY_ENTRY_MAX_CHARS} characters.` });
      return;
    }

    const existingForDate = studentEntries.find((item) => item.date === entryDate);

    // If editing an already submitted or approved entry, trigger proposeRevision!
    if (existingForDate && (existingForDate.status === "approved" || existingForDate.status === "submitted")) {
      const res = proposeRevision(studentEmail, entryDate, summary, skills, contractState);
      if (res.ok) {
        setContractState(res.state);
        saveContractState(res.state);
        setSummary("");
        setSkills("");
        setEditingEntryId(null);
        setNoticeFeedback({
          type: "success",
          msg: `Proposed revision v${existingForDate.version + 1} submitted for ${entryDate}. Awaiting supervisor review.`,
        });
      } else {
        setNoticeFeedback({ type: "error", msg: res.error ?? "Failed to propose revision." });
      }
      return;
    }

    // Otherwise standard entry submission
    const res = submitDailyEntry(studentEmail, entryDate, summary, skills, contractState);
    if (res.ok) {
      // Also add pending date-based attendance claim (NO arrival time, NO GPS!)
      const dateClaim: AttendanceClaim = {
        id: `att-${Date.now()}-${entryDate}`,
        studentEmail,
        businessId: placement?.businessId ?? "lagoon-systems",
        branchId: placement?.branchId ?? "branch-ikeja",
        date: entryDate,
        status: "pending",
      };

      const claims = res.state.attendanceClaims.some((c) => c.date === entryDate && c.studentEmail === studentEmail)
        ? res.state.attendanceClaims
        : [dateClaim, ...res.state.attendanceClaims];

      const nextState = { ...res.state, attendanceClaims: claims };
      setContractState(nextState);
      saveContractState(nextState);
      setSummary("");
      setSkills("");
      setNoticeFeedback({
        type: "success",
        msg: `Daily entry and date-based attendance claim submitted for ${entryDate}.`,
      });
    } else {
      setNoticeFeedback({ type: "error", msg: res.error ?? "Submission failed." });
    }
  };

  // Action: Upload Photo Evidence with Duplicate Rejection
  const handleUploadPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const candidate: EvidenceImage = {
        name: file.name,
        dataUrl,
        date: entryDate,
      };

      // Enforce duplicate rejection across different weeks!
      const duplicateWeek = duplicateEvidenceWeek(evidenceList, candidate, trainingStart);
      if (duplicateWeek !== null) {
        setNoticeFeedback({
          type: "error",
          msg: `Duplicate rejected: This photo (or filename "${file.name}") was already used in Week ${duplicateWeek}. Each training week requires genuine, distinct photo evidence of your activities.`,
        });
        return;
      }

      setEvidenceList((prev) => [candidate, ...prev]);
      setNoticeFeedback({
        type: "success",
        msg: `Photo evidence "${file.name}" uploaded successfully for Week of ${entryDate}.`,
      });
    };
    reader.readAsDataURL(file);
  };

  // Action: Confirm Completion with Second OTP Code
  const handleConfirmCompletion = () => {
    if (enteredOtp.trim() !== completionOtpSecret) {
      setNoticeFeedback({
        type: "error",
        msg: "Invalid verification code. Please enter the 6-digit confirmation code displayed on screen.",
      });
      return;
    }

    setCompletionStep("complete");
    setNoticeFeedback({
      type: "success",
      msg: `Industrial Training marked as COMPLETED! Your typed ${activeTemplate.branding.shortName ?? activeTemplate.branding.institutionName} logbook document is verified and ready for printing.`,
    });
  };

  // Action: Change Training Center
  const handleChangeTrainingCenter = () => {
    const conf = window.confirm(
      "Changing your training center preserves all earlier dated logbook entries, attendance claims, and supervisor sign-offs as immutable authentic history. Are you sure you want to close this placement and search for a new training center?"
    );
    if (!conf) return;

    const res = changeStudentTrainingCenter(studentEmail, contractState);
    if (res.ok) {
      setContractState(res.state);
      saveContractState(res.state);
      setProfileOpen(false);
      setActiveCapsule("workplace");
      setNoticeFeedback({
        type: "info",
        msg: "Previous placement closed. Prior entries and signatures remain preserved. You may now request placement at a new training center.",
      });
    } else {
      setNoticeFeedback({ type: "error", msg: res.error ?? "Failed to change training center." });
    }
  };

  // Adapter for LogbookDocument component
  const demoStateAdapter: DemoState = {
    version: 5,
    student: {
      name: profile.name,
      institution: profile.institutionName,
      course: profile.department,
      matricNumber: profile.matricNumber,
      email: profile.email,
    },
    studentRoster: [],
    workplaces: trainingCenters.map((b) => ({
      id: b.id,
      name: b.name,
      state: "Lagos",
      city: "Ikeja",
      address: b.units[0]?.address ?? "Lagos, Nigeria",
      sector: "Information Technology",
      relatedCourses: ["Computer Engineering", "Computer Science"],
      description: "Accredited SIWES training establishment",
      label: "Demo listing",
    })),
    placement: {
      id: placement?.id,
      businessId: placement?.businessId,
      siteId: placement?.branchId,
      workplaceId: placement?.businessId ?? null,
      status: placement?.status === "active" ? "active" : placement?.status === "accepted" ? "accepted" : "none",
      location: activeBranch ? { label: activeBranch.name, address: activeBranch.address ?? "Lagos" } : null,
      declinedWorkplaceIds: [],
    },
    checkIns: attendanceClaims.map((c) => ({
      date: c.date,
      status: c.status,
      note: c.note,
    })),
    entries: studentEntries.map((e) => ({
      date: e.date,
      summary: e.summary,
      skills: e.skills,
      status: e.status,
      feedback: e.feedback,
    })),
    weeklyReviews: weeklySignOffs.map((s) => ({
      weekStart: s.weekStart ?? "2026-09-07",
      status: "approved",
      feedback: s.remark,
    })),
    weeklyFocus: ["IT Infrastructure & Linux", "Docker Containers & PostgreSQL"],
    incidents: [],
    entitlement: {
      status: "active",
      provider: "OPay simulation",
    },
    notifications: [],
    announcements: schoolNotices.map((a) => ({
      id: a.id,
      date: a.publishedAt.slice(0, 10),
      title: a.title,
      body: a.body,
      postedBy: a.authorName ?? `${activeTemplate.branding.shortName ?? "Institution"} SIWES Coordinator`,
    })),
    completion: {
      status: completionStep === "complete" ? "complete" : "in_progress",
    },
    finalApproval: {
      status: "approved",
    },
  };

  const workplaceAdapter: DemoWorkplace | undefined = activeWorkplace
    ? {
        id: activeWorkplace.id,
        name: activeWorkplace.name,
        state: "Lagos",
        city: "Ikeja",
        address: activeBranch?.address ?? "Ikeja, Lagos",
        sector: "Information Technology",
        relatedCourses: ["Computer Engineering", "Computer Science"],
        description: "Accredited SIWES training establishment",
        label: "Demo listing",
      }
    : undefined;

  return (
    <div
      className="student-shell"
      style={{
        minHeight: "100vh",
        background: "#fffef2",
        color: "#162326",
        paddingBottom: "110px", // space for bottom capsule navigation
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Top Header Bar: Profile Photo button (Left) & School Notices Bell (Right) */}
      <header
        style={{
          height: "64px",
          padding: "0 20px",
          background: "#282d2a",
          color: "#fff",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          position: "sticky",
          top: 0,
          zIndex: 40,
          borderBottom: "1px solid #434c47",
        }}
      >
        {/* Top-Left: Profile Photo Button */}
        <button
          onClick={() => setProfileOpen(true)}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            background: "transparent",
            border: 0,
            cursor: "pointer",
            padding: 0,
            color: "#fff",
          }}
          aria-label="Open student profile"
        >
          <span
            className="avatar"
            style={{
              width: "36px",
              height: "36px",
              background: "#3c6158",
              border: "2px solid #a3cfc2",
              fontSize: "12px",
            }}
          >
            AO
          </span>
          <div style={{ textAlign: "left" }}>
            <strong style={{ fontSize: "13px", display: "block", lineHeight: "1.1" }}>
              {profile.name}
            </strong>
            <small style={{ fontSize: "10px", color: "#aed4ca" }}>
              {profile.matricNumber}
            </small>
          </div>
        </button>

        {/* Center: University Badge */}
        <div style={{ fontSize: "11px", fontWeight: 800, letterSpacing: "0.1em", color: "#d2ded9" }}>
          {(activeTemplate.branding.shortName ?? studentOrg?.name ?? "SIWIT").toUpperCase()} SIWES
        </div>

        {/* Top-Right: School Notices Bell Icon */}
        <button
          onClick={() => setNoticesOpen(true)}
          className="bell-button"
          style={{
            width: "38px",
            height: "38px",
            background: "#3e4844",
            border: "1px solid #57645f",
            cursor: "pointer",
          }}
          aria-label="Open school notices"
        >
          <Icon name="bell" size={18} />
          {schoolNotices.length > 0 && <i style={{ width: "10px", height: "10px", background: "#f4313f" }} />}
        </button>
      </header>

      {/* Profile Drawer / Modal */}
      {profileOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(18, 25, 23, 0.7)",
            zIndex: 60,
            display: "grid",
            placeItems: "center",
            padding: "16px",
          }}
        >
          <div
            style={{
              background: "#fffef2",
              width: "min(520px, 100%)",
              borderRadius: "20px",
              padding: "26px",
              boxShadow: "0 18px 45px rgba(0,0,0,0.3)",
              border: "1px solid #ccd8d5",
              maxHeight: "90vh",
              overflowY: "auto",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span className="eyebrow">STUDENT PROFILE</span>
              <button
                onClick={() => setProfileOpen(false)}
                style={{ background: "transparent", border: 0, fontSize: "22px", cursor: "pointer" }}
                aria-label="Close profile modal"
              >
                &times;
              </button>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "16px", marginTop: "18px" }}>
              {studentPhoto ? (
                <img
                  src={studentPhoto}
                  alt={profile.name}
                  style={{ width: "56px", height: "56px", borderRadius: "50%", objectFit: "cover", border: "2px solid #2e5950" }}
                />
              ) : (
                <span className="avatar large" style={{ background: "#2e5950", color: "#fff" }}>
                  {profile.name.slice(0, 2).toUpperCase()}
                </span>
              )}
              <div>
                <h3 style={{ margin: "0 0 4px", fontSize: "19px" }}>{profile.name}</h3>
                <div style={{ fontSize: "12px", color: "#546c72" }}>{profile.email}</div>
                <div style={{ fontSize: "12px", color: "#226352", fontWeight: 700 }}>
                  {profile.matricNumber}
                </div>
              </div>
            </div>

            {/* School Controlled Identity Notice with Exact Prompt Copy */}
            <div
              style={{
                background: "#eef6f3",
                border: "1px solid #c8e0d7",
                borderRadius: "12px",
                padding: "12px 14px",
                marginTop: "16px",
                fontSize: "12px",
                color: "#1d5242",
                lineHeight: "1.4",
              }}
            >
              <strong>Provided by your institution. Contact your school for corrections.</strong>
              <div style={{ fontSize: "11px", color: "#4f756b", marginTop: "2px" }}>
                Official identity records including your full legal name, matriculation number, institution, and department are controlled by your university registrar.
              </div>
            </div>

            {/* Read-Only School Particulars */}
            <div className="data-list" style={{ marginTop: "16px" }}>
              <div>
                <span>Full Name</span>
                <strong>{profile.name} <small style={{ color: "#74888d", fontWeight: 400 }}>(Read-Only)</small></strong>
              </div>
              <div>
                <span>Registration / Matric No</span>
                <strong>{profile.matricNumber} <small style={{ color: "#74888d", fontWeight: 400 }}>(Read-Only)</small></strong>
              </div>
              <div>
                <span>Institution</span>
                <strong>{profile.institutionName} <small style={{ color: "#74888d", fontWeight: 400 }}>(Read-Only)</small></strong>
              </div>
              <div>
                <span>Department</span>
                <strong>{profile.department} <small style={{ color: "#74888d", fontWeight: 400 }}>(Read-Only)</small></strong>
              </div>
              <div>
                <span>Session</span>
                <strong>{profile.session} <small style={{ color: "#74888d", fontWeight: 400 }}>(Read-Only)</small></strong>
              </div>
              <div>
                <span>Training Center</span>
                <strong>{activeWorkplace ? activeWorkplace.name : "None Selected"}</strong>
              </div>
              <div>
                <span>Approved Branch</span>
                <strong>{activeBranch ? activeBranch.name : "Not Assigned"}</strong>
              </div>
              <div>
                <span>Assigned Supervisor</span>
                <strong>{activeAssignment ? activeAssignment.supervisorEmail : "Pending Confirmation"}</strong>
              </div>
            </div>

            {/* Personal Profile Customization (Photo) */}
            <div style={{ marginTop: "20px", paddingTop: "16px", borderTop: "1px solid #cad6d4" }}>
              <span className="eyebrow">PERSONAL PROFILE CUSTOMIZATION</span>
              <h4 style={{ margin: "4px 0 8px", fontSize: "14px" }}>Profile Photo URL</h4>
              {photoSavedMsg && (
                <div style={{ color: "#24664a", fontSize: "12px", fontWeight: 700, marginBottom: "8px" }}>
                  &check; {photoSavedMsg}
                </div>
              )}
              <form onSubmit={handleUpdatePhoto} style={{ display: "flex", gap: "8px" }}>
                <input
                  type="text"
                  value={editPhotoUrl}
                  onChange={(e) => setEditPhotoUrl(e.target.value)}
                  placeholder="/avatar-amara.png or image URL"
                  style={{
                    flex: 1,
                    padding: "8px 12px",
                    borderRadius: "8px",
                    border: "1px solid #acc0c5",
                    fontSize: "12px",
                  }}
                />
                <button type="submit" className="button dark" style={{ minHeight: "36px", fontSize: "12px" }}>
                  Save Photo
                </button>
              </form>
            </div>

            {/* Change Training Center Flow */}
            <div style={{ marginTop: "16px", paddingTop: "14px", borderTop: "1px solid #cad6d4" }}>
              <button
                type="button"
                className="button outline"
                style={{ width: "100%", color: "#923232", borderColor: "#c29595" }}
                onClick={handleChangeTrainingCenter}
              >
                Change Training Center
              </button>
              <small style={{ display: "block", marginTop: "8px", fontSize: "11px", color: "#667d82", lineHeight: "1.4" }}>
                Preserves all earlier dated logbook entries and supervisor reviews as immutable authentic history, and reopens workplace discovery.
              </small>
            </div>
          </div>
        </div>
      )}

      {/* School Notices Modal / Drawer */}
      {noticesOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(18, 25, 23, 0.7)",
            zIndex: 60,
            display: "grid",
            placeItems: "center",
            padding: "16px",
          }}
        >
          <div
            style={{
              background: "#fffef2",
              width: "min(560px, 100%)",
              borderRadius: "20px",
              padding: "26px",
              maxHeight: "85vh",
              overflowY: "auto",
              boxShadow: "0 18px 45px rgba(0,0,0,0.3)",
              border: "1px solid #ccd8d5",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span className="eyebrow">SCHOOL NOTICES</span>
              <button
                onClick={() => setNoticesOpen(false)}
                style={{ background: "transparent", border: 0, fontSize: "22px", cursor: "pointer" }}
              >
                &times;
              </button>
            </div>
            <h2 style={{ margin: "8px 0 16px", fontSize: "22px" }}>Announcements ({schoolNotices.length})</h2>

            <div className="record-list">
              {schoolNotices.map((n) => (
                <article key={n.id} className="record" style={{ background: "#f2f7f5", padding: "14px", borderRadius: "12px" }}>
                  <div>
                    <strong>{n.title}</strong>
                    <p style={{ margin: "6px 0", color: "#364d53", fontSize: "13px", lineHeight: "1.5" }}>
                      {n.body}
                    </p>
                    <small style={{ color: "#256354" }}>
                      Sender: <strong>{profile.institutionName}</strong> &bull; {n.publishedAt.slice(0, 10)}
                    </small>
                  </div>
                </article>
              ))}
              {schoolNotices.length === 0 && <p className="hint">No school notices posted yet.</p>}
            </div>
          </div>
        </div>
      )}

      {/* Feedback Toast */}
      {noticeFeedback && (
        <div
          style={{
            maxWidth: "960px",
            width: "calc(100% - 32px)",
            margin: "12px auto 0",
            padding: "12px 18px",
            borderRadius: "10px",
            background: noticeFeedback.type === "error" ? "#fce8e8" : noticeFeedback.type === "success" ? "#e4f3eb" : "#e4f0f3",
            color: noticeFeedback.type === "error" ? "#7c1c1c" : noticeFeedback.type === "success" ? "#195637" : "#1e4d58",
            border: `1px solid ${noticeFeedback.type === "error" ? "#e2a9a9" : noticeFeedback.type === "success" ? "#a8d6be" : "#a8cbdb"}`,
            fontSize: "13px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span>{noticeFeedback.msg}</span>
          <button
            onClick={() => setNoticeFeedback(null)}
            style={{ background: "transparent", border: 0, fontSize: "18px", cursor: "pointer", color: "inherit" }}
          >
            &times;
          </button>
        </div>
      )}

      {/* MAIN VIEW CONTENT CONTAINER */}
      <main style={{ maxWidth: "1120px", width: "100%", margin: "0 auto", padding: "24px 20px" }}>
        {/* CAPSULE 1: DASHBOARD */}
        {activeCapsule === "dashboard" && (
          <div className="student-home">
            {/* Lead Status Card */}
            <section className="student-home-lead">
              <span className="eyebrow">SIWES INDUSTRIAL TRAINING</span>
              <h2>Welcome, {profile.name}</h2>
              <div className="student-home-status">
                <span className={`badge ${placement?.status === "active" ? "success" : "waiting"}`}>
                  {placement?.status === "active" ? "Active Training" : "Placement In Progress"}
                </span>
                <span>
                  {activeWorkplace ? `${activeWorkplace.name} (${activeBranch?.name ?? "Ikeja"})` : "Searching for Workplace"}
                </span>
              </div>
              <p style={{ marginTop: "12px", fontSize: "13px", color: "#3f565c" }}>
                Session: <strong>{profile.session}</strong> &bull; Department: <strong>{profile.department}</strong>
              </p>
            </section>

            {/* Progress Checklist */}
            <section className="student-home-progress">
              <span className="eyebrow">COMPLETION GATES</span>
              <h3>Required Milestones</h3>
              <ol>
                <li className={placement?.status === "active" ? "done" : "current"}>
                  <span>{placement?.status === "active" ? "✓" : "1"}</span>
                  <div>
                    Secure Verified Workplace Placement
                    <small style={{ display: "block", color: "#637a80" }}>
                      {placement?.status === "active" ? "Confirmed active at Lagoon Systems" : "Desired or pending"}
                    </small>
                  </div>
                </li>
                <li className={studentEntries.length >= 5 ? "done" : "current"}>
                  <span>{studentEntries.length >= 5 ? "✓" : "2"}</span>
                  <div>
                    Dated Daily Entries ({studentEntries.length} logged)
                    <small style={{ display: "block", color: "#637a80" }}>
                      Date-based claims &bull; NO arrival times &bull; Max {DAILY_ENTRY_MAX_CHARS} chars
                    </small>
                  </div>
                </li>
                <li className={evidenceList.length >= 1 ? "done" : "current"}>
                  <span>{evidenceList.length >= 1 ? "✓" : "3"}</span>
                  <div>
                    Photo Evidence per Worked Week ({evidenceList.length} photos)
                    <small style={{ display: "block", color: "#637a80" }}>
                      Duplicate photo prevention active
                    </small>
                  </div>
                </li>
                <li className={weeklySignOffs.length >= 1 ? "done" : "current"}>
                  <span>{weeklySignOffs.length >= 1 ? "✓" : "4"}</span>
                  <div>
                    Workplace Supervisor Reviews ({weeklySignOffs.length} signed weeks)
                    <small style={{ display: "block", color: "#637a80" }}>
                      Weekly remarks and explicit sign-offs
                    </small>
                  </div>
                </li>
              </ol>
            </section>

            {/* Recent Logbook Record Preview */}
            <section className="student-home-record">
              <span className="eyebrow">RECENT ENTRIES</span>
              <h3>Latest Logged Work</h3>
              {studentEntries.length > 0 ? (
                <div style={{ marginTop: "12px" }}>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: "#19373d" }}>
                    {studentEntries[0].date} &bull; v{studentEntries[0].version} ({studentEntries[0].status})
                  </div>
                  <p style={{ margin: "6px 0", fontSize: "13px", color: "#475d63", lineHeight: "1.5" }}>
                    {studentEntries[0].summary}
                  </p>
                  <div className="chips">
                    <span>{studentEntries[0].skills}</span>
                  </div>
                </div>
              ) : (
                <p className="hint">No daily entries logged yet.</p>
              )}
              <button
                type="button"
                className="button dark"
                style={{ marginTop: "16px" }}
                onClick={() => setActiveCapsule("logbook")}
              >
                Open Logbook &amp; Attendance
              </button>
            </section>

            {/* Institutional Review Evaluation Card */}
            <section className="student-home-record" style={{ background: "#f8fbf9", border: "1px solid #cfe0db" }}>
              <span className="eyebrow" style={{ color: "#215d4e" }}>ACADEMIC ASSESSMENT</span>
              <h3>University Institutional Review</h3>
              {studentReviews.length > 0 ? (
                <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginTop: "12px" }}>
                  {studentReviews.map((rev) => (
                    <div
                      key={rev.id}
                      style={{
                        background: "#fff",
                        border: "1px solid #d4e5de",
                        borderRadius: "12px",
                        padding: "14px",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <strong style={{ fontSize: "14px" }}>{rev.period}</strong>
                        <span className={`badge ${rev.decision === "approved" ? "success" : "alert"}`}>
                          {rev.decision.toUpperCase()}
                        </span>
                      </div>
                      <p style={{ margin: "6px 0", fontSize: "13px", color: "#364e54", fontStyle: "italic", lineHeight: "1.4" }}>
                        &ldquo;{rev.remarks}&rdquo;
                      </p>
                      <div style={{ fontSize: "11px", color: "#2d5e68" }}>
                        Reviewer: <strong>{rev.reviewerName}</strong> ({rev.reviewerEmail}) &bull; {rev.reviewedAt.slice(0, 10)}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="hint" style={{ marginTop: "8px" }}>
                  No institutional reviews recorded yet by university reviewers.
                </p>
              )}
            </section>

            {/* Quick Report & Presentation Banner */}
            <section className="student-home-report">
              <div>
                <span className="eyebrow">FINAL OUTPUT</span>
                <h2>Typed Logbook &amp; Report</h2>
                <p>
                  Generate the authentic {activeTemplate.branding.institutionName} Logbook Document and review your PowerPoint presentation slide preview.
                </p>
              </div>
              <button
                type="button"
                className="button dark"
                onClick={() => setActiveCapsule("reports")}
              >
                View Documents &amp; Presentation
              </button>
            </section>
          </div>
        )}

        {/* CAPSULE 2: FIND WORKPLACE / MY TRAINING CENTER */}
        {activeCapsule === "workplace" && (
          <div>
            <div className="page-title">
              <div className="page-heading">
                <span className="page-context">WORKPLACE MATCHING</span>
                <h1>{placement?.status === "active" ? "My Training Center" : "Find Workplace"}</h1>
                <p>
                  Discover verified small-business training centers with approved physical training sites.
                </p>
              </div>
            </div>

            {/* Current Placement Status Card */}
            {placement && (
              <section
                className="panel"
                style={{
                  background: placement.status === "active" ? "#e4f3ed" : "#e8eff1",
                  border: `1px solid ${placement.status === "active" ? "#a3d3bd" : "#b6c8cd"}`,
                  marginBottom: "28px",
                }}
              >
                <div className="panel-top">
                  <div>
                    <span className="eyebrow" style={{ color: placement.status === "active" ? "#195637" : "#244c57" }}>
                      CURRENT INTAKE STATUS: {placement.status.toUpperCase()}
                    </span>
                    <h2 style={{ margin: "6px 0", fontSize: "22px" }}>
                      {activeWorkplace?.name ?? "Placement Request Pending"}
                    </h2>
                  </div>
                  <span className={`badge ${placement.status === "active" ? "success" : "waiting"}`}>
                    {placement.status}
                  </span>
                </div>

                <div className="data-list" style={{ marginTop: "14px" }}>
                  <div>
                    <span>Approved Branch / Site</span>
                    <strong>{activeBranch?.name ?? "Ikeja Branch"}</strong>
                  </div>
                  <div>
                    <span>Training Period</span>
                    <strong>
                      {placement.desiredDates.start} to {placement.desiredDates.end}
                    </strong>
                  </div>
                  <div>
                    <span>Workplace Supervisor</span>
                    <strong>{activeAssignment ? activeAssignment.supervisorEmail : "Awaiting Employer Assignment"}</strong>
                  </div>
                </div>

                {/* If employer proposed changed terms */}
                {placement.status === "terms_proposed" && (
                  <div
                    style={{
                      background: "#fff",
                      border: "1px solid #d3bf78",
                      borderRadius: "12px",
                      padding: "16px",
                      marginTop: "16px",
                    }}
                  >
                    <strong>Employer Proposed Changed Terms:</strong>
                    <p style={{ margin: "6px 0", fontSize: "13px", color: "#61501b" }}>
                      The employer proposes revised dates: {placement.proposedDates?.start} to {placement.proposedDates?.end}.
                    </p>
                    <button type="button" className="button dark" onClick={handleAcceptTerms}>
                      Accept Proposed Terms
                    </button>
                  </div>
                )}
              </section>
            )}

            {/* Search and Discovery */}
            <section className="panel">
              <span className="eyebrow">VERIFIED TRAINING ESTABLISHMENTS</span>
              <h2>Available Training Centers</h2>

              {/* Filters */}
              <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", margin: "18px 0" }}>
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    background: "#f0f5f3",
                    padding: "8px 14px",
                    borderRadius: "10px",
                    border: "1px solid #bed2cb",
                    fontSize: "12px",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={courseFilterOnly}
                    onChange={(e) => setCourseFilterOnly(e.target.checked)}
                  />
                  <span>Relevant to My Course ({profile.department})</span>
                </label>

                <input
                  type="text"
                  placeholder="Search establishments by name or location..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{
                    flex: 1,
                    minWidth: "220px",
                    padding: "8px 14px",
                    borderRadius: "10px",
                    border: "1px solid #bed2cb",
                    fontSize: "13px",
                    background: "#fff",
                  }}
                />
              </div>

              {/* Workplace Grid */}
              <div className="workplace-grid" style={{ marginTop: "18px" }}>
                {filteredWorkplaces.map((biz) => {
                  const trainingBranches = biz.units.filter((u) => u.isTrainingSite);
                  const isCurrent = placement?.businessId === biz.id;

                  return (
                    <div key={biz.id} className="workplace-card" style={{ background: "#fff", border: "1px solid #bccdc9" }}>
                      <div className="workplace-head">
                        <div>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            <h3>{biz.name}</h3>
                            <span className="badge success" style={{ fontSize: "10px" }}>
                              Verified Site
                            </span>
                          </div>
                          <p>{trainingBranches[0]?.address ?? "Lagos, Nigeria"}</p>
                        </div>
                      </div>

                      <div className="chips">
                        <span>IT &amp; Systems</span>
                        <span>Capacity: {biz.capacityLimit ?? 5} slots</span>
                        <span style={{ background: "#e8eff1", color: "#285661" }}>
                          Separate Vacancy Indicator: Intake Open
                        </span>
                      </div>

                      <div style={{ fontSize: "12px", color: "#4f656b" }}>
                        Approved Branches: <strong>{trainingBranches.map((b) => b.name).join(", ")}</strong>
                      </div>

                      <div className="workplace-footer">
                        {isCurrent ? (
                          <span style={{ fontSize: "12px", color: "#195637", fontWeight: 800 }}>
                            &check; Active Training Center
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="button dark"
                            onClick={() => handleRequestPlacement(biz.id, trainingBranches[0]?.id ?? "branch-ikeja")}
                          >
                            Request Placement
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* CAPSULE 3: LOGBOOK & ATTENDANCE */}
        {activeCapsule === "logbook" && (
          <div>
            <div className="page-title">
              <div className="page-heading">
                <span className="page-context">DAILY WORK LOGBOOK</span>
                <h1>Logbook &amp; Attendance</h1>
                <p>
                  Record daily tasks, date-based attendance claims (NO arrival time, NO GPS), and upload weekly photo evidence.
                </p>
              </div>
            </div>

            <div className="dash-grid">
              {/* Daily Entry Form */}
              <section className="panel">
                <span className="eyebrow">
                  {editingEntryId ? "EDIT ENTRY (CREATES PROPOSED REVISION)" : "NEW DAILY ENTRY"}
                </span>
                <h2>{editingEntryId ? "Propose Entry Revision" : "Record Daily Training"}</h2>

                <form onSubmit={handleSubmitEntry} className="form-block">
                  <div className="entry-meta-fields">
                    <label>
                      Work Date:
                      <input
                        type="date"
                        value={entryDate}
                        onChange={(e) => setEntryDate(e.target.value)}
                        required
                      />
                    </label>

                    <div style={{ background: "#edf5f3", padding: "10px", borderRadius: "10px", fontSize: "11px" }}>
                      <strong>ATTENDANCE CLAIM:</strong>
                      <div style={{ color: "#24604e", marginTop: "2px" }}>
                        Date-based claim auto-generated. (NO GPS / arrival time required).
                      </div>
                    </div>
                  </div>

                  <label>
                    Daily Summary of Work Done ({summary.length} / {DAILY_ENTRY_MAX_CHARS} characters):
                    <textarea
                      rows={5}
                      maxLength={DAILY_ENTRY_MAX_CHARS}
                      placeholder="Describe practical engineering tasks performed today (e.g. Configured local Docker containers and verified database migration scripts for staging environment)..."
                      value={summary}
                      onChange={(e) => setSummary(e.target.value)}
                      required
                    />
                  </label>

                  <label>
                    Skills / Tools / Instruments Used (Optional):
                    <input
                      type="text"
                      placeholder="e.g. Docker, PostgreSQL, Linux, Git, Bash"
                      value={skills}
                      onChange={(e) => setSkills(e.target.value)}
                    />
                  </label>

                  {/* Photo Evidence Upload */}
                  <div style={{ width: "100%", borderTop: "1px solid #bcd1cc", paddingTop: "14px", marginTop: "6px" }}>
                    <span style={{ fontSize: "12px", fontWeight: 700, color: "#19363d" }}>
                      Weekly Work Photo Evidence:
                    </span>
                    <p style={{ margin: "4px 0 10px", fontSize: "11px", color: "#546a70" }}>
                      At least 1 photo per worked week required before completion. Duplicate photos used in different weeks will be rejected.
                    </p>
                    <label className="upload-control" style={{ cursor: "pointer" }}>
                      <span>Upload Genuine Work Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleUploadPhoto}
                      />
                    </label>
                  </div>

                  <div className="button-row" style={{ marginTop: "14px" }}>
                    <button type="submit" className="button dark">
                      {editingEntryId ? "Submit Proposed Revision" : "Submit Day Record"}
                    </button>
                    {editingEntryId && (
                      <button
                        type="button"
                        className="button outline"
                        onClick={() => {
                          setEditingEntryId(null);
                          setSummary("");
                          setSkills("");
                        }}
                      >
                        Cancel Edit
                      </button>
                    )}
                  </div>
                </form>
              </section>

              {/* Uploaded Photos & Recent Entries List */}
              <div className="stack">
                {/* Evidence Gallery */}
                <section className="panel">
                  <span className="eyebrow">WORK EVIDENCE</span>
                  <h2>Uploaded Photos ({evidenceList.length})</h2>
                  <div className="evidence-grid">
                    {evidenceList.map((img, idx) => (
                      <div key={idx} style={{ background: "#f8faf8", padding: "8px", borderRadius: "10px", border: "1px solid #c2d6d0" }}>
                        <img src={img.dataUrl} alt={img.name} />
                        <strong style={{ fontSize: "11px", overflowWrap: "anywhere" }}>{img.name}</strong>
                        <small style={{ color: "#556e74" }}>Date: {img.date}</small>
                      </div>
                    ))}
                    {evidenceList.length === 0 && <p className="hint">No photo evidence uploaded yet.</p>}
                  </div>
                </section>

                {/* Entries List */}
                <section className="panel">
                  <span className="eyebrow">LOGBOOK ENTRIES</span>
                  <h2>Daily Entries ({studentEntries.length})</h2>

                  <div className="record-list" style={{ marginTop: "14px" }}>
                    {studentEntries.map((e) => (
                      <div key={e.id} className="record" style={{ background: "#f8faf8", padding: "14px", borderRadius: "12px" }}>
                        <div>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <strong>{e.date}</strong>
                            <span className={`badge ${e.status === "approved" ? "success" : "waiting"}`}>
                              v{e.version} &bull; {e.status}
                            </span>
                          </div>
                          <p style={{ margin: "6px 0", fontSize: "13px", color: "#374d53", lineHeight: "1.5" }}>
                            {e.summary}
                          </p>
                          <small style={{ color: "#246050" }}>Tools: {e.skills || "General Practical Tasks"}</small>

                          {/* If revisions exist */}
                          {e.revisions && e.revisions.length > 0 && (
                            <div style={{ marginTop: "6px", fontSize: "11px", color: "#617b82" }}>
                              Revision history: {e.revisions.length} prior version(s) archived.
                            </div>
                          )}

                          {e.feedback && (
                            <div style={{ background: "#e8eff1", padding: "8px 12px", borderRadius: "8px", marginTop: "8px", fontSize: "11px", color: "#284b54" }}>
                              Supervisor Feedback: {e.feedback}
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          className="button outline"
                          style={{ minHeight: "32px", fontSize: "11px" }}
                          onClick={() => {
                            setEditingEntryId(e.id);
                            setEntryDate(e.date);
                            setSummary(e.summary);
                            setSkills(e.skills);
                          }}
                        >
                          Edit / Propose Revision
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </div>
          </div>
        )}

        {/* CAPSULE 4: REPORT & PRESENTATION */}
        {activeCapsule === "reports" && (
          <div>
            <div className="page-title">
              <div className="page-heading">
                <span className="page-context">REPORT &amp; PRESENTATION</span>
                <h1>Completion, Logbook &amp; Presentation</h1>
                <p>
                  Verify your completion criteria, preview the printable {activeTemplate.branding.shortName ?? activeTemplate.branding.institutionName} typed logbook, and prepare your presentation deck.
                </p>
              </div>
            </div>

            {/* Completion Gate Card */}
            <section
              className="panel"
              style={{
                background: completionStep === "complete" ? "#e4f3eb" : "#edf5f3",
                border: `1px solid ${completionStep === "complete" ? "#a8d6bf" : "#b6cfc8"}`,
                marginBottom: "28px",
              }}
            >
              <div className="panel-top">
                <div>
                  <span className="eyebrow" style={{ color: completionStep === "complete" ? "#1b5a37" : "#245849" }}>
                    COMPLETION VERIFICATION GATE
                  </span>
                  <h2 style={{ margin: "6px 0", fontSize: "22px" }}>
                    {completionStep === "complete" ? "Industrial Training Completed!" : "Complete Industrial Training"}
                  </h2>
                </div>
                <span className={`badge ${completionStep === "complete" ? "success" : "waiting"}`}>
                  {completionStep === "complete" ? "Completed" : "In Progress"}
                </span>
              </div>

              {completionStep !== "complete" && (
                <div>
                  <p style={{ fontSize: "13px", color: "#4f656b", margin: "8px 0 16px" }}>
                    Before marking your IT complete, the system verifies all completion checks:
                  </p>

                  <div className="data-list" style={{ marginBottom: "18px" }}>
                    <div>
                      <span>All Required Weeks Reviewed by Supervisor</span>
                      <strong style={{ color: completionChecks.hasReviewed ? "#24664a" : "#942424" }}>
                        {completionChecks.hasReviewed ? "✓ Verified" : "✗ Pending Supervisor Reviews"}
                      </strong>
                    </div>
                    <div>
                      <span>Work Photos (At least 1 per worked week)</span>
                      <strong style={{ color: completionChecks.hasEvidence ? "#24664a" : "#942424" }}>
                        {completionChecks.hasEvidence ? "✓ Verified" : "✗ Missing Photos"}
                      </strong>
                    </div>
                    <div>
                      <span>Attendance Recorded for Scheduled Days</span>
                      <strong style={{ color: completionChecks.hasAttendance ? "#24664a" : "#942424" }}>
                        {completionChecks.hasAttendance ? "✓ Verified" : "✗ Incomplete Claims"}
                      </strong>
                    </div>
                  </div>

                  {completionStep === "idle" && (
                    <button
                      type="button"
                      className="button dark"
                      disabled={!completionChecks.allPassed}
                      onClick={() => setCompletionStep("otp_prompt")}
                    >
                      I&apos;ve completed my IT
                    </button>
                  )}

                  {/* Second OTP Verification Code Modal / Box */}
                  {completionStep === "otp_prompt" && (
                    <div
                      style={{
                        background: "#fff",
                        border: "2px solid #366657",
                        borderRadius: "14px",
                        padding: "20px",
                        marginTop: "16px",
                      }}
                    >
                      <span className="eyebrow" style={{ color: "#246050" }}>SECOND FACTOR CONFIRMATION</span>
                      <h3 style={{ margin: "6px 0", fontSize: "17px" }}>Enter 6-Digit Completion Code</h3>
                      <p style={{ fontSize: "13px", color: "#475c61", margin: "4px 0 12px" }}>
                        A verification code was dispatched to your registered student mailbox (
                        <code>{studentEmail}</code>).
                      </p>

                      <div
                        style={{
                          background: "#e4f0ec",
                          padding: "10px",
                          borderRadius: "8px",
                          display: "inline-block",
                          marginBottom: "14px",
                          fontSize: "12px",
                        }}
                      >
                        Demo On-Screen OTP: <strong>{completionOtpSecret}</strong>
                      </div>

                      <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                        <input
                          type="text"
                          maxLength={6}
                          placeholder="829104"
                          value={enteredOtp}
                          onChange={(e) => setEnteredOtp(e.target.value)}
                          style={{
                            width: "160px",
                            padding: "10px 14px",
                            fontSize: "18px",
                            fontWeight: 800,
                            letterSpacing: "0.2em",
                            borderRadius: "8px",
                            border: "1px solid #9dc2b7",
                          }}
                        />
                        <button type="button" className="button dark" onClick={handleConfirmCompletion}>
                          Confirm Completion
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Institutional Reviews Summary */}
            <section className="panel" style={{ marginBottom: "28px" }}>
              <span className="eyebrow">ACADEMIC SUPERVISION</span>
              <h2>Institutional Reviews &amp; Assessment</h2>
              <p style={{ fontSize: "13px", color: "#4f656b" }}>
                Official evaluations submitted by your university SIWES supervisors and faculty reviewers.
              </p>

              <div className="record-list" style={{ marginTop: "16px" }}>
                {studentReviews.map((rev) => (
                  <div key={rev.id} className="record" style={{ background: "#f8fbf9", padding: "14px", borderRadius: "12px" }}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <strong>{rev.period}</strong>
                        <span className={`badge ${rev.decision === "approved" ? "success" : "alert"}`}>
                          {rev.decision.toUpperCase()}
                        </span>
                      </div>
                      <p style={{ margin: "6px 0", color: "#364e54", fontSize: "13px", fontStyle: "italic" }}>
                        &ldquo;{rev.remarks}&rdquo;
                      </p>
                      <small style={{ color: "#2d5e68" }}>
                        Evaluated by {rev.reviewerName} ({rev.reviewerEmail}) on {rev.reviewedAt.slice(0, 10)}
                      </small>
                    </div>
                  </div>
                ))}
                {studentReviews.length === 0 && (
                  <p className="hint">No institutional reviews recorded yet.</p>
                )}
              </div>
            </section>

            {/* Presentation Deck Preview Section */}
            <section className="panel" style={{ marginBottom: "28px" }}>
              <span className="eyebrow">DEFENCE &amp; PRESENTATION</span>
              <h2>PowerPoint (.pptx) Deck Outline</h2>
              <p style={{ fontSize: "13px", color: "#4f656b" }}>
                SIWIT compiles verified daily entries and technical milestones into a clean slide deck ready for university defense.
              </p>

              <div
                style={{
                  background: "#edf4f6",
                  border: "1px solid #b5cbd2",
                  borderRadius: "14px",
                  padding: "16px",
                  marginTop: "16px",
                }}
              >
                <div style={{ fontSize: "11px", fontWeight: 800, color: "#225460" }}>
                  SUPERVISOR CONSENT RULE:
                </div>
                <div style={{ fontSize: "12px", color: "#3d575e", marginTop: "4px", lineHeight: "1.5" }}>
                  In accordance with business intellectual property protections, workplace facility photos can only be exported into public presentation decks if the workplace supervisor has granted explicit photo consent in their portal.
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "14px", marginTop: "18px" }}>
                <div style={{ background: "#fff", padding: "14px", borderRadius: "12px", border: "1px solid #cad6d4" }}>
                  <div style={{ fontSize: "10px", color: "#667d82", fontWeight: 800 }}>SLIDE 1</div>
                  <strong style={{ fontSize: "14px" }}>Title &amp; Particulars</strong>
                  <p style={{ fontSize: "12px", color: "#546a70", margin: "4px 0 0" }}>
                    Student: {profile.name} &bull; {profile.matricNumber} &bull; {profile.institutionName}
                  </p>
                </div>

                <div style={{ background: "#fff", padding: "14px", borderRadius: "12px", border: "1px solid #cad6d4" }}>
                  <div style={{ fontSize: "10px", color: "#667d82", fontWeight: 800 }}>SLIDE 2</div>
                  <strong style={{ fontSize: "14px" }}>Training Establishment</strong>
                  <p style={{ fontSize: "12px", color: "#546a70", margin: "4px 0 0" }}>
                    {activeWorkplace?.name ?? "Lagoon Systems Lab"} &bull; Ikeja Branch, Lagos
                  </p>
                </div>

                <div style={{ background: "#fff", padding: "14px", borderRadius: "12px", border: "1px solid #cad6d4" }}>
                  <div style={{ fontSize: "10px", color: "#667d82", fontWeight: 800 }}>SLIDE 3</div>
                  <strong style={{ fontSize: "14px" }}>Weekly Accomplishments</strong>
                  <p style={{ fontSize: "12px", color: "#546a70", margin: "4px 0 0" }}>
                    Structured server cabling, Docker virtualization, network diagnostic tests.
                  </p>
                </div>

                <div style={{ background: "#fff", padding: "14px", borderRadius: "12px", border: "1px solid #cad6d4" }}>
                  <div style={{ fontSize: "10px", color: "#667d82", fontWeight: 800 }}>SLIDE 4</div>
                  <strong style={{ fontSize: "14px" }}>Tools &amp; Practical Competencies</strong>
                  <p style={{ fontSize: "12px", color: "#546a70", margin: "4px 0 0" }}>
                    Linux, Docker, PostgreSQL, Wireshark, Postman, Git.
                  </p>
                </div>
              </div>
            </section>

            {/* Typed Caritas Logbook Document Preview & Print */}
            <section className="panel" style={{ background: "#fff" }}>
              <div className="panel-top">
                <div>
                  <span className="eyebrow">OFFICIAL LOGBOOK</span>
                  <h2>Typed {activeTemplate.name} Preview</h2>
                  <p style={{ fontSize: "13px", color: "#4f656b" }}>
                    Follows the official {activeTemplate.branding.institutionName} format. Only recorded work weeks appear; missing assessments remain for authentic completion. Clean A4 print styling via browser print.
                  </p>
                </div>
                <button
                  type="button"
                  className="button dark"
                  onClick={() => window.print()}
                >
                  Print or Save as PDF
                </button>
              </div>

              <div style={{ marginTop: "24px", overflowX: "auto" }}>
                <LogbookDocument
                  state={demoStateAdapter}
                  workplace={workplaceAdapter}
                  evidence={evidenceList}
                  role="student"
                  pinnedTemplateId={rosterRecord?.pinnedTemplateId ?? placement?.pinnedTemplateId ?? studentOrg?.assignedTemplateId ?? activeTemplate.id}
                  pinnedTemplateVersion={rosterRecord?.pinnedTemplateVersion ?? placement?.pinnedTemplateVersion ?? activeTemplate.version}
                />
              </div>
            </section>
          </div>
        )}
      </main>

      {/* 4 FLOATING BOTTOM CAPSULE NAVIGATION ITEMS */}
      <nav
        className="mobile-bottom-nav"
        style={{
          position: "fixed",
          left: "16px",
          right: "16px",
          bottom: "16px",
          zIndex: 50,
          display: "flex",
          alignItems: "center",
          gap: "8px",
          maxWidth: "460px",
          marginInline: "auto",
          filter: "drop-shadow(0 6px 16px rgba(0,0,0,0.35))",
        }}
        aria-label="Student primary navigation"
      >
        <div
          className="mobile-nav-main"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(4, 1fr)",
            flex: 1,
            padding: "4px",
            background: "#191e1c",
            borderRadius: "999px",
            border: "1px solid #434e49",
          }}
        >
          {/* Capsule 1: Dashboard */}
          <button
            type="button"
            aria-current={activeCapsule === "dashboard" ? "page" : undefined}
            onClick={() => setActiveCapsule("dashboard")}
            style={{
              background: activeCapsule === "dashboard" ? "#343d39" : "transparent",
              color: "#fff",
              borderRadius: "999px",
              border: 0,
              minHeight: "56px",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: "3px",
              fontSize: "10px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            <Icon name="house" size={20} />
            <span>Dashboard</span>
          </button>

          {/* Capsule 2: Find Workplace / My Training Center (Contextual) */}
          <button
            type="button"
            aria-current={activeCapsule === "workplace" ? "page" : undefined}
            onClick={() => setActiveCapsule("workplace")}
            style={{
              background: activeCapsule === "workplace" ? "#343d39" : "transparent",
              color: "#fff",
              borderRadius: "999px",
              border: 0,
              minHeight: "56px",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: "3px",
              fontSize: "10px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            <Icon name="briefcase" size={20} />
            <span>{placement?.status === "active" ? "My Center" : "Workplace"}</span>
          </button>

          {/* Capsule 3: Logbook & Attendance */}
          <button
            type="button"
            aria-current={activeCapsule === "logbook" ? "page" : undefined}
            onClick={() => setActiveCapsule("logbook")}
            style={{
              background: activeCapsule === "logbook" ? "#343d39" : "transparent",
              color: "#fff",
              borderRadius: "999px",
              border: 0,
              minHeight: "56px",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: "3px",
              fontSize: "10px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            <Icon name="book-open" size={20} />
            <span>Logbook</span>
          </button>

          {/* Capsule 4: Report & Presentation */}
          <button
            type="button"
            aria-current={activeCapsule === "reports" ? "page" : undefined}
            onClick={() => setActiveCapsule("reports")}
            style={{
              background: activeCapsule === "reports" ? "#343d39" : "transparent",
              color: "#fff",
              borderRadius: "999px",
              border: 0,
              minHeight: "56px",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: "3px",
              fontSize: "10px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            <Icon name="document" size={20} />
            <span>Reports</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
