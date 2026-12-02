"use client";

import { useEffect, useState, Suspense } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { mockStudent } from "@/lib/mock-data";
import { fetchJobById } from "@/lib/jobs/client";
import { rankInternships } from "@/lib/matching";
import { RankedInternship, StudentProfile, Application } from "@/types";
import { loadProfile, loadApplications, upsertApplication } from "@/lib/storage";
import { useAuth } from "@/components/auth/AuthProvider";
import {
  buildDocxBlob,
  buildPdfBlob,
  downloadBlob,
} from "@/lib/download-documents";

function InternshipDetailInner() {
  const params = useParams();
  const id = params.id as string;
  const { user } = useAuth();

  const [profile, setProfile] = useState<StudentProfile>(mockStudent);
  const [internship, setInternship] = useState<RankedInternship | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [coverLetter, setCoverLetter] = useState("");
  const [generating, setGenerating] = useState(false);
  const [genSource, setGenSource] = useState<string | null>(null);
  const [tailoredResume, setTailoredResume] = useState("");
  const [generatingResume, setGeneratingResume] = useState(false);
  const [busyDownload, setBusyDownload] = useState<string | null>(null);
  const [resumeSource, setResumeSource] = useState<string | null>(null);
  const [applications, setApplications] = useState<Application[]>([]);
  const [tone, setTone] = useState<"professional" | "enthusiastic" | "concise">(
    "professional"
  );

  useEffect(() => {
    loadProfile(mockStudent).then(setProfile);
    loadApplications([]).then(setApplications);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoaded(false);
      const found = await fetchJobById(
        id,
        user
          ? {
              major: profile.major,
              where: profile.preferredLocations?.[0] ?? "",
            }
          : undefined
      );
      if (!cancelled) {
        setInternship(found ? rankInternships([found], profile)[0] : null);
        setLoaded(true);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [id, profile]);

  async function handleSave() {
    if (!internship || applications.some((a) => a.internshipId === id)) return;
    const newApp: Application = {
      id: `app-${Date.now()}`,
      internshipId: id,
      internshipTitle: internship.title,
      company: internship.company,
      status: "saved",
      // Materials generated here are kept with this application, so
      // the student (and the system) always knows exactly what was
      // prepared for this role.
      coverLetter: coverLetter || undefined,
      tailoredResume: tailoredResume || undefined,
    };
    const saved = await upsertApplication(newApp);
    // Store the row upsertApplication actually kept (see Find page).
    setApplications((prev) => [
      ...prev.filter((a) => a.internshipId !== id),
      saved,
    ]);
  }

  function downloadText(filename: string, text: string) {
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function fileSlug(): string {
    if (!internship) return "application";
    return `${internship.company}-${internship.title}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  async function downloadDocument(
    kind: "cover" | "resume",
    format: "pdf" | "docx"
  ) {
    const text = kind === "cover" ? coverLetter : tailoredResume;
    if (!text) return;
    const key = `${kind}-${format}`;
    setBusyDownload(key);
    try {
      const blob =
        format === "pdf"
          ? await buildPdfBlob(text)
          : await buildDocxBlob(text);
      const base =
        kind === "cover"
          ? `cover-letter-${fileSlug()}`
          : `resume-${fileSlug()}`;
      downloadBlob(blob, `${base}.${format}`);
    } finally {
      setBusyDownload(null);
    }
  }

  async function generateCoverLetter() {
    if (!internship) return;
    setGenerating(true);
    setGenSource(null);

    try {
      const res = await fetch("/api/generate-cover-letter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentProfile: profile,
          internship,
          tone,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Generation failed");
      setCoverLetter(data.coverLetter);
      setGenSource(data.source === "llm" ? `AI (${data.model})` : "Template");
    } catch (e) {
      setCoverLetter(
        e instanceof Error ? `Error: ${e.message}` : "Failed to generate"
      );
    } finally {
      setGenerating(false);
    }
  }

  async function generateTailoredResume() {
    if (!internship) return;
    setGeneratingResume(true);
    setResumeSource(null);

    try {
      const res = await fetch("/api/tailor-resume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentProfile: profile,
          internship,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Generation failed");
      setTailoredResume(data.tailoredResume);
      setResumeSource(data.source === "llm" ? `AI (${data.model})` : "Template");
    } catch (e) {
      setTailoredResume(
        e instanceof Error ? `Error: ${e.message}` : "Failed to generate"
      );
    } finally {
      setGeneratingResume(false);
    }
  }

  if (!loaded) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center text-zinc-500">
        Loading internship…
      </div>
    );
  }

  if (!internship) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center text-zinc-500">
        Internship not found.{" "}
        <Link href="/internships" className="text-indigo-600">
          Back to list
        </Link>
      </div>
    );
  }

  const isSaved = applications.some((a) => a.internshipId === id);

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-8">
      <Link
        href="/internships"
        className="text-sm text-indigo-600 hover:text-indigo-800 mb-4 inline-block"
      >
        ← Back to internships
      </Link>

      <div className="rounded-xl border border-zinc-200 bg-white p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-zinc-900">
              {internship.title}
            </h1>
            <p className="text-lg text-zinc-600 mt-1">
              {internship.company} · {internship.location}
            </p>
          </div>
          <span
            className={`shrink-0 inline-flex items-center rounded-full px-3 py-1 text-sm font-medium ${
              internship.matchScore >= 80
                ? "bg-emerald-100 text-emerald-800"
                : internship.matchScore >= 60
                  ? "bg-amber-100 text-amber-800"
                  : "bg-zinc-100 text-zinc-700"
            }`}
          >
            {internship.matchScore}% match
          </span>
        </div>

        <div className="mt-4 flex flex-wrap gap-2 text-sm text-zinc-600">
          <span className="rounded-md bg-zinc-100 px-2 py-1">{internship.type}</span>
          <span className="rounded-md bg-zinc-100 px-2 py-1">
            {internship.duration}
          </span>
          {internship.remote && (
            <span className="rounded-md bg-indigo-50 text-indigo-700 px-2 py-1">
              Remote OK
            </span>
          )}
          {internship.salary && (
            <span className="rounded-md bg-zinc-100 px-2 py-1">
              {internship.salary}
            </span>
          )}
        </div>

        <div className="mt-6">
          <h2 className="font-semibold text-zinc-900">Why it matches you</h2>
          <ul className="mt-2 space-y-1">
            {internship.matchReasons.map((r, i) => (
              <li key={i} className="text-sm text-zinc-600 flex gap-2">
                <span className="text-emerald-500">✓</span> {r}
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-6">
          <h2 className="font-semibold text-zinc-900">Description</h2>
          <p className="mt-2 text-zinc-600 leading-relaxed">
            {internship.description}
          </p>
        </div>

        <div className="mt-6">
          <h2 className="font-semibold text-zinc-900">Requirements</h2>
          <ul className="mt-2 list-disc list-inside text-zinc-600 space-y-1">
            {internship.requirements.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </div>

        <div className="mt-6">
          <h2 className="font-semibold text-zinc-900">Skills</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {internship.skills.map((s) => (
              <span
                key={s}
                className="rounded-md bg-zinc-100 px-2.5 py-1 text-sm text-zinc-700"
              >
                {s}
              </span>
            ))}
          </div>
        </div>

        <div className="mt-8 flex flex-wrap gap-3">
          <a
            href={internship.applicationUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Apply on company site
          </a>
          <Link
            href={`/apply-agent?internshipId=${internship.id}`}
            className="inline-flex items-center rounded-lg border border-indigo-200 bg-indigo-50 px-5 py-2.5 text-sm font-medium text-indigo-700 hover:bg-indigo-100"
          >
            Open Apply Agent
          </Link>
          <Link
            href={`/practice?job=${internship.id}`}
            className="inline-flex items-center rounded-lg border border-zinc-300 px-5 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
          >
            Practice interview
          </Link>
          <button
            onClick={handleSave}
            disabled={isSaved}
            className={`inline-flex items-center rounded-lg border px-5 py-2.5 text-sm font-medium ${
              isSaved
                ? "border-indigo-200 bg-indigo-50 text-indigo-700 cursor-default"
                : "border-zinc-300 text-zinc-700 hover:bg-zinc-50"
            }`}
          >
            {isSaved ? "Saved" : "Save for later"}
          </button>
        </div>
      </div>

      {user ? (
        <>
      <div className="mt-8 rounded-xl border border-zinc-200 bg-white p-6 sm:p-8">
        <h2 className="text-lg font-semibold text-zinc-900">
          Generate tailored cover letter
        </h2>
        <p className="text-sm text-zinc-600 mt-1">
          Uses your profile + this role. Set OPENAI_API_KEY for AI-written
          letters; otherwise a smart template is used.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <select
            value={tone}
            onChange={(e) =>
              setTone(
                e.target.value as "professional" | "enthusiastic" | "concise"
              )
            }
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900"
          >
            <option value="professional">Professional</option>
            <option value="enthusiastic">Enthusiastic</option>
            <option value="concise">Concise</option>
          </select>
          <button
            onClick={generateCoverLetter}
            disabled={generating}
            className="inline-flex items-center rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-60"
          >
            {generating ? "Generating…" : "Generate cover letter"}
          </button>
          {genSource && (
            <span className="text-xs text-zinc-500">Source: {genSource}</span>
          )}
        </div>

        {coverLetter && (
          <div className="mt-4">
            <textarea
              value={coverLetter}
              onChange={(e) => setCoverLetter(e.target.value)}
              rows={14}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-mono text-zinc-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <div className="mt-2 flex flex-wrap gap-4">
              <button
                onClick={() => navigator.clipboard.writeText(coverLetter)}
                className="text-sm text-indigo-600 hover:text-indigo-800 font-medium"
              >
                Copy to clipboard
              </button>
              <button
                onClick={() =>
                  downloadText(`cover-letter-${fileSlug()}.txt`, coverLetter)
                }
                className="text-sm text-indigo-600 hover:text-indigo-800 font-medium"
              >
                Download TXT
              </button>
              <button
                onClick={() => downloadDocument("cover", "pdf")}
                disabled={busyDownload === "cover-pdf"}
                className="text-sm text-indigo-600 hover:text-indigo-800 font-medium disabled:opacity-60"
              >
                {busyDownload === "cover-pdf" ? "Preparing…" : "Download PDF"}
              </button>
              <button
                onClick={() => downloadDocument("cover", "docx")}
                disabled={busyDownload === "cover-docx"}
                className="text-sm text-indigo-600 hover:text-indigo-800 font-medium disabled:opacity-60"
              >
                {busyDownload === "cover-docx" ? "Preparing…" : "Download Word"}
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="mt-8 rounded-xl border border-zinc-200 bg-white p-6 sm:p-8">
        <h2 className="text-lg font-semibold text-zinc-900">
          Generate tailored resume
        </h2>
        <p className="text-sm text-zinc-600 mt-1">
          Reorders and emphasizes your real experience and skills for this
          role. Nothing is invented — every job, date, and skill comes
          from your profile and uploaded resume. Review it before sending,
          and saving the job keeps this version with your application.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            onClick={generateTailoredResume}
            disabled={generatingResume}
            className="inline-flex items-center rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-60"
          >
            {generatingResume ? "Generating…" : "Generate tailored resume"}
          </button>
          {resumeSource && (
            <span className="text-xs text-zinc-500">Source: {resumeSource}</span>
          )}
        </div>

        {tailoredResume && (
          <div className="mt-4">
            <textarea
              value={tailoredResume}
              onChange={(e) => setTailoredResume(e.target.value)}
              rows={18}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-mono text-zinc-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <div className="mt-2 flex flex-wrap gap-4">
              <button
                onClick={() => navigator.clipboard.writeText(tailoredResume)}
                className="text-sm text-indigo-600 hover:text-indigo-800 font-medium"
              >
                Copy to clipboard
              </button>
              <button
                onClick={() =>
                  downloadText(`resume-${fileSlug()}.txt`, tailoredResume)
                }
                className="text-sm text-indigo-600 hover:text-indigo-800 font-medium"
              >
                Download TXT
              </button>
              <button
                onClick={() => downloadDocument("resume", "pdf")}
                disabled={busyDownload === "resume-pdf"}
                className="text-sm text-indigo-600 hover:text-indigo-800 font-medium disabled:opacity-60"
              >
                {busyDownload === "resume-pdf" ? "Preparing…" : "Download PDF"}
              </button>
              <button
                onClick={() => downloadDocument("resume", "docx")}
                disabled={busyDownload === "resume-docx"}
                className="text-sm text-indigo-600 hover:text-indigo-800 font-medium disabled:opacity-60"
              >
                {busyDownload === "resume-docx" ? "Preparing…" : "Download Word"}
              </button>
            </div>
          </div>
        )}
      </div>
        </>
      ) : (
        <div className="mt-8 rounded-xl border border-amber-300 bg-amber-50 p-6">
          <h2 className="text-lg font-semibold text-amber-900">
            Sign in to create application materials
          </h2>
          <p className="text-sm text-amber-800 mt-1">
            A tailored cover letter and resume need your account — we keep
            them saved with each job you apply to, so you always know
            exactly what was sent where.{" "}
            <Link href="/auth" className="font-medium underline">
              Sign in or create a free account
            </Link>
            .
          </p>
        </div>
      )}
    </div>
  );
}


export default function InternshipDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-3xl px-4 py-16 text-center text-zinc-500">
          Loading internship…
        </div>
      }
    >
      <InternshipDetailInner />
    </Suspense>
  );
}
