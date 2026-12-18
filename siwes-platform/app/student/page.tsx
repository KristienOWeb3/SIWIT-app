"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import Dashboard from "../dashboard";
import { loadDemoState, studentAnnouncements, type DemoStudentRecord } from "@/lib/demo";
import AccountWorkspace from "@/components/account-workspace";
import { loadSession } from "@/lib/demo-auth";

export default function StudentPage() {
  return <AccountWorkspace path="/student"><StudentWorkspace /></AccountWorkspace>;
}

function StudentWorkspace() {
  const [checkingAccount, setCheckingAccount] = useState(true);
  const [otherStudent, setOtherStudent] = useState<DemoStudentRecord | null>(null);
  const [school, setSchool] = useState("");
  const [notices, setNotices] = useState<{ id: string; title: string; body: string }[]>([]);

  useEffect(() => {
    try {
      const session = loadSession();
      const demo = loadDemoState();
      if (session?.role === "student" && session.email !== demo.student.email) {
        const record = demo.studentRoster.find((item) => item.email === session.email);
        if (record) {
          setOtherStudent(record);
          setSchool(demo.student.institution);
          setNotices(studentAnnouncements(demo));
        }
      }
    } catch { /* Direct navigation can still show the sample journey. */ }
    setCheckingAccount(false);
  }, []);

  if (checkingAccount) return <main className="auth-page" aria-label="Loading student account" />;
  if (!otherStudent) return <Dashboard role="student" />;

  return (
    <main className="auth-page">
      <div className="auth-top">
        <Link href="/" className="auth-wordmark">SIWIT app</Link>
        <Link href="/sign-in">Change account</Link>
      </div>
      <div className="auth-body">
        <div className="auth-intro">
          <span className="eyebrow">STUDENT DASHBOARD</span>
          <h1>Your student record is ready.</h1>
          <p>{school} added your email to this year&apos;s IT list. The training journey in these sample workspaces belongs to a fictional student, Amara Okafor.</p>
          <Link className="button dark" href="/sign-in">Open the sample journey</Link>
        </div>
        <section className="auth-card">
          <h2>Your school record</h2>
          <div className="data-list">
            <div><span>Email</span><strong>{otherStudent.email}</strong></div>
            <div><span>Registration number</span><strong>{otherStudent.matricNumber}</strong></div>
            <div><span>Department</span><strong>{otherStudent.department}</strong></div>
          </div>
          <h2>School notices</h2>
          <div className="record-list">
            {notices.map((item) => (
              <article className="record" key={item.id}>
                <div>
                  <strong>{item.title}</strong>
                  <p>{item.body}</p>
                  <small>{school}</small>
                </div>
              </article>
            ))}
            {notices.length === 0 && <p>No notices yet.</p>}
          </div>
        </section>
      </div>
      <footer className="auth-footer">Sample workspaces · Fictional people and records, kept only in this browser</footer>
    </main>
  );
}
