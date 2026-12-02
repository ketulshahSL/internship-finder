"use client";

import { useEffect, useState, useMemo } from "react";
import { mockStudent, mockInternships } from "@/lib/mock-data";
import { rankInternships } from "@/lib/matching";
import { RankedInternship, StudentProfile, Application, Internship } from "@/types";
import InternshipCard from "@/components/InternshipCard";
import { loadProfile, loadApplications, upsertApplication } from "@/lib/storage";
import {
  groupJobsByLocationBucket,
  BUCKET_LABELS,
} from "@/lib/location-filter";
import {
  detectMajorFamily,
  isFamilyJob,
} from "@/lib/major-families";
import { useAuth } from "@/components/auth/AuthProvider";

export default function InternshipsPage() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<StudentProfile>(mockStudent);
  const [applications, setApplications] = useState<Application[]>([]);
  const [jobs, setJobs] = useState<Internship[]>(mockInternships);
  const [sources, setSources] = useState<string[]>(["Demo"]);
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [search, setSearch] = useState("");
  const [remoteOnly, setRemoteOnly] = useState(false);
  const [minScore, setMinScore] = useState(0);
  const [useLive, setUseLive] = useState(true);
  const [internOnly, setInternOnly] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);

  useEffect(() => {
    loadProfile(mockStudent).then(setProfile);
    loadApplications([]).then(setApplications);
  }, []);

  // Target-company boards are checked only for signed-in accounts:
  // the company list lives on the account's profile.
  const targetCompanies = user ? (profile.targetCompanies ?? []) : [];
  const companiesKey = targetCompanies.join(",");
  // The major and first preferred location personalize the feed:
  // the major family's employer boards plus the Adzuna/JSearch
  // aggregators (key-gated server-side).
  const majorKey = user ? profile.major : "";
  const whereKey = user ? (profile.preferredLocations[0] ?? "") : "";

  useEffect(() => {
    let cancelled = false;
    setLoadingJobs(true);
    const qs = useLive ? "live=1" : "live=0";
    const params = new URLSearchParams(qs);
    if (companiesKey) params.set("companies", companiesKey);
    if (user) {
      params.set("major", majorKey);
      if (whereKey) params.set("where", whereKey);
    }
    fetch(`/api/jobs?${params.toString()}`)
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        setJobs(data.jobs || mockInternships);
        setSources(data.sources || ["Demo"]);
      })
      .catch(() => {
        if (!cancelled) {
          setJobs(mockInternships);
          setSources(["Demo (offline)"]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingJobs(false);
      });
    return () => {
      cancelled = true;
    };
  }, [useLive, companiesKey, majorKey, whereKey, user]);

  const ranked = useMemo(() => {
    return rankInternships(jobs, profile);
  }, [jobs, profile]);

  const savedIds = new Set(applications.map((a) => a.internshipId));

  const filtered = useMemo(() => {
    return ranked.filter((i) => {
      if (savedOnly && !savedIds.has(i.id)) return false;
      if (remoteOnly && !i.remote) return false;
      if (internOnly && i.employmentKind !== "intern" && i.employmentKind !== "co-op") return false;
      if (i.matchScore < minScore) return false;
      if (search) {
        const q = search.toLowerCase();
        return (
          i.title.toLowerCase().includes(q) ||
          i.company.toLowerCase().includes(q) ||
          i.location.toLowerCase().includes(q) ||
          i.skills.some((s) => s.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [ranked, search, remoteOnly, internOnly, minScore, savedOnly, applications]);

  // Near you first, then remote, then other states, then worldwide.
  const grouped = useMemo(() => {
    return groupJobsByLocationBucket(filtered, profile.preferredLocations);
  }, [filtered, profile]);

  // "For your major" rail: the best-matching roles for the student's
  // declared major, pulled up above the location buckets. Hidden
  // under "Saved only" (that view is for saved roles, not discovery).
  const majorFamily = useMemo(
    () => (user && profile.major ? detectMajorFamily(profile.major) : null),
    [user, profile.major]
  );
  const majorJobs = useMemo(() => {
    if (!majorFamily || savedOnly) return [];
    return filtered
      .filter((j) => isFamilyJob(majorFamily, j.title, j.description))
      .slice(0, 6);
  }, [filtered, majorFamily, savedOnly]);

  async function handleSave(id: string) {
    if (savedIds.has(id)) return;
    const internship = jobs.find((i) => i.id === id);
    if (!internship) return;
    const newApp: Application = {
      id: `app-${Date.now()}`,
      internshipId: id,
      internshipTitle: internship.title,
      company: internship.company,
      status: "saved",
    };
    const saved = await upsertApplication(newApp);
    // Store the row upsertApplication actually kept: saving a job
    // that's already saved collapses to one row, so keep that row's
    // id in state or a later Remove would target a stale id.
    setApplications((prev) => [
      ...prev.filter((a) => a.internshipId !== id),
      saved,
    ]);
  }

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-zinc-900">Find Internships</h1>
        <p className="text-zinc-600 mt-1">
          Ranked by match to your profile · {filtered.length} results
          {!loadingJobs && sources.length > 0 && (
            <span className="text-zinc-400">
              {" "}
              · sources: {sources.join(", ")}
            </span>
          )}
          {loadingJobs && <span className="text-zinc-400"> · loading…</span>}
        </p>
        {profile.preferredLocations.length === 0 && !loadingJobs && (
          <p className="text-xs text-amber-700 mt-1">
            Add preferred locations on your Profile to see jobs near you
            first.
          </p>
        )}
        {targetCompanies.length > 0 && !loadingJobs && (
          <p className="text-xs text-zinc-500 mt-1">
            Also checking the job boards of: {targetCompanies.join(", ")}
          </p>
        )}
      </div>

      <div className="mb-6 flex flex-col sm:flex-row gap-3 flex-wrap">
        <input
          type="search"
          placeholder="Search title, company, skill..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="flex-1 min-w-[200px] rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <label className="inline-flex items-center gap-2 text-sm text-zinc-700 whitespace-nowrap">
          <input
            type="checkbox"
            checked={remoteOnly}
            onChange={(e) => setRemoteOnly(e.target.checked)}
            className="rounded border-zinc-300"
          />
          Remote only
        </label>
        <label className="inline-flex items-center gap-2 text-sm text-zinc-700 whitespace-nowrap">
          <input
            type="checkbox"
            checked={useLive}
            onChange={(e) => setUseLive(e.target.checked)}
            className="rounded border-zinc-300"
          />
          Live feeds
        </label>
        <label className="inline-flex items-center gap-2 text-sm text-zinc-700 whitespace-nowrap">
          <input
            type="checkbox"
            checked={internOnly}
            onChange={(e) => setInternOnly(e.target.checked)}
            className="rounded border-zinc-300"
          />
          Intern / co-op only
        </label>
        <label className="inline-flex items-center gap-2 text-sm text-zinc-700 whitespace-nowrap">
          <input
            type="checkbox"
            checked={savedOnly}
            onChange={(e) => setSavedOnly(e.target.checked)}
            className="rounded border-zinc-300"
          />
          Saved only
        </label>
        <select
          value={minScore}
          onChange={(e) => setMinScore(Number(e.target.value))}
          className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value={0}>Any match score</option>
          <option value={50}>50%+ match</option>
          <option value={70}>70%+ match</option>
          <option value={80}>80%+ match</option>
        </select>
      </div>

      {majorJobs.length > 0 && (
        <div className="mb-10">
          <h2 className="text-lg font-semibold text-zinc-900 mb-4">
            For your major · {profile.major}{" "}
            <span className="text-sm font-normal text-zinc-500">
              ({majorJobs.length})
            </span>
          </h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {majorJobs.map((internship: RankedInternship) => (
              <InternshipCard
                key={internship.id}
                internship={internship}
                onSave={handleSave}
                isSaved={savedIds.has(internship.id)}
              />
            ))}
          </div>
        </div>
      )}

      {grouped.map((group) => (
        <div key={group.bucket} className="mb-10">
          <h2 className="text-lg font-semibold text-zinc-900 mb-4">
            {group.bucket === "near" && profile.preferredLocations[0]
              ? `Near you · ${profile.preferredLocations[0]}`
              : BUCKET_LABELS[group.bucket]}{" "}
            <span className="text-sm font-normal text-zinc-500">
              ({group.jobs.length})
            </span>
          </h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {group.jobs.map((internship: RankedInternship) => (
              <InternshipCard
                key={internship.id}
                internship={internship}
                onSave={handleSave}
                isSaved={savedIds.has(internship.id)}
              />
            ))}
          </div>
        </div>
      ))}

      {(sources.includes("Adzuna") || sources.includes("JSearch")) && (
        <p className="text-center text-xs text-zinc-400 pb-4">
          Additional listings via{" "}
          {sources.includes("Adzuna") && (
            <a
              href="https://www.adzuna.com"
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              Adzuna
            </a>
          )}
          {sources.includes("Adzuna") && sources.includes("JSearch") && " and "}
          {sources.includes("JSearch") &&
            "JSearch (Indeed · LinkedIn · ZipRecruiter · Glassdoor)"}
        </p>
      )}

      {!loadingJobs && filtered.length === 0 && (
        <div className="text-center py-16 text-zinc-500">
          {savedOnly
            ? "No saved jobs yet — save jobs from the list to see them here."
            : "No internships match your current filters."}
        </div>
      )}
    </div>
  );
}
