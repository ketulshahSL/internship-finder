"use client";

import { useEffect, useState, Suspense } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { mockStudent } from "@/lib/mock-data";
import { fetchJobById } from "@/lib/jobs/client";
import { rankInternships } from "@/lib/matching";
import { RankedInternship, StudentProfile, Application } from "@/types";
import { loadProfile, loadApplications, upsertApplication } from "@/lib/storage";

function InternshipDetailInner() {
  const params = useParams();
  const id = params.id as string;

  const [profile, setProfile] = useState<StudentProfile>(mockStudent);
  const [internship, setInternship] = useState<RankedInternship | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [coverLetter, setCoverLetter] = useState("");
  const [generating, setGenerating] = useState(false);
  const [genSource, setGenSource] = useState<string | null>(null);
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
      const found = await fetchJobById(id);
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
    };
    await upsertApplication(newApp);
    setApplications((prev) => [...prev, newApp]);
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
            className="rounded-lg border border-zinc-300 px-3 py-2 text-sm"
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
              className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              onClick={() => navigator.clipboard.writeText(coverLetter)}
              className="mt-2 text-sm text-indigo-600 hover:text-indigo-800 font-medium"
            >
              Copy to clipboard
            </button>
          </div>
        )}
      </div>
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
