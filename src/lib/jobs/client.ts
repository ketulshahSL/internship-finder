import { mockInternships } from "@/lib/mock-data";
import type { Internship } from "@/types";

/**
 * Fetch jobs from /api/jobs (live Remotive + Greenhouse, plus the
 * named companies' own boards when `companies` is given, plus the
 * major family's boards and the Adzuna/JSearch aggregators when
 * `major` is given for a signed-in student).
 * Falls back to the bundled demo jobs on any failure, so pages
 * always render something instead of crashing.
 */
export async function fetchJobs(options?: {
  companies?: string[];
  major?: string;
  where?: string;
}): Promise<{
  jobs: Internship[];
  sources: string[];
}> {
  try {
    const params = new URLSearchParams({ live: "1" });
    const companies = (options?.companies ?? [])
      .map((c) => c.trim())
      .filter(Boolean)
      .slice(0, 5);
    if (companies.length > 0) params.set("companies", companies.join(","));
    if (options?.major !== undefined) params.set("major", options.major);
    if (options?.where) params.set("where", options.where);
    const res = await fetch(`/api/jobs?${params.toString()}`, {
      cache: "no-store",
    });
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
  id: string,
  options?: { major?: string; where?: string }
): Promise<Internship | undefined> {
  const { jobs } = await fetchJobs(options);
  return (
    jobs.find((j) => j.id === id) ?? mockInternships.find((j) => j.id === id)
  );
}
