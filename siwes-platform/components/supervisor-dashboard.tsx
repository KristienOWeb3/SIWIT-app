"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  AccountContractState,
  SupervisorAssignment,
  DailyEntry,
  SignOff,
  AttendanceClaim,
  loadContractState,
  saveContractState,
  resetContractState,
  confirmSupervisorAssignment,
  submitDailyEntry,
  confirmAttendance,
  reviewDailyEntry,
  signWeeklyLogbook,
  computeContentHash,
} from "@/lib/account-contract";

type SupervisorTab = "queue" | "students" | "incidents" | "questions" | "profile";

interface SupervisorPersona {
  label: string;
  email: string;
  name: string;
  businessId: string;
  branchId: string;
  description: string;
}

const SUPERVISOR_PERSONAS: SupervisorPersona[] = [
  {
    label: "Ikeja Workplace Supervisor (Lagoon Systems)",
    email: "supervisor@example.test",
    name: "Ikeja Workplace Supervisor",
    businessId: "lagoon-systems",
    branchId: "branch-ikeja",
    description: "Assigned supervisor for Amara Okafor at Ikeja Branch",
  },
  {
    label: "Enugu Workplace Supervisor (Coal City)",
    email: "enugu-sup@example.test",
    name: "Enugu Supervisor",
    businessId: "coal-city",
    branchId: "branch-enugu",
    description: "Supervisor for Coal City Digital Studio (Enugu Office)",
  },
  {
    label: "Kristien Supervisor (Multi-Role)",
    email: "kristien@example.test",
    name: "Kristien Supervisor",
    businessId: "lagoon-systems",
    branchId: "branch-ikeja",
    description: "Multi-role supervisor at Lagoon Systems",
  },
];

interface IncidentItem {
  id: string;
  studentEmail: string;
  institution: string;
  date: string;
  description: string;
  status: "open" | "resolved";
}

const RATING_FIELDS = [
  { key: "attendance", label: "Attendance", max: 10 },
  { key: "punctuality", label: "Punctuality (human assessment)", max: 10 },
  { key: "output", label: "Work output", max: 10 },
  { key: "quality", label: "Quality of work (accuracy & neatness)", max: 10 },
  { key: "general", label: "Knowledge of job: general", max: 5 },
  { key: "technical", label: "Knowledge of job: technical", max: 5 },
  { key: "learning", label: "Willingness to learn", max: 10 },
  { key: "qualities", label: "Personal qualities & integrity", max: 5 },
  { key: "discipline", label: "Discipline", max: 5 },
  { key: "cooperation", label: "Co-operation with associates", max: 10 },
  { key: "dependability", label: "Dependability", max: 10 },
  { key: "initiative", label: "Initiative & problem solving", max: 10 },
];

export default function SupervisorDashboard() {
  const [state, setState] = useState<AccountContractState | null>(null);
  const [activeSupervisorEmail, setActiveSupervisorEmail] = useState<string>("supervisor@example.test");
  const [activeTab, setActiveTab] = useState<SupervisorTab>("queue");
  const [selectedStudentEmail, setSelectedStudentEmail] = useState<string>("amara@example.test");
  const [notice, setNotice] = useState<{ type: "success" | "error" | "info"; text: string } | null>(null);

  // Review & Signing state
  const [reviewFeedback, setReviewFeedback] = useState<Record<string, string>>({});
  const [weeklyRemark, setWeeklyRemark] = useState<string>(
    "Amara demonstrated outstanding technical diligence and strong grasp of network switching concepts."
  );
  const [selectedWeekStart, setSelectedWeekStart] = useState<string>("2026-09-07");

  // Attendance Notes
  const [attendanceNotes, setAttendanceNotes] = useState<Record<string, string>>({});

  // Incidents state
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [incidentDescription, setIncidentDescription] = useState<string>("");
  const [incidentDate, setIncidentDate] = useState<string>("2026-09-18");

  // Logbook Questions state (synced with typed logbook storage key: siwit-typed-logbook-v1)
  const [supervisorName, setSupervisorName] = useState<string>("Ikeja Workplace Supervisor");
  const [overallComment, setOverallComment] = useState<string>(
    "Student maintained consistent attendance and high technical enthusiasm throughout the placement."
  );
  const [scheduledDays, setScheduledDays] = useState<string>("5");
  const [ratings, setRatings] = useState<Record<string, string>>({
    attendance: "9.0",
    punctuality: "9.0",
    output: "8.5",
    quality: "8.5",
    general: "4.5",
    technical: "4.5",
    learning: "9.0",
    qualities: "4.5",
    discipline: "4.5",
    cooperation: "9.0",
    dependability: "9.0",
    initiative: "8.5",
  });

  // Profile & Presentation Consent
  const [supervisorPhoto, setSupervisorPhoto] = useState<string>("");
  const [presentationConsent, setPresentationConsent] = useState<boolean>(true);

  // Load state and stored preferences on mount
  useEffect(() => {
    const loaded = loadContractState();
    setState(loaded);

    if (typeof window !== "undefined") {
      try {
        const storedPhoto = localStorage.getItem("siwapp-supervisor-personal-photo-v1");
        if (storedPhoto) setSupervisorPhoto(storedPhoto);

        const storedConsent = localStorage.getItem("siwapp-supervisor-slide-consent-v1");
        if (storedConsent !== null) setPresentationConsent(storedConsent === "true");

        const storedIncidents = localStorage.getItem("siwit-supervisor-incidents-v1");
        if (storedIncidents) setIncidents(JSON.parse(storedIncidents));

        // Load logbook questions if saved previously
        const storedLogbook = localStorage.getItem("siwit-typed-logbook-v1");
        if (storedLogbook) {
          const parsed = JSON.parse(storedLogbook);
          if (parsed.supervisorName) setSupervisorName(parsed.supervisorName);
          if (parsed.overallComment) setOverallComment(parsed.overallComment);
          if (parsed.ratings) setRatings(parsed.ratings);
        }
      } catch {
        // Storage access fallback
      }
    }
  }, []);

  const saveAndSync = (newState: AccountContractState, message?: string) => {
    setState(newState);
    saveContractState(newState);
    if (message) {
      setNotice({ type: "success", text: message });
    }
  };

  // Find active supervisor persona details
  const activePersona = useMemo(() => {
    return (
      SUPERVISOR_PERSONAS.find((p) => p.email.toLowerCase() === activeSupervisorEmail.toLowerCase()) ??
      SUPERVISOR_PERSONAS[0]
    );
  }, [activeSupervisorEmail]);

  // Active assignments for this supervisor
  const assignments = useMemo(() => {
    if (!state) return [];
    return state.supervisorAssignments.filter(
      (a) => a.supervisorEmail.toLowerCase() === activeSupervisorEmail.toLowerCase()
    );
  }, [state, activeSupervisorEmail]);

  // Accepted assignments
  const acceptedAssignments = useMemo(() => {
    return assignments.filter((a) => a.status === "accepted");
  }, [assignments]);

  // Pending assignments needing supervisor acceptance
  const pendingAssignments = useMemo(() => {
    return assignments.filter((a) => a.status === "pending");
  }, [assignments]);

  // Multi-school grouping: Group assigned students by their institution
  const studentsByInstitution = useMemo(() => {
    if (!state) return {};
    const map: Record<
      string,
      {
        institutionName: string;
        students: {
          assignment: SupervisorAssignment;
          email: string;
          name: string;
          matricNumber: string;
          department: string;
          branchName: string;
        }[];
      }
    > = {};

    for (const a of assignments) {
      const studentEmail = a.studentEmail.toLowerCase();
      const roster = state.rosterRecords.find((r) => r.email.toLowerCase() === studentEmail);
      const studentMem = state.memberships.find(
        (m) => m.userEmail.toLowerCase() === studentEmail && m.roles.includes("student")
      );
      const instId = roster?.institutionId ?? studentMem?.organizationId ?? "caritas-uni";
      const instOrg = state.organizations.find((o) => o.id === instId);
      const instName = instOrg?.name ?? "Caritas University";

      const branch = state.businessUnits.find((u) => u.id === a.branchId);

      if (!map[instId]) {
        map[instId] = {
          institutionName: instName,
          students: [],
        };
      }

      map[instId].students.push({
        assignment: a,
        email: a.studentEmail,
        name: studentMem?.userName ?? roster?.email ?? a.studentEmail,
        matricNumber: roster?.matricNumber ?? "CARITAS/CE/2026/001",
        department: roster?.department ?? "Computer Engineering",
        branchName: branch?.name ?? a.branchId,
      });
    }

    return map;
  }, [state, assignments]);

  // Daily entries for the currently selected student
  const studentEntries = useMemo(() => {
    if (!state || !selectedStudentEmail) return [];
    return state.dailyEntries
      .filter((e) => e.studentEmail.toLowerCase() === selectedStudentEmail.toLowerCase())
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [state, selectedStudentEmail]);

  // Attendance claims for the currently selected student
  const studentClaims = useMemo(() => {
    if (!state || !selectedStudentEmail) return [];
    return state.attendanceClaims.filter((c) => c.studentEmail.toLowerCase() === selectedStudentEmail.toLowerCase());
  }, [state, selectedStudentEmail]);

  // SignOffs for this student
  const studentSignOffs = useMemo(() => {
    if (!state || !selectedStudentEmail) return [];
    return state.signOffs.filter((s) => s.studentEmail.toLowerCase() === selectedStudentEmail.toLowerCase());
  }, [state, selectedStudentEmail]);

  // Handler: Confirm / Accept Assignment
  const handleConfirmAssignment = (assignmentId: string) => {
    if (!state) return;
    const res = confirmSupervisorAssignment(activeSupervisorEmail, assignmentId, state);
    if (!res.ok) {
      setNotice({ type: "error", text: `Assignment Confirmation Failed: ${res.error}` });
    } else {
      saveAndSync(res.state, "Supervisor assignment confirmed! Student placement is now active for review and signing.");
    }
  };

  // Handler: Seed Sample Week 1 Daily Submissions for Student
  const handleSeedWeekEntries = () => {
    if (!state || !selectedStudentEmail) return;

    const sampleDays = [
      {
        date: "2026-09-07",
        summary:
          "Attended workplace safety briefing, IT orientation, and workstation configuration. Reviewed network topology diagrams and security protocols with senior systems engineer.",
        skills: "Safety Protocols, Network Topology, Security Guidelines",
      },
      {
        date: "2026-09-08",
        summary:
          "Configured Cisco Catalyst switches and configured VLAN tagging for Engineering and Admin subnets. Tested inter-VLAN routing across core layer switches.",
        skills: "Cisco Catalyst, VLAN Trunking 802.1Q, Subnetting",
      },
      {
        date: "2026-09-09",
        summary:
          "Assisted with structured cabling in server room rack B. Terminated Cat6A ethernet cables and verified signal attenuation with Fluke cable tester.",
        skills: "Structured Cabling, Cable Testing, Rack Patching",
      },
      {
        date: "2026-09-10",
        summary:
          "Configured DHCP scopes and DNS forward lookup zones on Windows Server 2022. Troubleshot IP conflict issue affecting two workstation nodes.",
        skills: "Windows Server 2022, DHCP Reservation, DNS Management",
      },
      {
        date: "2026-09-11",
        summary:
          "Conducted weekly backup verification and documented all port mapping changes in technical runbook. Prepared weekly summary for supervisor review.",
        skills: "System Backup Verification, Technical Documentation",
      },
    ];

    let currentState = state;
    for (const d of sampleDays) {
      const res = submitDailyEntry(selectedStudentEmail, d.date, d.summary, d.skills, currentState);
      if (res.ok) {
        currentState = res.state;
      }
    }

    saveAndSync(
      currentState,
      `Loaded 5 sample daily submissions for Week 1 (2026-09-07 to 2026-09-11) for ${selectedStudentEmail}.`
    );
  };

  // Handler: Confirm or Dispute Attendance for a Date
  const handleAttendance = (date: string, status: "confirmed" | "disputed") => {
    if (!state || !selectedStudentEmail) return;
    const note = attendanceNotes[date] || (status === "confirmed" ? "Present on site" : "Unexplained absence");

    const res = confirmAttendance(activeSupervisorEmail, selectedStudentEmail, date, status, note, state);
    if (!res.ok) {
      setNotice({ type: "error", text: `Attendance Update Failed: ${res.error}` });
    } else {
      saveAndSync(res.state, `Attendance for ${date} marked as ${status.toUpperCase()}. (Date-based confirmation)`);
    }
  };

  // Handler: Return Entry for Changes
  const handleReturnForChanges = (date: string) => {
    if (!state || !selectedStudentEmail) return;
    const fb = reviewFeedback[date] || "Please expand on specific tools and commands used.";

    const res = reviewDailyEntry(activeSupervisorEmail, selectedStudentEmail, date, "needs_changes", fb, state);
    if (!res.ok) {
      setNotice({ type: "error", text: `Review Failed: ${res.error}` });
    } else {
      saveAndSync(
        res.state,
        `Entry for ${date} returned to student with request for changes: "${fb}". Student can submit revision.`
      );
    }
  };

  // Handler: Approve Entry
  const handleApproveEntry = (date: string) => {
    if (!state || !selectedStudentEmail) return;
    const res = reviewDailyEntry(
      activeSupervisorEmail,
      selectedStudentEmail,
      date,
      "approved",
      "Work reviewed and approved.",
      state
    );
    if (!res.ok) {
      setNotice({ type: "error", text: `Approval Failed: ${res.error}` });
    } else {
      saveAndSync(res.state, `Daily entry for ${date} approved.`);
    }
  };

  // Handler: Explicit Sign-Off ("Review & Sign Week")
  const handleSignWeek = () => {
    if (!state || !selectedStudentEmail) return;
    if (!weeklyRemark.trim()) {
      setNotice({ type: "error", text: "Supervisor remark is required for weekly sign-off." });
      return;
    }

    const res = signWeeklyLogbook(
      activeSupervisorEmail,
      selectedStudentEmail,
      selectedWeekStart,
      weeklyRemark.trim(),
      state
    );

    if (!res.ok) {
      setNotice({ type: "error", text: `Signing Failed: ${res.error}` });
    } else {
      const latestSignOff = res.state.signOffs[0];
      saveAndSync(
        res.state,
        `Week ending signed successfully! Content hash: ${latestSignOff?.contentHash ?? "recorded"}, Signer: ${
          latestSignOff?.signerEmail
        }.`
      );
    }
  };

  // Handler: Submit Incident
  const handleSubmitIncident = (e: React.FormEvent) => {
    e.preventDefault();
    if (!incidentDescription.trim()) {
      setNotice({ type: "error", text: "Incident description is required." });
      return;
    }

    // Determine institution of student
    const roster = state?.rosterRecords.find((r) => r.email.toLowerCase() === selectedStudentEmail.toLowerCase());
    const instOrg = state?.organizations.find((o) => o.id === roster?.institutionId);
    const instName = instOrg?.name ?? "Caritas University";

    const newIncident: IncidentItem = {
      id: `inc-${Date.now()}`,
      studentEmail: selectedStudentEmail,
      institution: instName,
      date: incidentDate,
      description: incidentDescription.trim(),
      status: "open",
    };

    const updated = [newIncident, ...incidents];
    setIncidents(updated);
    if (typeof window !== "undefined") {
      localStorage.setItem("siwit-supervisor-incidents-v1", JSON.stringify(updated));
    }
    setNotice({
      type: "success",
      text: `Incident reported for ${selectedStudentEmail} (${instName}). Preserved with date ${incidentDate}.`,
    });
    setIncidentDescription("");
  };

  // Handler: Save Logbook Assessment Questions
  const handleSaveQuestions = (e: React.FormEvent) => {
    e.preventDefault();
    const dataToSave = {
      supervisorName: supervisorName.trim(),
      overallComment: overallComment.trim(),
      scheduledDays: { [selectedWeekStart]: scheduledDays },
      ratings,
    };

    if (typeof window !== "undefined") {
      try {
        const existing = JSON.parse(localStorage.getItem("siwit-typed-logbook-v1") ?? "{}");
        const merged = { ...existing, ...dataToSave };
        localStorage.setItem("siwit-typed-logbook-v1", JSON.stringify(merged));
        setNotice({
          type: "success",
          text: "Supervisor assessment answers saved! Answers directly populate the student's printable Caritas Logbook.",
        });
      } catch {
        setNotice({ type: "error", text: "Failed to persist to browser storage." });
      }
    }
  };

  // Handler: Photo Upload & Consent
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const url = event.target?.result as string;
        setSupervisorPhoto(url);
        if (typeof window !== "undefined") {
          localStorage.setItem("siwapp-supervisor-personal-photo-v1", url);
        }
        setNotice({ type: "success", text: "Supervisor profile photo uploaded and saved." });
      };
      reader.readAsDataURL(file);
    }
  };

  const handleToggleConsent = (val: boolean) => {
    setPresentationConsent(val);
    if (typeof window !== "undefined") {
      localStorage.setItem("siwapp-supervisor-slide-consent-v1", String(val));
    }
    setNotice({
      type: "info",
      text: val
        ? "Consent granted: Your photo and title may be included in student defense slides."
        : "Consent withdrawn: Photo will not be shared in student slides.",
    });
  };

  if (!state) {
    return <div className="loading"><p>Loading Workplace Supervisor Dashboard...</p></div>;
  }

  return (
    <div className="site-page" style={{ minHeight: "100vh", background: "#f5f6f2", paddingBottom: "80px" }}>
      {/* Top Demo Switcher Bar */}
      <div
        style={{
          background: "#1c2b2f",
          color: "#eff5f1",
          padding: "12px 24px",
          borderBottom: "1px solid #374a50",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <span style={{ fontSize: "11px", fontWeight: 800, letterSpacing: "0.14em", color: "#85c5d3" }}>
            NAMED SUPERVISOR SWITCHER:
          </span>
          <span style={{ fontSize: "12px", color: "#d2ded7" }}>
            Test supervisor assignments across branches and multiple institutions:
          </span>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
          {SUPERVISOR_PERSONAS.map((p) => {
            const isActive = activeSupervisorEmail.toLowerCase() === p.email.toLowerCase();
            return (
              <button
                key={p.label}
                onClick={() => {
                  setActiveSupervisorEmail(p.email);
                  setNotice({ type: "info", text: `Switched supervisor to ${p.name} (${p.email})` });
                }}
                style={{
                  background: isActive ? "#85c5d3" : "#2b3b40",
                  color: isActive ? "#0d1b1f" : "#eef4f0",
                  border: isActive ? "1px solid #85c5d3" : "1px solid #4a5c62",
                  borderRadius: "6px",
                  padding: "5px 11px",
                  fontSize: "11px",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {p.label} {isActive && "✓"}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Container */}
      <div style={{ maxWidth: "1600px", margin: "0 auto", padding: "28px 24px" }}>
        {/* Navigation Breadcrumb */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: "20px",
            flexWrap: "wrap",
            gap: "12px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <Link
              href="/business"
              style={{
                fontSize: "12px",
                fontWeight: 700,
                color: "#295b66",
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
              }}
            >
              ← Switch to Business Management Dashboard
            </Link>
            <span style={{ color: "#8ca19b" }}>|</span>
            <span style={{ fontSize: "12px", color: "#5d736b" }}>
              Workplace Supervisor: <strong>{activePersona.name}</strong> ({activeSupervisorEmail})
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <button
              onClick={() => {
                const initial = resetContractState();
                setState(initial);
                setNotice({ type: "info", text: "Reset contract state." });
              }}
              className="button outline"
              style={{ fontSize: "11px", padding: "6px 12px", minHeight: "32px" }}
            >
              Reset State
            </button>
          </div>
        </div>

        {/* Notice Alert */}
        {notice && (
          <div
            style={{
              padding: "14px 18px",
              borderRadius: "10px",
              marginBottom: "24px",
              background:
                notice.type === "success" ? "#d9f0e1" : notice.type === "error" ? "#fce3e3" : "#e0eef2",
              border: `1px solid ${
                notice.type === "success" ? "#a3d9b4" : notice.type === "error" ? "#f5b5b5" : "#b0d4de"
              }`,
              color: notice.type === "success" ? "#1e5e34" : notice.type === "error" ? "#8c2828" : "#214e59",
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

        {/* Pending Assignment Alert Banner */}
        {pendingAssignments.length > 0 && (
          <div
            style={{
              background: "#fff6e6",
              border: "1px solid #e8c078",
              borderRadius: "12px",
              padding: "18px 24px",
              marginBottom: "24px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "14px",
            }}
          >
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span className="badge waiting">Action Required</span>
                <strong style={{ fontSize: "15px", color: "#784b0f" }}>Pending Supervisor Assignment</strong>
              </div>
              <p style={{ margin: "6px 0 0", fontSize: "13px", color: "#66481c" }}>
                You have been appointed to supervise <strong>{pendingAssignments[0].studentEmail}</strong> at{" "}
                <strong>{pendingAssignments[0].branchId}</strong> for period {pendingAssignments[0].periodStart} to{" "}
                {pendingAssignments[0].periodEnd}.
              </p>
            </div>
            <button
              onClick={() => handleConfirmAssignment(pendingAssignments[0].id)}
              className="button dark"
              style={{ background: "#82500d", borderColor: "#82500d" }}
            >
              Confirm & Accept Assignment
            </button>
          </div>
        )}

        {/* Supervisor Identity Header */}
        <div
          style={{
            background: "#ffffff",
            border: "1px solid #ccd8d2",
            borderRadius: "16px",
            padding: "24px",
            marginBottom: "28px",
            boxShadow: "0 2px 8px rgba(0,0,0,0.04)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: "20px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
              <div
                style={{
                  width: "60px",
                  height: "60px",
                  borderRadius: "16px",
                  background: "#21464f",
                  color: "#ffffff",
                  display: "grid",
                  placeItems: "center",
                  fontSize: "22px",
                  fontWeight: 900,
                  overflow: "hidden",
                }}
              >
                {supervisorPhoto ? (
                  <img src={supervisorPhoto} alt="Supervisor avatar" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                ) : (
                  activeSupervisorEmail.slice(0, 2).toUpperCase()
                )}
              </div>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                  <h1 style={{ fontSize: "22px", margin: 0, fontWeight: 900, color: "#14252a" }}>
                    {activePersona.name}
                  </h1>
                  <span className="badge success">Named Workplace Supervisor</span>
                  <span className="badge neutral">
                    {acceptedAssignments.length} Active Assignment{acceptedAssignments.length !== 1 ? "s" : ""}
                  </span>
                </div>
                <div style={{ fontSize: "13px", color: "#546e65", marginTop: "6px" }}>
                  Email: <strong>{activeSupervisorEmail}</strong> | Primary Site:{" "}
                  <strong>{activePersona.branchId}</strong>
                </div>
              </div>
            </div>

            {/* Student Switcher Dropdown */}
            <div
              style={{
                background: "#f3f7f8",
                border: "1px solid #d4dfe2",
                borderRadius: "12px",
                padding: "12px 18px",
                minWidth: "280px",
              }}
            >
              <label
                style={{
                  fontSize: "11px",
                  fontWeight: 800,
                  letterSpacing: "0.1em",
                  color: "#284e57",
                  display: "block",
                  marginBottom: "4px",
                }}
              >
                ACTIVE SUPERVISED STUDENT:
              </label>
              <select
                value={selectedStudentEmail}
                onChange={(e) => setSelectedStudentEmail(e.target.value)}
                style={{
                  width: "100%",
                  padding: "8px 12px",
                  borderRadius: "8px",
                  border: "1px solid #a8c2b7",
                  fontSize: "13px",
                  fontWeight: 700,
                  color: "#182a23",
                  background: "#ffffff",
                }}
              >
                {Object.values(studentsByInstitution).flatMap((group) =>
                  group.students.map((s) => (
                    <option key={s.email} value={s.email}>
                      {s.name} ({s.matricNumber}) - {group.institutionName}
                    </option>
                  ))
                )}
                {Object.keys(studentsByInstitution).length === 0 && (
                  <option value={selectedStudentEmail}>{selectedStudentEmail} (Direct)</option>
                )}
              </select>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "8px",
            borderBottom: "2px solid #d4ded9",
            marginBottom: "24px",
            paddingBottom: "2px",
          }}
        >
          {[
            { id: "queue", label: "Weekly Review & Signing", count: studentEntries.length },
            { id: "students", label: "Assigned Students (Multi-School)" },
            { id: "incidents", label: "Incident Reporting", count: incidents.length },
            { id: "questions", label: "Logbook Assessment Questions" },
            { id: "profile", label: "Profile & Slide Consent" },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as SupervisorTab)}
                style={{
                  padding: "10px 18px",
                  borderRadius: "8px 8px 0 0",
                  border: "none",
                  background: isActive ? "#ffffff" : "transparent",
                  color: isActive ? "#182a23" : "#5d736b",
                  fontWeight: isActive ? 800 : 600,
                  fontSize: "13px",
                  borderBottom: isActive ? "3px solid #1f424b" : "3px solid transparent",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                {tab.label}
                {tab.count !== undefined && (
                  <span
                    style={{
                      background: isActive ? "#1f424b" : "#d8e4df",
                      color: isActive ? "#ffffff" : "#435952",
                      padding: "2px 6px",
                      borderRadius: "10px",
                      fontSize: "11px",
                      fontWeight: 700,
                    }}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* TAB 1: WEEKLY REVIEW & SIGNING QUEUE */}
        {activeTab === "queue" && (
          <div className="dash-grid">
            <div className="dash-left">
              <div className="panel" style={{ background: "#ffffff" }}>
                <div className="panel-top">
                  <div>
                    <span className="eyebrow">SUBMITTED WORK ENTRIES</span>
                    <h2>Daily Entries for Student: {selectedStudentEmail}</h2>
                  </div>
                  <div style={{ display: "flex", gap: "8px" }}>
                    <button
                      onClick={handleSeedWeekEntries}
                      className="button outline"
                      style={{ fontSize: "11px", minHeight: "32px", padding: "4px 10px" }}
                    >
                      + Seed Week 1 Submissions (5 Days)
                    </button>
                  </div>
                </div>

                <div
                  style={{
                    background: "#eaf3f5",
                    border: "1px solid #b7d6dd",
                    borderRadius: "10px",
                    padding: "12px 16px",
                    margin: "16px 0",
                    fontSize: "12px",
                    color: "#274a52",
                    lineHeight: 1.5,
                  }}
                >
                  <strong>SIWIT Attendance Standard: </strong>
                  Attendance confirmation is <strong>strictly date-based</strong> (Confirmed or Disputed). Exact arrival
                  times and GPS geofencing are permanently excluded from SIWIT logbooks. Punctuality is evaluated as a
                  human assessment under the logbook questions.
                </div>

                {studentEntries.length === 0 ? (
                  <div className="empty-state">
                    <strong>No daily entries submitted yet for this student.</strong>
                    <span>Click "+ Seed Week 1 Submissions (5 Days)" above to load authentic sample entries!</span>
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "16px", marginTop: "16px" }}>
                    {studentEntries.map((entry) => {
                      const claim = studentClaims.find((c) => c.date === entry.date);
                      const attendanceStatus = claim?.status ?? "pending";

                      return (
                        <div
                          key={entry.id}
                          style={{
                            border: "1px solid #ccdcd5",
                            borderRadius: "12px",
                            padding: "18px",
                            background: "#fbfdfc",
                          }}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                            <div>
                              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                                <strong style={{ fontSize: "15px", color: "#172d24" }}>{entry.date}</strong>
                                <span className={`badge ${entry.status === "approved" ? "success" : entry.status === "needs_changes" ? "alert" : "waiting"}`}>
                                  {entry.status.toUpperCase()}
                                </span>
                                <span style={{ fontSize: "11px", color: "#607a70" }}>Version: v{entry.version}</span>
                              </div>
                              <div style={{ fontSize: "11px", color: "#506f63", marginTop: "4px" }}>
                                Skills: <strong>{entry.skills}</strong>
                              </div>
                            </div>

                            {/* Attendance status badge */}
                            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                              <span style={{ fontSize: "11px", color: "#546e65" }}>Attendance:</span>
                              <span
                                className={`badge ${
                                  attendanceStatus === "confirmed"
                                    ? "success"
                                    : attendanceStatus === "disputed"
                                    ? "alert"
                                    : "waiting"
                                }`}
                              >
                                {attendanceStatus.toUpperCase()}
                              </span>
                            </div>
                          </div>

                          {/* Student Quotation */}
                          <blockquote
                            className="student-quote"
                            style={{
                              margin: "12px 0",
                              padding: "12px 16px",
                              background: "#f3f8f6",
                              borderLeft: "4px solid #33614e",
                              borderRadius: "0 8px 8px 0",
                              fontSize: "13px",
                              color: "#1c3328",
                            }}
                          >
                            "{entry.summary}"
                          </blockquote>

                          {/* Supervisor Feedback if changes were requested */}
                          {entry.feedback && (
                            <div
                              style={{
                                padding: "8px 12px",
                                background: "#fdf3e7",
                                border: "1px solid #ebd3b7",
                                borderRadius: "6px",
                                fontSize: "12px",
                                color: "#784b16",
                                margin: "10px 0",
                              }}
                            >
                              <strong>Supervisor Feedback:</strong> {entry.feedback}
                            </div>
                          )}

                          {/* Action Controls for this day */}
                          <div
                            style={{
                              marginTop: "14px",
                              paddingTop: "12px",
                              borderTop: "1px solid #e1ebe7",
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              flexWrap: "wrap",
                              gap: "10px",
                            }}
                          >
                            {/* Attendance buttons */}
                            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                              <button
                                onClick={() => handleAttendance(entry.date, "confirmed")}
                                className="button dark"
                                style={{ fontSize: "11px", minHeight: "30px", padding: "4px 8px" }}
                              >
                                Confirm Attendance
                              </button>
                              <button
                                onClick={() => handleAttendance(entry.date, "disputed")}
                                style={{
                                  background: "#fce9e9",
                                  border: "1px solid #d99696",
                                  color: "#8c2525",
                                  borderRadius: "6px",
                                  padding: "4px 8px",
                                  fontSize: "11px",
                                  fontWeight: 700,
                                  cursor: "pointer",
                                }}
                              >
                                Dispute Attendance
                              </button>
                            </div>

                            {/* Entry review buttons */}
                            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                              <button
                                onClick={() => handleApproveEntry(entry.date)}
                                className="button outline"
                                style={{ fontSize: "11px", minHeight: "30px", padding: "4px 8px" }}
                              >
                                Approve Entry
                              </button>
                              <button
                                onClick={() => handleReturnForChanges(entry.date)}
                                style={{
                                  background: "#fff6eb",
                                  border: "1px solid #e0ba89",
                                  color: "#804c13",
                                  borderRadius: "6px",
                                  padding: "4px 8px",
                                  fontSize: "11px",
                                  fontWeight: 700,
                                  cursor: "pointer",
                                }}
                              >
                                Return for Changes
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Right: Explicit Sign-Off & Attestation */}
            <div className="stack">
              <div
                className="panel"
                style={{
                  background: "#ffffff",
                  border: "2px solid #2d5a63",
                  boxShadow: "0 4px 14px rgba(35, 77, 87, 0.08)",
                }}
              >
                <span className="eyebrow" style={{ color: "#2d5a63" }}>
                  LEGAL & ACADEMIC CERTIFICATION
                </span>
                <h2>Review & Sign Week</h2>
                <p style={{ fontSize: "12px", color: "#546e65", marginTop: "4px" }}>
                  Commits an authoritative cryptographic sign-off for the designated week. Requires active assignment
                  and signing grant at commit.
                </p>

                {/* Explicit Attestation Text */}
                <div
                  style={{
                    background: "#f1f8f9",
                    border: "1px solid #b2d5dc",
                    borderRadius: "10px",
                    padding: "16px",
                    margin: "16px 0",
                    fontSize: "12px",
                    color: "#1c3c43",
                    lineHeight: 1.6,
                  }}
                >
                  <strong style={{ display: "block", marginBottom: "6px" }}>Supervisor Attestation Declaration:</strong>
                  <em>
                    "I, the authenticated workplace supervisor (<code>{activeSupervisorEmail}</code>), hereby attest
                    and certify that the student (<strong>{selectedStudentEmail}</strong>) has performed the technical work
                    and maintained the confirmed attendance recorded for the designated week under my direct workplace
                    supervision at Ikeja Branch."
                  </em>
                </div>

                <div className="form-block">
                  <label>
                    Week Start Date (Monday):
                    <input
                      type="date"
                      value={selectedWeekStart}
                      onChange={(e) => setSelectedWeekStart(e.target.value)}
                    />
                  </label>

                  <label>
                    Supervisor Remark for Logbook:
                    <textarea
                      value={weeklyRemark}
                      onChange={(e) => setWeeklyRemark(e.target.value)}
                      rows={3}
                      placeholder="Add supervisor remark on technical competence and progress..."
                    />
                  </label>

                  <button
                    onClick={handleSignWeek}
                    style={{
                      background: "#1f444d",
                      color: "#ffffff",
                      border: "none",
                      borderRadius: "8px",
                      padding: "12px 18px",
                      fontWeight: 800,
                      fontSize: "13px",
                      cursor: "pointer",
                      width: "100%",
                      marginTop: "10px",
                    }}
                  >
                    ✍️ Review & Sign Week
                  </button>
                </div>

                {/* Previously Signed Records */}
                <div style={{ marginTop: "24px", borderTop: "1px solid #dde7e5", paddingTop: "16px" }}>
                  <h4 style={{ margin: "0 0 10px", fontSize: "13px" }}>Signed Logbook Weeks ({studentSignOffs.length}):</h4>
                  {studentSignOffs.length === 0 ? (
                    <span style={{ fontSize: "11px", color: "#778f86" }}>No signed weeks yet.</span>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                      {studentSignOffs.map((s) => (
                        <div
                          key={s.id}
                          style={{
                            background: "#f4f8f6",
                            border: "1px solid #c8ddd4",
                            borderRadius: "8px",
                            padding: "10px 12px",
                            fontSize: "11px",
                          }}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between" }}>
                            <strong>Week of {s.weekStart ?? "N/A"}</strong>
                            <span className="badge success">Signed ✓</span>
                          </div>
                          <div style={{ color: "#546e65", marginTop: "4px" }}>
                            Content Hash: <code>{s.contentHash}</code> | Signer: {s.signerEmail}
                          </div>
                          <div style={{ color: "#2d4d41", marginTop: "3px" }}>
                            <em>"{s.remark}"</em>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: MULTI-SCHOOL ASSIGNED STUDENTS */}
        {activeTab === "students" && (
          <div className="panel" style={{ background: "#ffffff" }}>
            <div className="panel-top">
              <div>
                <span className="eyebrow">MULTI-INSTITUTION SUPERVISION</span>
                <h2>Assigned Students Grouped by Institution</h2>
              </div>
              <span className="badge neutral">
                {Object.keys(studentsByInstitution).length} Participating Institution{Object.keys(studentsByInstitution).length !== 1 ? "s" : ""}
              </span>
            </div>
            <p className="lead" style={{ marginTop: "6px" }}>
              A single industry supervisor can supervise students from multiple universities concurrently. Each student
              belongs to their school's roster while training under your verified physical branch.
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: "20px", marginTop: "18px" }}>
              {Object.entries(studentsByInstitution).map(([instId, group]) => (
                <div
                  key={instId}
                  style={{
                    border: "1px solid #bad2c9",
                    borderRadius: "14px",
                    overflow: "hidden",
                    background: "#fbfdfc",
                  }}
                >
                  <div
                    style={{
                      background: "#e4efe9",
                      padding: "12px 18px",
                      borderBottom: "1px solid #bad2c9",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <div>
                      <strong style={{ fontSize: "16px", color: "#143325" }}>{group.institutionName}</strong>
                      <span style={{ fontSize: "11px", color: "#527566", marginLeft: "10px" }}>ID: {instId}</span>
                    </div>
                    <span className="badge neutral">{group.students.length} Student{group.students.length !== 1 ? "s" : ""}</span>
                  </div>

                  <div style={{ padding: "16px", display: "grid", gap: "12px" }}>
                    {group.students.map((s) => (
                      <div
                        key={s.email}
                        style={{
                          border: "1px solid #d4e2dc",
                          borderRadius: "10px",
                          padding: "14px",
                          background: "#ffffff",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          flexWrap: "wrap",
                          gap: "10px",
                        }}
                      >
                        <div>
                          <strong style={{ fontSize: "14px", color: "#162e23" }}>{s.name}</strong>
                          <div style={{ fontSize: "12px", color: "#546e65", marginTop: "3px" }}>
                            Email: {s.email} | Matric: <code>{s.matricNumber}</code> | Dept: {s.department}
                          </div>
                          <div style={{ fontSize: "11px", color: "#6d857d", marginTop: "3px" }}>
                            Placement Branch: <strong>{s.branchName}</strong> | Period: {s.assignment.periodStart} to{" "}
                            {s.assignment.periodEnd}
                          </div>
                        </div>

                        <div style={{ display: "flex", gap: "8px" }}>
                          <button
                            onClick={() => {
                              setSelectedStudentEmail(s.email);
                              setActiveTab("queue");
                            }}
                            className="button dark"
                            style={{ fontSize: "11px", minHeight: "32px", padding: "4px 12px" }}
                          >
                            Open Review Queue →
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: INCIDENT REPORTING */}
        {activeTab === "incidents" && (
          <div className="dash-grid">
            <div className="dash-left">
              <div className="panel" style={{ background: "#ffffff" }}>
                <span className="eyebrow">WORKPLACE SAFETY & CONDUCT</span>
                <h2>Report Student Incident</h2>
                <p style={{ fontSize: "12px", color: "#546e65", marginTop: "4px" }}>
                  Record workplace incidents, equipment damages, unauthorized absences, or safety protocol breaches.
                  Incidents are permanently attributed to the student and their institution.
                </p>

                <form onSubmit={handleSubmitIncident} className="form-block" style={{ marginTop: "14px" }}>
                  <label>
                    Target Student:
                    <select
                      value={selectedStudentEmail}
                      onChange={(e) => setSelectedStudentEmail(e.target.value)}
                      style={{ padding: "10px", borderRadius: "8px", border: "1px solid #aec5cb", background: "#fff" }}
                    >
                      {Object.values(studentsByInstitution).flatMap((group) =>
                        group.students.map((s) => (
                          <option key={s.email} value={s.email}>
                            {s.name} ({s.email}) - {group.institutionName}
                          </option>
                        ))
                      )}
                    </select>
                  </label>

                  <label>
                    Incident Date:
                    <input type="date" value={incidentDate} onChange={(e) => setIncidentDate(e.target.value)} required />
                  </label>

                  <label>
                    Incident Description & Observations:
                    <textarea
                      value={incidentDescription}
                      onChange={(e) => setIncidentDescription(e.target.value)}
                      rows={4}
                      placeholder="Describe the nature of the workplace incident, safety implications, and corrective actions taken..."
                      required
                    />
                  </label>

                  <button type="submit" className="button dark" style={{ marginTop: "10px" }}>
                    Submit Incident Report
                  </button>
                </form>
              </div>
            </div>

            {/* Incident Records */}
            <div className="stack">
              <div className="panel" style={{ background: "#ffffff" }}>
                <span className="eyebrow">LOGGED INCIDENTS</span>
                <h3>Reported Records ({incidents.length})</h3>

                {incidents.length === 0 ? (
                  <div className="empty-state">No incidents reported on record.</div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "12px" }}>
                    {incidents.map((inc) => (
                      <div
                        key={inc.id}
                        style={{
                          border: "1px solid #d4dfda",
                          borderRadius: "8px",
                          padding: "12px",
                          background: "#fafcfb",
                          fontSize: "12px",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between" }}>
                          <strong>{inc.studentEmail}</strong>
                          <span className={`badge ${inc.status === "open" ? "alert" : "success"}`}>
                            {inc.status.toUpperCase()}
                          </span>
                        </div>
                        <div style={{ fontSize: "11px", color: "#617d72", marginTop: "3px" }}>
                          Institution: {inc.institution} | Date: {inc.date}
                        </div>
                        <p style={{ margin: "6px 0", color: "#223b30" }}>{inc.description}</p>
                        {inc.status === "open" && (
                          <button
                            onClick={() => {
                              const updated = incidents.map((i) =>
                                i.id === inc.id ? { ...i, status: "resolved" as const } : i
                              );
                              setIncidents(updated);
                              if (typeof window !== "undefined") {
                                localStorage.setItem("siwit-supervisor-incidents-v1", JSON.stringify(updated));
                              }
                            }}
                            className="button outline"
                            style={{ fontSize: "10px", minHeight: "26px", padding: "2px 8px", marginTop: "6px" }}
                          >
                            Mark as Resolved
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: LOGBOOK ASSESSMENT QUESTIONS */}
        {activeTab === "questions" && (
          <div className="panel" style={{ background: "#ffffff" }}>
            <div className="panel-top">
              <div>
                <span className="eyebrow">PRINTABLE LOGBOOK POPULATION</span>
                <h2>School Assessment Questions (Caritas University Template)</h2>
              </div>
              <span className="badge success">Syncs to Student Print Sheet ✓</span>
            </div>
            <p className="lead" style={{ marginTop: "6px" }}>
              Answers completed here directly populate the final printable Caritas University SIWES Logbook evaluation
              sheet and attendance register when the student prepares their official hard copy.
            </p>

            <form onSubmit={handleSaveQuestions} style={{ marginTop: "18px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "6px", fontSize: "12px", fontWeight: 700 }}>
                  Supervisor Full Name:
                  <input
                    type="text"
                    value={supervisorName}
                    onChange={(e) => setSupervisorName(e.target.value)}
                    style={{ padding: "10px", borderRadius: "8px", border: "1px solid #aec5cb" }}
                    required
                  />
                </label>

                <label style={{ display: "flex", flexDirection: "column", gap: "6px", fontSize: "12px", fontWeight: 700 }}>
                  Scheduled Work Days in Week (Denominator):
                  <input
                    type="number"
                    min="1"
                    max="7"
                    value={scheduledDays}
                    onChange={(e) => setScheduledDays(e.target.value)}
                    style={{ padding: "10px", borderRadius: "8px", border: "1px solid #aec5cb" }}
                    required
                  />
                </label>
              </div>

              <label style={{ display: "flex", flexDirection: "column", gap: "6px", fontSize: "12px", fontWeight: 700, marginTop: "14px" }}>
                Overall Comment on Student's Attendance & Conduct:
                <textarea
                  value={overallComment}
                  onChange={(e) => setOverallComment(e.target.value)}
                  rows={3}
                  style={{ padding: "10px", borderRadius: "8px", border: "1px solid #aec5cb" }}
                  required
                />
              </label>

              {/* Assessment Ratings Grid */}
              <div style={{ marginTop: "24px" }}>
                <h3 style={{ fontSize: "16px", marginBottom: "8px" }}>End-of-Programme Evaluation Criteria</h3>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "12px" }}>
                  {RATING_FIELDS.map((field) => (
                    <div
                      key={field.key}
                      style={{
                        padding: "12px",
                        border: "1px solid #d4dfda",
                        borderRadius: "8px",
                        background: "#fbfdfc",
                      }}
                    >
                      <label style={{ fontSize: "11px", fontWeight: 700, display: "block", marginBottom: "4px" }}>
                        {field.label} (Max: {field.max}):
                      </label>
                      <input
                        type="number"
                        min="0"
                        max={field.max}
                        step="0.5"
                        value={ratings[field.key] ?? ""}
                        onChange={(e) => setRatings({ ...ratings, [field.key]: e.target.value })}
                        style={{
                          width: "100%",
                          padding: "6px 10px",
                          borderRadius: "6px",
                          border: "1px solid #aec5cb",
                          fontSize: "13px",
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>

              <button type="submit" className="button dark" style={{ marginTop: "20px" }}>
                Save Assessment Answers to Logbook
              </button>
            </form>
          </div>
        )}

        {/* TAB 5: PROFILE & PRESENTATION CONSENT */}
        {activeTab === "profile" && (
          <div className="dash-grid">
            <div className="dash-left">
              <div className="panel" style={{ background: "#ffffff" }}>
                <span className="eyebrow">SUPERVISOR PROFILE</span>
                <h2>Industry Mentor Presentation Consent</h2>
                <p style={{ fontSize: "12px", color: "#546e65", marginTop: "4px" }}>
                  Students prepare a final SIWES defense presentation deck for their academic department. You can provide
                  your mentor photograph and stored consent to appear in their presentation.
                </p>

                {/* Stored Consent Checkbox */}
                <div
                  style={{
                    background: "#f3f8f6",
                    border: "1px solid #b5d6c8",
                    borderRadius: "12px",
                    padding: "18px",
                    margin: "18px 0",
                  }}
                >
                  <div className="consent-row">
                    <input
                      type="checkbox"
                      id="slideConsent"
                      checked={presentationConsent}
                      onChange={(e) => handleToggleConsent(e.target.checked)}
                      style={{ width: "20px", height: "20px" }}
                    />
                    <label htmlFor="slideConsent" style={{ fontSize: "13px", fontWeight: 700, color: "#193d2c", cursor: "pointer" }}>
                      Allow my photo in the student's future presentation deck
                    </label>
                  </div>
                  <div style={{ fontSize: "11px", color: "#527566", marginTop: "6px", paddingLeft: "29px" }}>
                    Stored consent status: <strong>{presentationConsent ? "GRANTED ✓" : "WITHHELD"}</strong>. When
                    granted, the student's slide generator includes your name and verified photo as their workplace
                    mentor.
                  </div>
                </div>

                {/* Photo Upload */}
                <div>
                  <h4 style={{ margin: "0 0 10px", fontSize: "13px" }}>Supervisor Profile Photo</h4>
                  <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
                    <div
                      style={{
                        width: "80px",
                        height: "80px",
                        borderRadius: "16px",
                        background: "#21464f",
                        color: "#fff",
                        display: "grid",
                        placeItems: "center",
                        fontSize: "26px",
                        fontWeight: 900,
                        overflow: "hidden",
                      }}
                    >
                      {supervisorPhoto ? (
                        <img src={supervisorPhoto} alt="Supervisor" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                      ) : (
                        activeSupervisorEmail.slice(0, 2).toUpperCase()
                      )}
                    </div>
                    <div>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoUpload}
                        style={{ fontSize: "12px" }}
                      />
                      <div style={{ fontSize: "11px", color: "#617d73", marginTop: "6px" }}>
                        PNG or JPG photograph. Stored in local browser presentation cache.
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="stack">
              <div className="panel" style={{ background: "#ffffff" }}>
                <span className="eyebrow">SIGNING & CREDENTIALS</span>
                <h3>Supervisor Assignment Details</h3>
                <div style={{ display: "grid", gap: "8px", marginTop: "12px", fontSize: "12px" }}>
                  <div>
                    Branch: <strong>{activePersona.branchId}</strong>
                  </div>
                  <div>
                    Organization: <strong>{activePersona.businessId}</strong>
                  </div>
                  <div>
                    Assigned Student: <strong>{selectedStudentEmail}</strong>
                  </div>
                  <div>
                    Active Signing Grant: <span className="badge success">sign_logbook ✓</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
