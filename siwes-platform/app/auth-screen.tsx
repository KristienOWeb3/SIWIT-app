"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  type AccountContractState,
  type EntityType,
  type Invitation,
  type Organization,
  type StudentRosterRecord,
  ROLE_LABELS,
  claimInstitutionOwner,
  claimInstitutionStaffInvitation,
  claimInvitation,
  claimRosterRecord,
  loadContractState,
  saveContractState,
  signUpAccount as contractSignUpAccount,
} from "@/lib/account-contract";
import {
  type DemoSession,
  type ResolvedMembership,
  DEMO_HELPER_USERS,
  createSessionFromMembership,
  emailOf,
  getUserMemberships,
  routeFor,
  saveSession,
} from "@/lib/demo-auth";

type Mode = "sign-in" | "sign-up";
type SignInStep = "email" | "otp" | "chooser" | "unknown" | "activation_invite" | "activation_roster" | "activation_owner";
type SignUpStep = "form" | "otp" | "success";

const validEmail = /^\S+@\S+\.\S+$/;

export default function AuthScreen({ mode: initialMode }: { mode: Mode }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(initialMode);

  // Sign-in states
  const [signInStep, setSignInStep] = useState<SignInStep>("email");
  const [email, setEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [enteredOtp, setEnteredOtp] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [resolvedMemberships, setResolvedMemberships] = useState<ResolvedMembership[]>([]);

  // First access / activation states
  const [pendingOwnerOrg, setPendingOwnerOrg] = useState<Organization | null>(null);
  const [pendingInvitation, setPendingInvitation] = useState<Invitation | null>(null);
  const [invitationOrg, setInvitationOrg] = useState<Organization | null>(null);
  const [inviteeName, setInviteeName] = useState("");

  const [pendingRosterRecord, setPendingRosterRecord] = useState<StudentRosterRecord | null>(null);
  const [rosterOrg, setRosterOrg] = useState<Organization | null>(null);
  const [rosterMatric, setRosterMatric] = useState("");

  // Sign-up states
  const [signUpEntityType, setSignUpEntityType] = useState<EntityType>("institution");
  const [signUpStep, setSignUpStep] = useState<SignUpStep>("form");
  const [signUpOtp, setSignUpOtp] = useState("");
  const [enteredSignUpOtp, setEnteredSignUpOtp] = useState("");
  const [createdOrg, setCreatedOrg] = useState<Organization | null>(null);

  // Institution Sign-up fields
  const [instName, setInstName] = useState("");
  const [instDomain, setInstDomain] = useState("");
  const [instContactEmail, setInstContactEmail] = useState("");
  const [instApplicantName, setInstApplicantName] = useState("");

  // Business Sign-up fields
  const [bizName, setBizName] = useState("");
  const [bizWebsite, setBizWebsite] = useState("");
  const [bizContactEmail, setBizContactEmail] = useState("");
  const [bizPhysicalAddress, setBizPhysicalAddress] = useState("");
  const [bizApplicantName, setBizApplicantName] = useState("");
  const [bizPersonalEmail, setBizPersonalEmail] = useState("");
  const [bizSize, setBizSize] = useState<"Small" | "Medium" | "Large">("Small");
  const [bizTrainingModel, setBizTrainingModel] = useState<"internship" | "learning_centre" | "both">("internship");
  const [bizPersonallySupervises, setBizPersonallySupervises] = useState(true);
  const [registrationEmailStage, setRegistrationEmailStage] = useState<"business" | "personal">("business");

  useEffect(() => {
    setMode(initialMode);
    setSignInStep("email");
    setSignUpStep("form");
    setErrorMessage("");
    setStatusMessage("");
  }, [initialMode]);

  // Read prefilled email if passed via session/query
  useEffect(() => {
    try {
      const pending = sessionStorage.getItem("siwit-pending-email");
      if (pending) {
        setEmail(pending);
        sessionStorage.removeItem("siwit-pending-email");
      }
    } catch {
      /* ignore */
    }
  }, []);

  function generateDemoOtp(): string {
    return String(Math.floor(100000 + Math.random() * 900000));
  }

  // Quick Demo Account click handler
  function selectDemoAccount(demoEmail: string) {
    setEmail(demoEmail);
    setErrorMessage("");
    const code = generateDemoOtp();
    setOtpCode(code);
    setEnteredOtp(code); // Pre-filled for demo convenience
    setSignInStep("otp");
    setStatusMessage(`Demo verification code: ${code}. In production, this code is emailed to ${demoEmail}.`);
  }

  // Sign-In Step 1: Request OTP
  function handleRequestSignInOtp() {
    const address = emailOf(email);
    if (!validEmail.test(address)) {
      setErrorMessage("Enter a valid email address.");
      return;
    }
    setErrorMessage("");
    const code = generateDemoOtp();
    setOtpCode(code);
    setEnteredOtp("");
    setSignInStep("otp");
    setStatusMessage(`Demo verification code: ${code}. In production, this code is emailed to ${address}.`);
  }

  // Sign-In Step 2: Verify OTP and resolve memberships / activations
  function handleVerifySignInOtp() {
    if (enteredOtp.trim() !== otpCode) {
      setErrorMessage("Verification code does not match. Use the 6-digit demo code displayed above.");
      return;
    }

    setErrorMessage("");
    const normEmail = emailOf(email);
    const contractState = loadContractState();
    const memberships = getUserMemberships(normEmail, contractState);

    // 0. Check for unclaimed institution ownership
    const pendingOwner = contractState.organizations.find(
      (o) =>
        o.type === "institution" &&
        emailOf(o.intendedOwnerEmail || o.ownerEmail) === normEmail &&
        !o.ownerClaimed
    );
    if (pendingOwner) {
      setPendingOwnerOrg(pendingOwner);
      setSignInStep("activation_owner");
      return;
    }

    // 1. Check for pending or expired/revoked invitations
    const emailInvitations = contractState.invitations.filter((invitation) => emailOf(invitation.recipientEmail) === normEmail && invitation.status !== "accepted");
    const invitation = emailInvitations.find((item) => item.status === "pending" && Date.parse(item.expiresAt) > Date.now())
      ?? (memberships.length === 0 ? emailInvitations[0] : undefined);
    if (invitation) {
      const org = contractState.organizations.find((o) => o.id === invitation.organizationId) ?? null;
      setPendingInvitation(invitation);
      setInvitationOrg(org);
      setInviteeName(invitation.recipientName ?? "");
      setSignInStep("activation_invite");
      return;
    }

    // 2. Check for unclaimed student roster record
    const rosterRecord = contractState.rosterRecords.find(
      (r) => emailOf(r.email) === normEmail && r.status === "eligible"
    );
    if (rosterRecord) {
      const org = contractState.organizations.find((o) => o.id === rosterRecord.institutionId) ?? null;
      setPendingRosterRecord(rosterRecord);
      setRosterOrg(org);
      setSignInStep("activation_roster");
      return;
    }

    // 3. Resolve active memberships from contract state
    if (memberships.length === 0) {
      // Unknown email: Guide to institution/employer or registration
      setSignInStep("unknown");
      return;
    }

    if (memberships.length === 1) {
      // Single membership: Open dashboard directly
      const mem = memberships[0];
      const session = createSessionFromMembership(mem, normEmail);
      saveSession(session);
      router.push(mem.route);
      return;
    }

    // Multiple memberships: Show explicit membership chooser
    setResolvedMemberships(memberships);
    setSignInStep("chooser");
  }

  // Sign-In Step 3: Choose membership from multi-membership chooser
  function handleSelectMembership(membership: ResolvedMembership) {
    const session = createSessionFromMembership(membership, email);
    saveSession(session);
    router.push(membership.route);
  }

  // First Access: Activate Institution Owner
  function handleActivateInstitutionOwner() {
    if (!pendingOwnerOrg) return;
    const contractState = loadContractState();
    const claimRes = claimInstitutionOwner(email, pendingOwnerOrg.id, contractState);
    if (!claimRes.ok) {
      setErrorMessage(claimRes.error ?? "Failed to claim institution ownership.");
      return;
    }

    const nextState = claimRes.state as AccountContractState;
    saveContractState(nextState);

    const memberships = getUserMemberships(email, nextState);
    const mem = memberships.find((m) => m.organizationId === pendingOwnerOrg.id);
    if (mem) {
      saveSession(createSessionFromMembership(mem, email));
    } else {
      const session: DemoSession = {
        email: emailOf(email),
        orgId: pendingOwnerOrg.id,
        orgName: pendingOwnerOrg.name,
        role: "institution_owner",
        roleLabel: "Institution Owner",
        access: "owner",
        scope: { institutionId: pendingOwnerOrg.id },
        dashboardRole: "institution",
        signedInAt: new Date().toISOString(),
      };
      saveSession(session);
    }
    router.push("/institution?view=owner");
  }

  // First Access: Activate Invited Staff
  function handleActivateInvitation() {
    if (!pendingInvitation) return;
    const contractState = loadContractState();

    const claimRes =
      invitationOrg?.type === "institution"
        ? claimInstitutionStaffInvitation(email, pendingInvitation.token, contractState)
        : claimInvitation(email, pendingInvitation.token, contractState);
    if (!claimRes.ok) {
      setErrorMessage(claimRes.error ?? "Failed to activate invitation.");
      return;
    }

    let nextState = claimRes.state as AccountContractState;
    if (inviteeName.trim()) {
      nextState = {
        ...nextState,
        memberships: nextState.memberships.map((m) =>
          emailOf(m.userEmail) === emailOf(email) && m.organizationId === pendingInvitation.organizationId
            ? { ...m, userName: inviteeName.trim() }
            : m
        ),
      };
    }

    saveContractState(nextState);
    const memberships = getUserMemberships(email, nextState);
    const mem = memberships.find((m) => m.organizationId === pendingInvitation.organizationId) ?? memberships[0];

    if (mem) {
      saveSession(createSessionFromMembership(mem, email));
      router.push(mem.route);
    } else {
      router.push(invitationOrg?.type === "institution" ? "/institution?view=staff" : "/workplace?view=staff");
    }
  }

  // First Access: Activate Rostered Student
  function handleActivateRosterRecord() {
    if (!pendingRosterRecord) return;
    const contractState = loadContractState();

    const claimRes = claimRosterRecord(email, pendingRosterRecord.id, contractState);
    if (!claimRes.ok) {
      setErrorMessage(claimRes.error ?? "Failed to claim student roster record.");
      return;
    }

    const nextState = claimRes.state as AccountContractState;
    saveContractState(nextState);

    const memberships = getUserMemberships(email, nextState);
    const mem = memberships.find((m) => m.organizationId === pendingRosterRecord.institutionId);

    if (mem) {
      saveSession(createSessionFromMembership(mem, email));
    } else {
      const session: DemoSession = {
        email: emailOf(email),
        orgId: pendingRosterRecord.institutionId,
        orgName: rosterOrg?.name ?? "Institution",
        role: "student",
        roleLabel: "Student",
        access: "student",
        scope: { institutionId: pendingRosterRecord.institutionId, studentId: emailOf(email) },
        dashboardRole: "student",
        signedInAt: new Date().toISOString(),
      };
      saveSession(session);
    }
    router.push("/student");
  }

  // Sign-Up Step 1: Submit Registration Form
  function handleStartRegistration() {
    setErrorMessage("");
    const isInst = signUpEntityType === "institution";
    const targetEmail = emailOf(isInst ? instContactEmail : bizContactEmail);
    const targetName = isInst ? instName.trim() : bizName.trim();

    if (!targetName) {
      setErrorMessage(`Please enter the ${isInst ? "institution" : "business"} name.`);
      return;
    }
    if (!validEmail.test(targetEmail)) {
      setErrorMessage("Please enter a valid official contact email.");
      return;
    }
    if (isInst && !instDomain.trim()) {
      setErrorMessage("Please enter the official university or college domain/website.");
      return;
    }
    if (!isInst && !bizPhysicalAddress.trim()) {
      setErrorMessage("Please enter the physical training location address.");
      return;
    }
    if (!isInst && (!validEmail.test(emailOf(bizPersonalEmail)) || !bizApplicantName.trim() || !bizWebsite.trim())) {
      setErrorMessage("Enter your name, personal sign-in email and business website.");
      return;
    }

    setRegistrationEmailStage("business");
    const code = generateDemoOtp();
    setSignUpOtp(code);
    setEnteredSignUpOtp("");
    setSignUpStep("otp");
    setStatusMessage(
      `Demo verification code: ${code}. In production, this confirmation code is emailed to ${targetEmail}.`
    );
  }

  // Sign-Up Step 2: Verify OTP and create Pending Organization & Owner Account
  function handleVerifyRegistrationOtp() {
    if (enteredSignUpOtp.trim() !== signUpOtp) {
      setErrorMessage("Verification code does not match. Use the 6-digit demo code displayed above.");
      return;
    }

    setErrorMessage("");
    const isInst = signUpEntityType === "institution";
    const targetEmail = emailOf(isInst ? instContactEmail : bizPersonalEmail);
    const targetName = isInst ? instName.trim() : bizName.trim();
    const applicant = isInst ? instApplicantName.trim() : bizApplicantName.trim();

    if (!isInst && registrationEmailStage === "business" && emailOf(bizContactEmail) !== targetEmail) {
      const code = generateDemoOtp();
      setRegistrationEmailStage("personal");
      setSignUpOtp(code);
      setEnteredSignUpOtp("");
      setStatusMessage(`Business mailbox confirmed in this simulation. Confirm your personal sign-in email: ${targetEmail}.`);
      return;
    }

    const contractState = loadContractState();
    const result = contractSignUpAccount(targetEmail, signUpEntityType, targetName, contractState, {
      website: isInst ? instDomain.trim() : bizWebsite.trim(),
      officialEmail: isInst ? targetEmail : emailOf(bizContactEmail),
      physicalAddress: !isInst ? bizPhysicalAddress.trim() : undefined,
      applicantName: applicant || undefined,
      organizationSize: isInst ? undefined : bizSize,
      trainingModel: isInst ? undefined : bizTrainingModel,
      personallySupervises: !isInst && bizPersonallySupervises,
    });

    if (!result.ok) {
      setErrorMessage(result.error ?? "Failed to register organization.");
      return;
    }

    const nextState = result.state as AccountContractState;
    saveContractState(nextState);

    const newOrg = nextState.organizations.find((o) => emailOf(o.ownerEmail) === targetEmail) ?? null;
    setCreatedOrg(newOrg);

    const ownerRole = isInst ? "institution_owner" : "business_owner";
    const session: DemoSession = {
      email: targetEmail,
      orgId: newOrg?.id ?? `${signUpEntityType}-new`,
      orgName: targetName,
      role: ownerRole,
      roleLabel: isInst ? "Institution Owner" : "Business Owner",
      access: "owner",
      dashboardRole: isInst ? "institution" : "supervisor",
      signedInAt: new Date().toISOString(),
    };
    saveSession(session);
    setSignUpStep("success");
  }

  return (
    <main className="auth-page auth-redesign">
      <header className="auth-top">
        <Link href="/" className="auth-wordmark">
          <img className="auth-brand-logo" src="/brand/mark-mono.svg" alt="" width={36} height={36} /> SIWIT
        </Link>
        <Link href="/">Back to website</Link>
      </header>

      <div className="auth-body">
        {/* Left Informational Column */}
        <section className="auth-intro">
          <span className="eyebrow">SIWIT WORKSPACE ACCESS</span>
          <h1>
            One account.
            <br />
            Your own view.
          </h1>
          <p>
            Industrial training records, student supervision, and academic oversight organized in dedicated spaces
            governed by explicit delegated permissions.
          </p>

          <div className="auth-preview">
            <div>
              <span>01</span>
              <strong>Authoritative access</strong>
              <small>
                Students join through institution rosters. Staff and workplace supervisors join through invitations.
              </small>
            </div>
            <div>
              <span>02</span>
              <strong>Mailbox possession OTP</strong>
              <small>
                Each person authenticates using their personal or work email. The prototype displays code on-screen.
              </small>
            </div>
            <div>
              <span>03</span>
              <strong>Multi-tenant isolation</strong>
              <small>
                Hold distinct roles across different institutions and employers without mixed permissions.
              </small>
            </div>
          </div>
        </section>

        {/* Right Authentication Card */}
        <section className="auth-card" aria-label="Account access">
          <div className="auth-tabs">
            <Link
              href="/sign-in"
              aria-current={mode === "sign-in" ? "page" : undefined}
              className={mode === "sign-in" ? "active" : ""}
              onClick={() => setMode("sign-in")}
            >
              Sign in
            </Link>
            <Link
              href="/sign-up"
              aria-current={mode === "sign-up" ? "page" : undefined}
              className={mode === "sign-up" ? "active" : ""}
              onClick={() => setMode("sign-up")}
            >
              Register Organization
            </Link>
          </div>

          <div className="auth-card-content">
            {/* ========================================================================= */}
            {/* MODE: SIGN IN */}
            {/* ========================================================================= */}
            {mode === "sign-in" && (
              <>
                <span className="eyebrow">
                  {signInStep === "email" && "WELCOME BACK"}
                  {signInStep === "otp" && "VERIFY POSSESSION"}
                  {signInStep === "chooser" && "SELECT WORKSPACE"}
                  {signInStep === "unknown" && "REGISTRATION GUIDANCE"}
                  {signInStep === "activation_invite" && "FIRST ACCESS"}
                  {signInStep === "activation_roster" && "STUDENT ACTIVATION"}
                  {signInStep === "activation_owner" && "OWNER ACTIVATION"}
                </span>

                <h2>
                  {signInStep === "email" && "Sign in with your email"}
                  {signInStep === "otp" && "Enter verification code"}
                  {signInStep === "chooser" && "Select your active workspace"}
                  {signInStep === "unknown" && "No account found"}
                  {signInStep === "activation_invite" && "Accept invitation"}
                  {signInStep === "activation_roster" && "Claim student account"}
                  {signInStep === "activation_owner" && "Claim institution ownership"}
                </h2>

                {/* --- Step 1: Email Input --- */}
                {signInStep === "email" && (
                  <>
                    <p className="auth-helper">
                      Enter your verified personal or work email address. We will automatically find your student
                      record, assigned supervisor queue, or staff dashboard.
                    </p>

                    <div className="auth-form">
                      <label htmlFor="auth-email">Email address</label>
                      <input
                        id="auth-email"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@example.test"
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleRequestSignInOtp();
                        }}
                      />

                      {errorMessage && <p className="auth-message" role="alert">{errorMessage}</p>}

                      <button type="button" className="auth-submit" onClick={handleRequestSignInOtp}>
                        Continue with email
                      </button>
                    </div>

                    {/* Authority Demo Helpers */}
                    <div className="auth-demo-accounts">
                      <strong>Authority demo helper accounts:</strong>
                      <p style={{ margin: "2px 0 8px", fontSize: "11px", color: "#525252" }}>
                        Click any role to test instant sign-in and multi-membership resolution:
                      </p>
                      <div className="auth-demo-grid">
                        {DEMO_HELPER_USERS.map((user) => (
                          <button
                            type="button"
                            key={user.email}
                            className="auth-demo-pill"
                            onClick={() => selectDemoAccount(user.email)}
                            title={user.description}
                          >
                            <small>{user.label}</small>
                            <strong>{user.name}</strong>
                            <span>{user.email}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {/* --- Step 2: OTP Verification --- */}
                {signInStep === "otp" && (
                  <div className="auth-form">
                    <div className="auth-otp-banner">
                      <span className="auth-otp-badge">🔐 Demo Verification Channel</span>
                      <div className="auth-otp-code">{otpCode}</div>
                      <div className="auth-otp-sub">
                        In production, this 6-digit one-time code is emailed to <strong>{email}</strong>.
                      </div>
                      <button
                        type="button"
                        className="auth-paste-btn"
                        onClick={() => setEnteredOtp(otpCode)}
                      >
                        Auto-fill code: {otpCode}
                      </button>
                    </div>

                    <label htmlFor="auth-code">Six-digit verification code</label>
                    <input
                      id="auth-code"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={enteredOtp}
                      onChange={(e) => setEnteredOtp(e.target.value.replace(/\D/g, ""))}
                      placeholder="Enter 6-digit code"
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleVerifySignInOtp();
                      }}
                    />

                    {errorMessage && <p className="auth-message" role="alert">{errorMessage}</p>}
                    {statusMessage && !errorMessage && <p className="auth-message" role="status">{statusMessage}</p>}

                    <button type="button" className="auth-submit" onClick={handleVerifySignInOtp}>
                      Verify & Open workspace
                    </button>

                    <button
                      type="button"
                      className="auth-back"
                      onClick={() => {
                        setSignInStep("email");
                        setOtpCode("");
                        setEnteredOtp("");
                        setErrorMessage("");
                        setStatusMessage("");
                      }}
                    >
                      ← Use a different email
                    </button>
                  </div>
                )}

                {/* --- Step 3: Multi-Membership Chooser --- */}
                {signInStep === "chooser" && (
                  <div>
                    <p className="auth-helper">
                      You hold distinct roles in multiple verified organizations for <strong>{email}</strong>. Select
                      which workspace you wish to open. Permissions do not combine across organizations.
                    </p>

                    <div className="membership-chooser">
                      {resolvedMemberships.map((mem) => (
                        <div key={mem.id} className="membership-card">
                          <div className="membership-header">
                            <h3>{mem.organizationName}</h3>
                            <span className={`membership-badge ${mem.organizationType}`}>
                              {mem.organizationType === "institution" ? "Institution" : "Business"} · {mem.verificationStatus}
                            </span>
                          </div>
                          <div className="membership-role">{mem.roleLabel}</div>
                          <div className="membership-scope">{mem.scopeSummary}</div>
                          <button
                            type="button"
                            className="membership-btn"
                            onClick={() => handleSelectMembership(mem)}
                          >
                            Open {mem.organizationName} Workspace →
                          </button>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      className="auth-back"
                      onClick={() => {
                        setSignInStep("email");
                        setResolvedMemberships([]);
                      }}
                    >
                      ← Sign in with a different email
                    </button>
                  </div>
                )}

                {/* --- Step 4: Unknown Email Guidance --- */}
                {signInStep === "unknown" && (
                  <div>
                    <div className="auth-notice-banner" style={{ background: "#f5f5f5", borderColor: "#8a8a8a", color: "#0a0a0a" }}>
                      <strong>No account found for {email}</strong>
                      <p style={{ margin: "4px 0 0" }}>
                        Neither active memberships, pending invitations, nor roster records matched this email.
                      </p>
                    </div>

                    <div className="auth-info-card">
                      <h3>🎓 Students</h3>
                      <p>
                        Students do not have a public registration option. Contact your university or polytechnic SIWES
                        coordinator to ensure your email is uploaded to the official student roster.
                      </p>
                    </div>

                    <div className="auth-info-card">
                      <h3>👥 Staff & Workplace Supervisors</h3>
                      <p>
                        Colleagues join via invitations. Ask your institution administrator or business manager to send
                        an invitation to your personal or work email.
                      </p>
                    </div>

                    <div className="auth-info-card">
                      <h3>🏢 Institutions & Businesses</h3>
                      <p>
                        If you represent a new school or approved training employer, register your organization to
                        request verification.
                      </p>
                    </div>

                    <div style={{ display: "grid", gap: "8px", marginTop: "16px" }}>
                      <button
                        type="button"
                        className="auth-submit"
                        style={{ background: "#1f1f1f" }}
                        onClick={() => {
                          setMode("sign-up");
                          setSignUpEntityType("institution");
                          setInstContactEmail(email);
                        }}
                      >
                        Register an Institution
                      </button>
                      <button
                        type="button"
                        className="auth-submit"
                        style={{ background: "#1f1f1f" }}
                        onClick={() => {
                          setMode("sign-up");
                          setSignUpEntityType("business");
                          setBizContactEmail(email);
                        }}
                      >
                        Register a Business / Employer
                      </button>
                      <button
                        type="button"
                        className="auth-back"
                        onClick={() => {
                          setSignInStep("email");
                          setErrorMessage("");
                        }}
                      >
                        ← Try a different email
                      </button>
                    </div>
                  </div>
                )}

                {/* --- Step 5: First Access / Activate Invitation --- */}
                {signInStep === "activation_invite" && pendingInvitation && (
                  <div>
                    <p className="auth-helper">
                      You have an official invitation to join <strong>{invitationOrg?.name ?? "the organization"}</strong>.
                    </p>

                    {pendingInvitation.status === "expired" || Date.parse(pendingInvitation.expiresAt) <= Date.now() ? (
                      <div className="auth-notice-banner" style={{ background: "#fdecee", borderColor: "#d90429", color: "#a80320" }}>
                        <strong>Invitation Expired</strong>
                        <p style={{ margin: "4px 0 0" }}>
                          This invitation expired on {new Date(pendingInvitation.expiresAt).toLocaleDateString()}.
                          Expired invitations cannot activate access. Please request a new invitation from your administrator.
                        </p>
                      </div>
                    ) : pendingInvitation.status === "revoked" ? (
                      <div className="auth-notice-banner" style={{ background: "#fdecee", borderColor: "#d90429", color: "#a80320" }}>
                        <strong>Invitation Revoked</strong>
                        <p style={{ margin: "4px 0 0" }}>
                          This invitation was revoked by your administrator. Revoked invitations cannot activate access.
                        </p>
                      </div>
                    ) : (
                      <div className="auth-form">
                        <div className="auth-info-card">
                          <h3>Invitation Details</h3>
                          <p><strong>Organization:</strong> {invitationOrg?.name}</p>
                          <p><strong>Proposed Role:</strong> {ROLE_LABELS[pendingInvitation.role] ?? pendingInvitation.role}</p>
                          <p>
                            <strong>Assigned Scope:</strong>{" "}
                            {pendingInvitation.scope.department
                              ? `Department: ${pendingInvitation.scope.department}`
                              : pendingInvitation.scope.unitId
                              ? `Training site: ${invitationOrg?.units.find((site) => site.id === pendingInvitation.scope.unitId)?.name ?? "Assigned Site"}`
                              : "Full Organization Scope"}
                          </p>
                          <p>Confirming your email establishes your identity. Access also requires a current workplace invitation and verified training site.</p>
                          <p><strong>Invited By:</strong> {pendingInvitation.inviterEmail}</p>
                        </div>

                        <label htmlFor="invite-name">Your full name</label>
                        <input
                          id="invite-name"
                          type="text"
                          value={inviteeName}
                          readOnly={!!pendingInvitation.recipientName}
                          onChange={(e) => setInviteeName(e.target.value)}
                          placeholder="e.g. Engr. Samuel Okon"
                        />

                        {errorMessage && <p className="auth-message" role="alert">{errorMessage}</p>}

                        <button type="button" className="auth-submit" onClick={handleActivateInvitation}>
                          Accept Invitation & Open Dashboard
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      className="auth-back"
                      style={{ marginTop: "12px" }}
                      onClick={() => setSignInStep("email")}
                    >
                      ← Return to sign in
                    </button>
                  </div>
                )}

                {/* --- Step 6: First Access / Activate Rostered Student --- */}
                {signInStep === "activation_roster" && pendingRosterRecord && (
                  <div>
                    <p className="auth-helper">
                      <strong>{rosterOrg?.name ?? "Your Institution"}</strong> has provisioned your student industrial
                      training record for this session.
                    </p>

                    <div className="auth-info-card">
                      <h3>Student Particulars</h3>
                      <p><strong>Full Name:</strong> {pendingRosterRecord.fullName}</p>
                      <p><strong>Registration / Matric Number:</strong> {pendingRosterRecord.matricNumber}</p>
                      <p><strong>Institution:</strong> {rosterOrg?.name}</p>
                      <p><strong>Department:</strong> {pendingRosterRecord.department}</p>
                      <p><strong>Academic Session:</strong> {pendingRosterRecord.session}</p>
                    </div>

                    <div className="auth-notice-banner" style={{ background: "#f5f5f5", borderColor: "#e5e5e5", color: "#0a0a0a", margin: "14px 0" }}>
                      <strong>Provided by your institution. Contact your school for corrections.</strong>
                    </div>

                    {errorMessage && <p className="auth-message" role="alert">{errorMessage}</p>}

                    <div className="auth-form" style={{ marginTop: "12px" }}>
                      <button type="button" className="auth-submit" onClick={handleActivateRosterRecord}>
                        Claim Student Account
                      </button>
                    </div>

                    <button
                      type="button"
                      className="auth-back"
                      style={{ marginTop: "12px" }}
                      onClick={() => setSignInStep("email")}
                    >
                      ← Return to sign in
                    </button>
                  </div>
                )}

                {/* --- Step 7: First Access / Activate Institution Owner --- */}
                {signInStep === "activation_owner" && pendingOwnerOrg && (
                  <div>
                    <p className="auth-helper">
                      You have been designated as the Institution Owner for <strong>{pendingOwnerOrg.name}</strong>. Claim your institution account to begin managing your school.
                    </p>

                    <div className="auth-info-card">
                      <h3>Institution Particulars</h3>
                      <p><strong>School Name:</strong> {pendingOwnerOrg.name}</p>
                      <p><strong>Designated Administrator:</strong> {pendingOwnerOrg.intendedOwnerName ?? email}</p>
                      <p><strong>Administrator Email:</strong> {email}</p>
                      {pendingOwnerOrg.metadata?.schoolDomain && (
                        <p><strong>Domain:</strong> {pendingOwnerOrg.metadata.schoolDomain}</p>
                      )}
                      <p><strong>Status:</strong> {pendingOwnerOrg.verificationStatus}</p>
                    </div>

                    {errorMessage && <p className="auth-message" role="alert">{errorMessage}</p>}

                    <div className="auth-form" style={{ marginTop: "16px" }}>
                      <button
                        type="button"
                        className="auth-submit"
                        onClick={handleActivateInstitutionOwner}
                      >
                        Claim Institution Ownership &amp; Open Dashboard
                      </button>
                    </div>

                    <button
                      type="button"
                      className="auth-back"
                      style={{ marginTop: "12px" }}
                      onClick={() => setSignInStep("email")}
                    >
                      ← Return to sign in
                    </button>
                  </div>
                )}
              </>
            )}

            {/* ========================================================================= */}
            {/* MODE: PUBLIC REGISTRATION (Institution and Business ONLY) */}
            {/* ========================================================================= */}
            {mode === "sign-up" && (
              <>
                <span className="eyebrow">PUBLIC REGISTRATION</span>
                <h2>Register an Organization</h2>

                <div className="auth-notice-banner">
                  <strong>Notice for students and supervisors:</strong>
                  <div style={{ marginTop: "2px" }}>
                    Public sign-up is reserved for institutions and training employers. Students are enrolled through
                    their school roster. Staff and supervisors join through workplace invitations. A verified director can supervise through the same business account.
                    {" "}
                    <Link href="/sign-in" style={{ textDecoration: "underline", fontWeight: 700 }}>
                      Go to Sign In
                    </Link>
                  </div>
                </div>

                {/* Entity Selector (ONLY Institution and Business) */}
                {signUpStep === "form" && (
                  <>
                    <div className="auth-roles" role="group" aria-label="Organization type">
                      <button
                        type="button"
                        aria-pressed={signUpEntityType === "institution"}
                        className={signUpEntityType === "institution" ? "active" : ""}
                        onClick={() => {
                          setSignUpEntityType("institution");
                          setErrorMessage("");
                        }}
                      >
                        🏛️ Institution (School)
                      </button>
                      <button
                        type="button"
                        aria-pressed={signUpEntityType === "business"}
                        className={signUpEntityType === "business" ? "active" : ""}
                        onClick={() => {
                          setSignUpEntityType("business");
                          setErrorMessage("");
                        }}
                      >
                        🏢 Business (Employer)
                      </button>
                    </div>

                    {/* Institution Form */}
                    {signUpEntityType === "institution" && (
                      <div className="auth-form">
                        <label htmlFor="inst-name">Institution Name</label>
                        <input
                          id="inst-name"
                          type="text"
                          value={instName}
                          onChange={(e) => setInstName(e.target.value)}
                          placeholder="e.g. Caritas University"
                        />

                        <label htmlFor="inst-domain">Official Website / Domain</label>
                        <input
                          id="inst-domain"
                          type="url"
                          value={instDomain}
                          onChange={(e) => setInstDomain(e.target.value)}
                          placeholder="https://caritas.edu.ng"
                        />

                        <label htmlFor="inst-email">Official Contact Email (Owner Account)</label>
                        <input
                          id="inst-email"
                          type="email"
                          value={instContactEmail}
                          onChange={(e) => setInstContactEmail(e.target.value)}
                          placeholder="siwes-director@caritas.edu.ng"
                        />

                        <label htmlFor="inst-applicant">Applicant / Representative Name</label>
                        <input
                          id="inst-applicant"
                          type="text"
                          value={instApplicantName}
                          onChange={(e) => setInstApplicantName(e.target.value)}
                          placeholder="e.g. Prof. C. Okeke, SIWES Director"
                        />

                        {errorMessage && <p className="auth-message" role="alert">{errorMessage}</p>}

                        <button type="button" className="auth-submit" onClick={handleStartRegistration}>
                          Register Institution & Verify Email
                        </button>
                      </div>
                    )}

                    {/* Business Form */}
                    {signUpEntityType === "business" && (
                      <div className="auth-form">
                        <label htmlFor="biz-size">What size is your organisation?</label>
                        <select id="biz-size" value={bizSize} onChange={(event) => setBizSize(event.target.value as typeof bizSize)}>
                          <option>Small</option><option>Medium</option><option>Large</option>
                        </select>
                        <label htmlFor="biz-training-model">What training do you provide?</label>
                        <select id="biz-training-model" value={bizTrainingModel} onChange={(event) => setBizTrainingModel(event.target.value as typeof bizTrainingModel)}>
                          <option value="internship">Organisation / workplace internship</option>
                          <option value="learning_centre">Skills-training / learning centre</option>
                          <option value="both">Both</option>
                        </select>
                        <label htmlFor="biz-personal-supervision">Do you personally supervise students?</label>
                        <select id="biz-personal-supervision" value={bizPersonallySupervises ? "yes" : "no"} onChange={(event) => setBizPersonallySupervises(event.target.value === "yes")}>
                          <option value="yes">Yes — I supervise through this same account</option>
                          <option value="no">No — I will invite a named supervisor</option>
                        </select>
                        <p className="auth-helper">A single training site is enough. No staff hierarchy or separate director account is required.</p>
                        <label htmlFor="biz-name">Business / Company Name</label>
                        <input
                          id="biz-name"
                          type="text"
                          value={bizName}
                          onChange={(e) => setBizName(e.target.value)}
                          placeholder="e.g. Lagoon Systems Lab Ltd"
                        />

                        <label htmlFor="biz-site">Business Website</label>
                        <input
                          id="biz-site"
                          type="url"
                          value={bizWebsite}
                          onChange={(e) => setBizWebsite(e.target.value)}
                          placeholder="https://lagoonsystems.ng"
                        />

                        <label htmlFor="biz-email">Published business contact email</label>
                        <input
                          id="biz-email"
                          type="email"
                          value={bizContactEmail}
                          onChange={(e) => setBizContactEmail(e.target.value)}
                          placeholder="hr@lagoonsystems.ng"
                        />

                        <label htmlFor="biz-personal-email">Your personal sign-in email</label>
                        <input id="biz-personal-email" type="email" value={bizPersonalEmail} onChange={(event) => setBizPersonalEmail(event.target.value)} placeholder="Your own email, including Gmail or Yahoo" />

                        <label htmlFor="biz-address">Physical Training Address / Site</label>
                        <input
                          id="biz-address"
                          type="text"
                          value={bizPhysicalAddress}
                          onChange={(e) => setBizPhysicalAddress(e.target.value)}
                          placeholder="e.g. Plot 12 Marina Road, Lagos Island, Lagos"
                        />

                        <label htmlFor="biz-applicant">Applicant / Representative Name</label>
                        <input
                          id="biz-applicant"
                          type="text"
                          value={bizApplicantName}
                          onChange={(e) => setBizApplicantName(e.target.value)}
                          placeholder="e.g. Engr. Funke Bello, Managing Director"
                        />

                        {errorMessage && <p className="auth-message" role="alert">{errorMessage}</p>}

                        <button type="button" className="auth-submit" onClick={handleStartRegistration}>
                          Register Business & Verify Email
                        </button>
                      </div>
                    )}
                  </>
                )}

                {/* Sign-Up OTP Verification */}
                {signUpStep === "otp" && (
                  <div className="auth-form">
                    <div className="auth-otp-banner">
                      <span className="auth-otp-badge">🔐 Organization Onboarding Verification</span>
                      <div className="auth-otp-code">{signUpOtp}</div>
                      <div className="auth-otp-sub">
                        On-screen simulation code for{" "}
                        <strong>{signUpEntityType === "institution" ? instContactEmail : registrationEmailStage === "personal" ? bizPersonalEmail : bizContactEmail}</strong>. Email control alone does not verify the business or authorise supervision.
                      </div>
                      <button
                        type="button"
                        className="auth-paste-btn"
                        onClick={() => setEnteredSignUpOtp(signUpOtp)}
                      >
                        Auto-fill code: {signUpOtp}
                      </button>
                    </div>

                    <label htmlFor="reg-code">Enter 6-digit confirmation code</label>
                    <input
                      id="reg-code"
                      inputMode="numeric"
                      maxLength={6}
                      value={enteredSignUpOtp}
                      onChange={(e) => setEnteredSignUpOtp(e.target.value.replace(/\D/g, ""))}
                      placeholder="Enter 6-digit code"
                      autoFocus
                    />

                    {errorMessage && <p className="auth-message" role="alert">{errorMessage}</p>}

                    <button type="button" className="auth-submit" onClick={handleVerifyRegistrationOtp}>
                      Confirm & Complete Registration
                    </button>

                    <button
                      type="button"
                      className="auth-back"
                      onClick={() => {
                        setSignUpStep("form");
                        setErrorMessage("");
                      }}
                    >
                      ← Edit organization details
                    </button>
                  </div>
                )}

                {/* Sign-Up Success */}
                {signUpStep === "success" && createdOrg && (
                  <div className="auth-form">
                    <div className="auth-otp-banner" style={{ borderColor: "#616161", background: "#f5f5f5" }}>
                      <span className="auth-otp-badge" style={{ color: "#0a0a0a" }}>
                        ✓ Application Submitted (Pending Verification)
                      </span>
                      <h3 style={{ margin: "6px 0 2px", fontSize: "18px", color: "#0a0a0a" }}>
                        {createdOrg.name}
                      </h3>
                      <p style={{ margin: "0", fontSize: "12px", color: "#525252" }}>
                        Your organization application has been created in <strong>Pending</strong> verification state.
                        As the owner, you can complete onboarding and view your verification status. Operational actions
                        and trusted sign-offs activate once reviewed by platform administration.
                      </p>
                    </div>

                    <button
                      type="button"
                      className="auth-submit"
                      onClick={() => {
                        if (createdOrg.type === "institution") {
                          router.push("/institution?view=owner");
                        } else {
                          router.push("/business");
                        }
                      }}
                    >
                      Open Owner Dashboard →
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      </div>

      <footer className="auth-footer">
        Presentation prototype · Fictional records · On-screen verification codes · OWASP Least Privilege Contract
      </footer>
    </main>
  );
}
