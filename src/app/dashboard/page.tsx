"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { mockStudent, mockApplications } from "@/lib/mock-data";
import { fetchJobs } from "@/lib/jobs/client";
import { loadProfile, loadApplications, upsertApplication } from "@/lib/storage";
import { rankInternships } from "@/lib/matching";
import { groupJobsByLocationBucket } from "@/lib/location-filter";
import { useAuth } from "@/components/auth/AuthProvider";
import {
  RankedInternship,
  Application,
  StudentProfile,
  Internship,
} from "@/types";
import InternshipCard from "@/components/InternshipCard";

export default function DashboardPage() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<StudentProfile>(mockStudent);
  const [jobs, setJobs] = useState<Internship[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [ranked, setRanked] = useState<RankedInternship[]>([]);
  const [applications, setApplications] = useState<Application[]>(mockApplications);

  useEffect(() => {
    loadProfile(mockStudent).then(setProfile);
    loadApplications(mockApplications).then(setApplications);
    let cancelled = false;
    fetchJobs({
      companies: user ? (profile.targetCompanies ?? []) : [],
      ...(user
        ? {
            major: profile.major,
            where: profile.preferredLocations?.[0] ?? "",
          }
        : {}),
    }).then(({ jobs: liveJobs }) => {
      if (!cancelled) {
        setJobs(liveJobs);
        setLoadingJobs(false);
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    user,
    profile.targetCompanies?.join(","),
    profile.major,
    profile.preferredLocations?.[0],
  ]);

  useEffect(() => {
    const rankedList = rankInternships(jobs, profile);
    // Same near → remote → other states → worldwide order as Find,
    // so the closest roles surface first here too.
    const ordered = groupJobsByLocationBucket(
      rankedList,
      profile.preferredLocations
    ).flatMap((g) => g.jobs);
    setRanked(ordered.slice(0, 4)); // top 4 for dashboard
  }, [jobs, profile]);

  const savedIds = new Set(applications.map((a) => a.internshipId));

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
    await upsertApplication(newApp);
    setApplications((prev) => [...prev, newApp]);
  }

  const stats = {
    saved: applications.filter((a) => a.status === "saved").length,
    applied: applications.filter((a) => a.status === "applied").length,
    interview: applications.filter((a) => a.status === "interview").length,
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-zinc-900">
          Welcome back, {profile.name.split(" ")[0]}
        </h1>
        <p className="text-zinc-600 mt-1">
          {profile.major}
          {profile.graduationYear
            ? ` · Class of ${profile.graduationYear}`
            : ""} ·{" "}
          {profile.university}
        </p>
      </div>

      {/* Stats — each one opens My Applications, the only place
          that lists just the jobs the student saved/applied to.
          (The "Top matches" below are recommendations, not the
          saved list — tapping Saved and staying on this page was
          reading as "saved jobs show unsaved jobs.") */}
      <div className="grid grid-cols-3 gap-4 mb-10">
        <Link
          href="/applications"
          className="rounded-xl border border-zinc-200 bg-white p-4 text-center hover:border-indigo-300"
        >
          <div className="text-2xl font-bold text-zinc-900">{stats.saved}</div>
          <div className="text-sm text-zinc-500">Saved</div>
        </Link>
        <Link
          href="/applications"
          className="rounded-xl border border-zinc-200 bg-white p-4 text-center hover:border-indigo-300"
        >
          <div className="text-2xl font-bold text-indigo-600">{stats.applied}</div>
          <div className="text-sm text-zinc-500">Applied</div>
        </Link>
        <Link
          href="/applications"
          className="rounded-xl border border-zinc-200 bg-white p-4 text-center hover:border-indigo-300"
        >
          <div className="text-2xl font-bold text-emerald-600">
            {stats.interview}
          </div>
          <div className="text-sm text-zinc-500">Interviews</div>
        </Link>
      </div>

      {/* Top matches */}
      <div className="mb-6 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-zinc-900">
          Top matches for you
        </h2>
        <Link
          href="/internships"
          className="text-sm font-medium text-indigo-600 hover:text-indigo-800"
        >
          View all →
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {ranked.map((internship) => (
          <InternshipCard
            key={internship.id}
            internship={internship}
            onSave={handleSave}
            isSaved={savedIds.has(internship.id)}
          />
        ))}
      </div>

      {loadingJobs && (
        <p className="text-zinc-500 text-center py-12">Loading matches…</p>
      )}

      {!loadingJobs && ranked.length === 0 && (
        <p className="text-zinc-500 text-center py-12">
          Complete your profile to see personalized matches.
        </p>
      )}
    </div>
  );
}
