import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { initialDemoState } from "../../lib/demo";
import CaritasLogbook from "./caritas-logbook";
import StandardLogbook from "./standard-logbook";
import ApexLogbook from "./apex-logbook";

describe("Logbook Templates Suite", () => {
  const baseState = initialDemoState();
  const workplace = baseState.workplaces[0];
  const sampleEvidence = [
    {
      name: "circuit-diagram.png",
      dataUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      date: baseState.entries[0]?.date ?? "2026-09-01",
    },
  ];

  // ========================================================================
  // 1. CARITAS UNIVERSITY LOGBOOK (Faithful scanned implementation)
  // ========================================================================
  describe("Caritas University Logbook (caritas-logbook.tsx)", () => {
    it("renders complete 16-page structure faithful to Logbook formart.pdf", () => {
      const html = renderToStaticMarkup(
        <CaritasLogbook
          state={baseState}
          workplace={workplace}
          evidence={sampleEvidence}
          role="student"
          readonly={true}
        />
      );

      // Page 1: Red cover with exact university header and read-only identity
      expect(html).toContain("CARITAS UNIVERSITY AMORJI-NIKE");
      expect(html).toContain("ENUGU STATE");
      expect(html).toContain("www.caritas.edu.ng");
      expect(html).toContain("STUDENTS&#x27; TRAINING LOG BOOK");
      expect(html).toContain("STUDENT NAME (READ-ONLY):");
      expect(html).toContain(baseState.student.name);
      expect(html).toContain("MATRIC / REG NO. (READ-ONLY):");
      expect(html).toContain(baseState.student.matricNumber);
      expect(html).toContain("STUDENTS INDUSTRIAL WORKS EXPERIENCE SCHEME (SIWES)");

      // Page 2: Title page with PMB 01784 Enugu
      expect(html).toContain("PMB 01784, ENUGU.");

      // Page 3: Exact instructions matching scanned book
      expect(html).toContain("THE LOG BOOK");
      expect(html).toContain("This book is to assist the student to keep record of the training");
      expect(html).toContain("CHANGE OF ATTACHMENT");
      expect(html).toContain("secure permission in writing from the Careers Department");
      expect(html).toContain("special request for the industry-based supervisor:");
      expect(html).toContain("Please read pages 5 and 6 of this log-book");

      // Page 4: Student particulars and passport photo box
      expect(html).toContain("STUDENTS PARTICULARS");
      expect(html).toContain("STUDENTS<br/>PASSPORT<br/>PHOTOGRAPH");
      expect(html).toContain("Name of Student (Surname First)");

      // Page 5: Organization profile and productions/jobs
      expect(html).toContain("ORGANIZATION PROFILE");
      expect(html).toContain("PRODUCTIONS/JOBS UNDERTAKEN/NO. OF EMPLOYEES");
      expect(html).toContain("Description of Organization (with chart) or diagram on a separate sheet.");

      // Page 6: Organization chart drawing space
      expect(html).toContain("The Student should draw the Organization Chart of the industry hereunder.");

      // Page 7: Attendance register (30-week two-column grid)
      expect(html).toContain("ATTENDANCE REGISTER");
      expect(html).toContain("(To be completed by Industry-based Supervisor)");
      expect(html).toContain("No. of days present/over number of days in week- e.g 3/5");
      expect(html).toContain("1st Week");
      expect(html).toContain("15th Week");
      expect(html).toContain("16th Week");
      expect(html).toContain("21th Week"); // Verified from physical scan
      expect(html).toContain("30 Week");
      expect(html).toContain("OVERALL COMMENT");
      expect(html).toContain("Stamp of Supervisor");

      // Page 8: Industrial Training Assessment Sheet with 10 grouped criteria & 4 rating columns
      expect(html).toContain("INDUSTRIAL TRAINING ASSESSMENT SHEET");
      expect(html).toContain("END OF PROGRAMME EVALUATION");
      expect(html).toContain("PERFORMANCE RATING");
      expect(html).toContain("Distinction<br/><small>7.5–10</small>");
      expect(html).toContain("Credit<br/><small>6.5–7.4</small>");
      expect(html).toContain("Pass<br/><small>4.0–6.4</small>");
      expect(html).toContain("Poor<br/><small>Below 4.0</small>");
      expect(html).toContain("Attendance");
      expect(html).toContain("Punctuality");
      expect(html).toContain("Work output");
      expect(html).toContain("Quality of work (thoroughness, neatness and accuracy)");
      expect(html).toContain("Knowledge of job: general");
      expect(html).toContain("Knowledge of job: technical");
      expect(html).toContain("Willingness to learn");
      expect(html).toContain("Personal qualities (appearance, sociability, leadership and integrity)");
      expect(html).toContain("Discipline");
      expect(html).toContain("Co-operation with associates");
      expect(html).toContain("Dependability");
      expect(html).toContain("Initiative and earnestness in seeking increased responsibilities");
      expect(html).toContain("Total Score:");

      // Page 9-10: Weekly Progress Chart and Sketching page
      expect(html).toContain("WEEKLY PROGRESS CHART");
      expect(html).toContain("FOR SKETCHING, DIAGRAMS AND GRAPHS");
      expect(html).toContain("Student&#x27;s signature");
      expect(html).toContain("Comments by industry-based supervisor");

      // Page 11: Extra sketching / overflow diagrams page
      expect(html).toContain("The student may also use this space for additional reports.");

      // Page 12: For the use of the Institution Supervisor Only (3 visits)
      expect(html).toContain("FOR THE USE OF THE INSTITUTION SUPERVISOR ONLY");
      expect(html).toContain("General comments on first visit");
      expect(html).toContain("General comments on second visit");
      expect(html).toContain("General comments on third visit");

      // Page 13: Comments by ITF Officials
      expect(html).toContain("COMMENTS BY ITF OFFICIALS");

      // Pages 14-16: Official ITF Area Offices directory (All 26 offices)
      expect(html).toContain("LIST OF ITF OFFICES");
      expect(html).toContain("ITF Office Complex Jos");
      expect(html).toContain("ITF Area Office Kano");
      expect(html).toContain("ITF Area Office Uyo");
      expect(html).toContain("Corporate Headquarter Abuja");
      expect(html).toContain("ITF Area Office Maiduguri");
      expect(html).toContain("ITF Area Office Minna");
      expect(html).toContain("ITF Area Office Kaduna");
      expect(html).toContain("ITD Area Office Katsina");
      expect(html).toContain("ITF Area Office Sokoto");
      expect(html).toContain("ITF Area Office Makurdi");
      expect(html).toContain("ITF Area Office Aba");
      expect(html).toContain("ITF Area Office Calabar");
      expect(html).toContain("Industrial Skills Training Center (ISTC) Ikeja");
      expect(html).toContain("ITF Area Office Ibadan");
      expect(html).toContain("ITF Center for Excellence Jos");
      expect(html).toContain("ITF Instructor Training Center Kano");
      expect(html).toContain("ITF Area Office Port Harcourt");
      expect(html).toContain("ITF Area Office Akure");
      expect(html).toContain("ITF Area Office Lagos");
      expect(html).toContain("ITF Area Office Benin");
      expect(html).toContain("ITF Area Office Enugu");
      expect(html).toContain("ITF Area Office Bauchi");
      expect(html).toContain("ITF Area Office Ilorin");
      expect(html).toContain("ITF Area Office Abeokuta");
      expect(html).toContain("ITF Area Office Yola");
    });

    it("enforces read-only student identity without input fields", () => {
      const html = renderToStaticMarkup(
        <CaritasLogbook
          state={baseState}
          workplace={workplace}
          evidence={[]}
          role="student"
          readonly={false}
        />
      );
      // Student name and matric number are text values, not editable input values
      expect(html).toContain(baseState.student.name);
      expect(html).toContain(baseState.student.matricNumber);
      expect(html).not.toContain(`input name="studentName"`);
      expect(html).not.toContain(`input name="matricNumber"`);
    });
  });

  // ========================================================================
  // 2. SIWIT STANDARD LOGBOOK
  // ========================================================================
  describe("SIWIT Standard Logbook (standard-logbook.tsx)", () => {
    it("renders neutral SIWIT branding and 5-point assessment rubric without any Caritas references", () => {
      const html = renderToStaticMarkup(
        <StandardLogbook
          state={{
            ...baseState,
            student: {
              ...baseState.student,
              institution: "National Technical University",
              matricNumber: "NTU/2026/001",
            },
          }}
          workplace={workplace}
          evidence={sampleEvidence}
          role="student"
          readonly={true}
        />
      );

      // NEVER show Caritas branding or text
      expect(html).not.toContain("Caritas");
      expect(html).not.toContain("Amorji-Nike");
      expect(html).not.toContain("PMB 01784");

      // SIWIT Standard branding
      expect(html).toContain("SIWIT NATIONAL STANDARD FORMAT");
      expect(html).toContain("STUDENT&#x27;S INDUSTRIAL LOGBOOK");
      expect(html).toContain("STUDENT &amp; PLACEMENT PARTICULARS");
      expect(html).toContain("ATTENDANCE REGISTER");

      // 5-point assessment rubric (Max 20 points each = 100 total)
      expect(html).toContain("WORKPLACE SUPERVISOR ASSESSMENT RUBRIC");
      expect(html).toContain("1. Quality of Work");
      expect(html).toContain("2. Technical Knowledge &amp; Skill Acquisition");
      expect(html).toContain("3. Initiative &amp; Problem Solving");
      expect(html).toContain("4. Attendance, Punctuality &amp; Discipline");
      expect(html).toContain("5. Dependability &amp; Teamwork");
      expect(html).toContain("FINAL AGGREGATE SCORE:");

      // Weekly logs and institutional visits
      expect(html).toContain("TECHNICAL PROGRESS");
      expect(html).toContain("INSTITUTION SUPERVISORY VISITS &amp; ITF SIGN-OFF");
    });
  });

  // ========================================================================
  // 3. APEX INSTITUTE OF TECHNOLOGY LOGBOOK
  // ========================================================================
  describe("Apex Institute of Technology Logbook (apex-logbook.tsx)", () => {
    it("renders distinct Slate/Indigo bento layout, bi-weekly sprints, letter-grade rubric, and coordinator review", () => {
      const html = renderToStaticMarkup(
        <ApexLogbook
          state={baseState}
          workplace={workplace}
          evidence={sampleEvidence}
          role="student"
          readonly={true}
        />
      );

      // Apex branding
      expect(html).toContain("APEX INSTITUTE OF TECHNOLOGY");
      expect(html).toContain("Faculty of Computing &amp; Applied Engineering");
      expect(html).toContain("INDUSTRIAL TRAINING TECHNICAL LOGBOOK");

      // Modern bento card layout
      expect(html).toContain("Student Identity (Immutable)");
      expect(html).toContain("Host Engineering Partner");
      expect(html).toContain("Workplace Engineering Stack");
      expect(html).toContain("Practicum Learning Contract");

      // Bi-weekly sprint report overview
      expect(html).toContain("BI-WEEKLY SPRINT OVERVIEW");
      expect(html).toContain("Sprint 1 (Weeks 1–2)");
      expect(html).toContain("Sprint Goals &amp; Engineering Focus:");

      // Letter-grade assessment rubric (Grade A, B, C, F)
      expect(html).toContain("INDUSTRY MENTOR LETTER-GRADE EVALUATION");
      expect(html).toContain("Domain 1: Technical Mastery &amp; Architecture");
      expect(html).toContain("Domain 2: Problem Solving &amp; Innovation");
      expect(html).toContain("Domain 3: Project Delivery &amp; Engineering Quality");
      expect(html).toContain("Domain 4: Professionalism &amp; Agile Collaboration");
      expect(html).toContain("FINAL LETTER GRADE AWARDED:");

      // Departmental SIWES Coordinator review and sign-off
      expect(html).toContain("DEPARTMENTAL SIWES COORDINATOR REVIEW");
      expect(html).toContain("Departmental Board of Examiners Defense Verdict");
      expect(html).toContain("SIWES Departmental Coordinator");
      expect(html).toContain("FACULTY DEAN /<br/>DEPARTMENTAL STAMP");

      // Does not leak Caritas branding
      expect(html).not.toContain("Caritas");
      expect(html).not.toContain("Amorji-Nike");
    });
  });
});
