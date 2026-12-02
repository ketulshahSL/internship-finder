"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { mockStudent } from "@/lib/mock-data";
import { fetchJobById } from "@/lib/jobs/client";
import { StudentProfile, Internship, Application } from "@/types";
import { loadProfile, loadApplications, upsertApplication } from "@/lib/storage";

/**
 * Semi-auto Apply Agent (Phase 2 scaffold)
 *
 * Real browser automation (Playwright) against third-party career sites
 * often violates ToS and breaks with CAPTCHAs. This agent instead:
 * 1. Prepares tailored materials (resume notes + cover letter)
 * 2. Walks the student through a checklist
 * 3. Opens the official apply URL
 * 4. Marks the application as submitted after confirmation
 *
 * Future: optional Playwright "fill form" for sites that allow it,
 * always with human confirmation before submit.
 */

type Step = "prepare" | "review" | "open" | "confirm" | "done";

function ApplyAgentInner() {
  const searchParams = useSearchParams();
  const internshipId = searchParams.get("internshipId");

  const [profile, setProfile] = useState<StudentProfile>(mockStudent);
  const [internship, setInternship] = useState<Internship | null>(null);
  const [resolving, setResolving] = useState(true);
  const [step, setStep] = useState<Step>("prepare");
  const [coverLetter, setCoverLetter] = useState("");
  const [resumeNotes, setResumeNotes] = useState("");
  const [generating, setGenerating] = useState(false);
  const [checklist, setChecklist] = useState({
    resumeReady: false,
    coverReady: false,
    linksChecked: false,
  });

  useEffect(() => {
    loadProfile(mockStudent).then(setProfile);
    if (!internshipId) {
      setResolving(false);
      return;
    }
    let cancelled = false;
    fetchJobById(internshipId).then((found) => {
      if (!cancelled) {
        if (found) setInternship(found);
        setResolving(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [internshipId]);

  async function prepareMaterials() {
    if (!internship) return;
    setGenerating(true);
    try {
      const res = await fetch("/api/generate-cover-letter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentProfile: profile,
          internship,
          tone: "professional",
        }),
      });
      const data = await res.json();
      if (res.ok) setCoverLetter(data.coverLetter);

      // Simple resume tailoring notes
      const skillOverlap = internship.skills.filter((s) =>
        profile.skills.some(
          (ps) => ps.toLowerCase() === s.toLowerCase()
        )
      );
      setResumeNotes(
        [
          `Emphasize: ${skillOverlap.join(", ") || profile.skills.slice(0, 4).join(", ")}`,
          `Align summary with: ${internship.title} at ${internship.company}`,
          `Mention relevant projects or coursework near the top`,
          profile.resumeFileName
            ? `Current resume file: ${profile.resumeFileName}`
            : "Upload a resume on the Profile page if you have not yet",
        ].join("\n")
      );
      setStep("review");
    } catch {
      setCoverLetter("Could not generate cover letter. Try again.");
    } finally {
      setGenerating(false);
    }
  }

  async function markApplied() {
    if (!internship) return;
    const app: Application = {
      id: `app-${Date.now()}`,
      internshipId: internship.id,
      internshipTitle: internship.title,
      company: internship.company,
      status: "applied",
      appliedAt: new Date().toISOString().slice(0, 10),
      coverLetter: coverLetter || undefined,
      notes: resumeNotes || undefined,
    };
    await upsertApplication(app);
    setStep("done");
  }

  if (resolving) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center text-zinc-500">
        Loading…
      </div>
    );
  }

  if (!internshipId || !internship) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-zinc-600 mb-4">
          Select an internship first, then open the Apply Agent from its detail
          page.
        </p>
        <Link
          href="/internships"
          className="text-indigo-600 font-medium hover:text-indigo-800"
        >
          Browse internships →
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 sm:px-6 py-8">
      <Link
        href={`/internships/${internship.id}`}
        className="text-sm text-indigo-600 hover:text-indigo-800 mb-4 inline-block"
      >
        ← Back to {internship.title}
      </Link>

      <h1 className="text-2xl font-bold text-zinc-900">Apply Agent</h1>
      <p className="text-zinc-600 mt-1">
        {internship.title} · {internship.company}
      </p>

      {/* Progress */}
      <div className="mt-6 flex gap-2 text-xs font-medium">
        {(["prepare", "review", "open", "confirm", "done"] as Step[]).map(
          (s, i) => (
            <span
              key={s}
              className={`rounded-full px-2.5 py-1 ${
                step === s
                  ? "bg-indigo-600 text-white"
                  : i <
                      ["prepare", "review", "open", "confirm", "done"].indexOf(
                        step
                      )
                    ? "bg-indigo-100 text-indigo-700"
                    : "bg-zinc-100 text-zinc-500"
              }`}
            >
              {s}
            </span>
          )
        )}
      </div>

      <div className="mt-8 rounded-xl border border-zinc-200 bg-white p-6 space-y-6">
        {step === "prepare" && (
          <>
            <p className="text-zinc-600 text-sm leading-relaxed">
              The agent will generate a tailored cover letter and resume tips
              from your profile. You stay in control — nothing is submitted
              without your confirmation.
            </p>
            <button
              onClick={prepareMaterials}
              disabled={generating}
              className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {generating ? "Preparing…" : "Prepare application materials"}
            </button>
          </>
        )}

        {step === "review" && (
          <>
            <div>
              <h3 className="font-semibold text-zinc-900">Resume tips</h3>
              <textarea
                value={resumeNotes}
                onChange={(e) => setResumeNotes(e.target.value)}
                rows={4}
                className="mt-2 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900"
              />
            </div>
            <div>
              <h3 className="font-semibold text-zinc-900">Cover letter</h3>
              <textarea
                value={coverLetter}
                onChange={(e) => setCoverLetter(e.target.value)}
                rows={10}
                className="mt-2 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-mono text-zinc-900"
              />
              <button
                onClick={() => navigator.clipboard.writeText(coverLetter)}
                className="mt-2 text-sm text-indigo-600 font-medium"
              >
                Copy cover letter
              </button>
            </div>
            <button
              onClick={() => setStep("open")}
              className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Looks good — continue
            </button>
          </>
        )}

        {step === "open" && (
          <>
            <p className="text-sm text-zinc-600">
              Open the official application page, paste your materials, and
              complete the form. Come back here when you have submitted (or
              decided to pause).
            </p>
            <div className="space-y-2 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={checklist.resumeReady}
                  onChange={(e) =>
                    setChecklist({
                      ...checklist,
                      resumeReady: e.target.checked,
                    })
                  }
                />
                Resume tailored / uploaded
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={checklist.coverReady}
                  onChange={(e) =>
                    setChecklist({
                      ...checklist,
                      coverReady: e.target.checked,
                    })
                  }
                />
                Cover letter copied / attached
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={checklist.linksChecked}
                  onChange={(e) =>
                    setChecklist({
                      ...checklist,
                      linksChecked: e.target.checked,
                    })
                  }
                />
                Portfolio / LinkedIn links checked
              </label>
            </div>
            <div className="flex flex-wrap gap-3">
              <a
                href={internship.applicationUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700"
              >
                Open application page ↗
              </a>
              <button
                onClick={() => setStep("confirm")}
                className="rounded-lg border border-zinc-300 px-5 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
              >
                I submitted / mark applied
              </button>
            </div>
          </>
        )}

        {step === "confirm" && (
          <>
            <p className="text-sm text-zinc-600">
              Confirm that you submitted the application. We will mark it as{" "}
              <strong>Applied</strong> in your tracker and save the cover letter
              notes.
            </p>
            <div className="flex gap-3">
              <button
                onClick={markApplied}
                className="rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-700"
              >
                Yes, mark as applied
              </button>
              <button
                onClick={() => setStep("open")}
                className="rounded-lg border border-zinc-300 px-5 py-2.5 text-sm font-medium text-zinc-700"
              >
                Go back
              </button>
            </div>
          </>
        )}

        {step === "done" && (
          <>
            <p className="text-emerald-700 font-medium">
              Application recorded as Applied.
            </p>
            <p className="text-sm text-zinc-600">
              Track status and notes on the Applications page. Good luck!
            </p>
            <div className="flex gap-3">
              <Link
                href="/applications"
                className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700"
              >
                View applications
              </Link>
              <Link
                href="/internships"
                className="rounded-lg border border-zinc-300 px-5 py-2.5 text-sm font-medium text-zinc-700"
              >
                Find more roles
              </Link>
            </div>
          </>
        )}
      </div>

      <p className="mt-6 text-xs text-zinc-400 leading-relaxed">
        Why not full auto-submit? Most career sites prohibit automated
        applications, use CAPTCHAs, and ban accounts. This agent optimizes what
        you control (materials + tracking) while keeping you in the loop for
        the actual submit step.
      </p>
      <div className="mt-4 rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-xs text-zinc-600">
        <strong className="text-zinc-800">Optional local fill helper:</strong>{" "}
        Generate a field map via <code className="bg-white px-1 rounded">POST /api/form-fill</code>,
        save it as JSON, then run{" "}
        <code className="bg-white px-1 rounded">node scripts/playwright-fill-helper.mjs --url &lt;applyUrl&gt; --map fill-map.json</code>.
        It fills inputs only and never clicks Submit.
      </div>
    </div>
  );
}

export default function ApplyAgentPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-2xl px-4 py-16 text-center text-zinc-500">
          Loading agent…
        </div>
      }
    >
      <ApplyAgentInner />
    </Suspense>
  );
}
