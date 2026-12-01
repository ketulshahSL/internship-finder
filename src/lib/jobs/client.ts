import { mockInternships } from "@/lib/mock-data";
import type { Internship } from "@/types";

/**
 * Fetch jobs from /api/jobs (live Remotive + Greenhouse).
 * Falls back to the bundled demo jobs on any failure, so pages
 * always render something instead of crashing.
 */
export async function fetchJobs(): Promise<{
  jobs: Internship[];
  sources: string[];
}> {
  try {
    const res = await fetch("/api/jobs?live=1", { cache: "no-store" });
    if (!res.ok) throw new Error(`jobs API ${res.status}`);
    const data = await res.json();
    const jobs = (data.jobs || []) as Internship[];
    if (jobs.length === 0) throw new Error("empty jobs response");
    return { jobs, sources: (data.sources || ["Demo"]) as string[] };
  } catch {
    return { jobs: mockInternships, sources: ["Demo (offline)"] };
  }
}

export async function fetchJobById(
  id: string
): Promise<Internship | undefined> {
  const { jobs } = await fetchJobs();
  return (
    jobs.find((j) => j.id === id) ?? mockInternships.find((j) => j.id === id)
  );
}
