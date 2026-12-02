import { EmploymentKind, Internship } from "@/types";
import { JOB_SKILLS, matchKnownSkills } from "@/lib/skills";

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

function extractSkills(text: string): string[] {
  // Tool/technical tags only (no generic soft skills): match scores
  // are skill-overlap ratios, so ubiquitous terms would flatten them.
  return matchKnownSkills(text, JOB_SKILLS);
}

export function classifyEmployment(
  title: string,
  description: string
): EmploymentKind {
  const t = `${title} ${description}`.toLowerCase();
  if (t.includes("intern") || t.includes("internship") || /\bintern\b/.test(t)) {
    return "intern";
  }
  if (t.includes("co-op") || t.includes("coop") || t.includes("co op")) {
    return "co-op";
  }
  if (
    t.includes("contract") ||
    t.includes("freelance") ||
    t.includes("temporary")
  ) {
    return "contract";
  }
  return "full-time";
}

function toType(kind: EmploymentKind): Internship["type"] {
  if (kind === "intern") return "internship";
  if (kind === "co-op") return "co-op";
  return "full-time";
}

function relevanceBoost(title: string, description: string): number {
  const t = `${title} ${description}`.toLowerCase();
  let score = 0;
  if (t.includes("intern")) score += 50;
  if (t.includes("co-op") || t.includes("coop")) score += 40;
  if (t.includes("new grad") || t.includes("early career")) score += 30;
  if (t.includes("junior") || t.includes("entry")) score += 20;
  if (t.includes("student") || t.includes("university")) score += 15;
  if (
    t.includes("software") ||
    t.includes("engineer") ||
    t.includes("developer")
  )
    score += 5;
  return score;
}

const FETCH_HEADERS = {
  Accept: "application/json",
  "User-Agent": "InternshipFinder/1.0 (student-project; vercel)",
};

export type LiveFetchDebug = {
  remotiveStatus?: number;
  remotiveCount?: number;
  remotiveError?: string;
  greenhouseOk?: number;
  greenhouseFail?: number;
  greenhouseCount?: number;
  greenhouseErrors?: string[];
  targetOk?: number;
  targetFail?: number;
  targetCount?: number;
  targetErrors?: string[];
};

export async function fetchRemotive(
  limit = 50
): Promise<{ jobs: Internship[]; debug: Partial<LiveFetchDebug> }> {
  const debug: Partial<LiveFetchDebug> = {};
  try {
    const url = new URL("https://remotive.com/api/remote-jobs");
    url.searchParams.set("category", "software-dev");
    url.searchParams.set("limit", String(limit));

    const res = await fetch(url.toString(), {
      cache: "no-store",
      headers: FETCH_HEADERS,
      signal: AbortSignal.timeout(15000),
    });
    debug.remotiveStatus = res.status;
    if (!res.ok) {
      debug.remotiveError = `HTTP ${res.status}`;
      return { jobs: [], debug };
    }

    const data = await res.json();
    const raw = (data.jobs || []) as Array<{
      id: number;
      url: string;
      title: string;
      company_name: string;
      candidate_required_location?: string;
      description?: string;
      publication_date?: string;
      salary?: string;
      job_type?: string;
      tags?: string[];
    }>;
    debug.remotiveCount = raw.length;

    const jobs = raw.map((j) => {
      const desc = stripHtml(j.description || "").slice(0, 1200);
      const kind = classifyEmployment(j.title, desc);
      const skills = [
        ...(j.tags || []).slice(0, 8),
        ...extractSkills(desc),
      ].filter((v, i, a) => a.indexOf(v) === i);

      return {
        id: `remotive-${j.id}`,
        title: j.title,
        company: j.company_name,
        location: j.candidate_required_location || "Remote",
        remote: true,
        type: toType(kind),
        employmentKind: kind,
        duration: j.job_type || "Varies",
        description: desc || j.title,
        requirements: [],
        skills: skills.slice(0, 10),
        industry: "Technology",
        applicationUrl: j.url,
        postedDate: (j.publication_date || "").slice(0, 10),
        salary: j.salary || undefined,
        source: "remotive" as const,
      };
    });

    return { jobs, debug };
  } catch (e) {
    debug.remotiveError = e instanceof Error ? e.message : String(e);
    console.error("Remotive fetch failed:", e);
    return { jobs: [], debug };
  }
}

const GREENHOUSE_BOARDS = [
  "stripe",
  "airbnb",
  "figma",
  "discord",
  "cloudflare",
  "databricks",
  "robinhood",
  "dropbox",
];

export async function fetchGreenhouseJobs(): Promise<{
  jobs: Internship[];
  debug: Partial<LiveFetchDebug>;
}> {
  const results: Internship[] = [];
  const debug: Partial<LiveFetchDebug> = {
    greenhouseOk: 0,
    greenhouseFail: 0,
    greenhouseErrors: [],
  };

  await Promise.all(
    GREENHOUSE_BOARDS.map(async (board) => {
      try {
        const res = await fetch(
          `https://boards-api.greenhouse.io/v1/boards/${board}/jobs`,
          {
            cache: "no-store",
            headers: FETCH_HEADERS,
            signal: AbortSignal.timeout(15000),
          }
        );
        if (!res.ok) {
          debug.greenhouseFail = (debug.greenhouseFail || 0) + 1;
          debug.greenhouseErrors?.push(`${board}: HTTP ${res.status}`);
          return;
        }
        const data = await res.json();
        const jobs = (data.jobs || []) as Array<{
          id: number;
          title: string;
          absolute_url: string;
          location?: { name?: string };
          updated_at?: string;
          first_published?: string;
        }>;

        debug.greenhouseOk = (debug.greenhouseOk || 0) + 1;

        for (const j of jobs) {
          const kind = classifyEmployment(j.title, "");
          const loc = j.location?.name || "See posting";
          const remote = /remote/i.test(loc) || /remote/i.test(j.title);

          results.push({
            id: `gh-${board}-${j.id}`,
            title: j.title,
            company: board.charAt(0).toUpperCase() + board.slice(1),
            location: loc,
            remote,
            type: toType(kind),
            employmentKind: kind,
            duration: "See posting",
            description: `${j.title} at ${board}`,
            requirements: [],
            skills: extractSkills(j.title).slice(0, 10),
            industry: "Technology",
            applicationUrl: j.absolute_url,
            postedDate: (j.first_published || j.updated_at || "").slice(0, 10),
            source: "greenhouse",
          });
        }
      } catch (e) {
        debug.greenhouseFail = (debug.greenhouseFail || 0) + 1;
        debug.greenhouseErrors?.push(
          `${board}: ${e instanceof Error ? e.message : String(e)}`
        );
        console.error(`Greenhouse ${board} failed:`, e);
      }
    })
  );

  debug.greenhouseCount = results.length;
  return { jobs: results, debug };
}

/** Early-career titles only: target-company boards list every open
 *  role, and senior postings would drown the student feed. */
export function isEarlyCareerTitle(title: string): boolean {
  return /intern|co-op|coop|co op|new grad|early career|apprentice|student|trainee|entry[- ]level|junior|graduate/i.test(
    title
  );
}

function boardSlugVariants(name: string): string[] {
  const compact = name.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const dashed = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return [...new Set([compact, dashed].filter(Boolean))];
}

async function fetchGreenhouseBoard(
  slug: string,
  displayName: string
): Promise<Internship[] | null> {
  for (const variant of boardSlugVariants(slug)) {
    try {
      const res = await fetch(
        `https://boards-api.greenhouse.io/v1/boards/${variant}/jobs`,
        {
          cache: "no-store",
          headers: FETCH_HEADERS,
          signal: AbortSignal.timeout(15000),
        }
      );
      if (!res.ok) continue;
      const data = await res.json();
      const jobs = (data.jobs || []) as Array<{
        id: number;
        title: string;
        absolute_url: string;
        location?: { name?: string };
        content?: string;
        updated_at?: string;
        first_published?: string;
      }>;
      const out: Internship[] = [];
      for (const j of jobs) {
        if (!isEarlyCareerTitle(j.title)) continue;
        const kind = classifyEmployment(j.title, "");
        const loc = j.location?.name || "See posting";
        const remote = /remote/i.test(loc) || /remote/i.test(j.title);
        const desc = j.content
          ? stripHtml(j.content).slice(0, 800)
          : `${j.title} at ${displayName}`;
        out.push({
          id: `tgh-${variant}-${j.id}`,
          title: j.title,
          company: displayName,
          location: loc,
          remote,
          type: toType(kind),
          employmentKind: kind,
          duration: "See posting",
          description: desc,
          requirements: [],
          skills: extractSkills(`${j.title} ${desc}`).slice(0, 10),
          industry: "Technology",
          applicationUrl: j.absolute_url,
          postedDate: (j.first_published || j.updated_at || "").slice(0, 10),
          source: "greenhouse",
        });
        if (out.length >= 20) break;
      }
      return out;
    } catch {
      continue;
    }
  }
  return null;
}

async function fetchLeverBoard(
  slug: string,
  displayName: string
): Promise<Internship[] | null> {
  for (const variant of boardSlugVariants(slug)) {
    try {
      const res = await fetch(
        `https://api.lever.co/v0/postings/${variant}?mode=json`,
        {
          cache: "no-store",
          headers: FETCH_HEADERS,
          signal: AbortSignal.timeout(15000),
        }
      );
      if (!res.ok) continue;
      const postings = (await res.json()) as Array<{
        id: string;
        text: string;
        categories?: { location?: string; commitment?: string };
        description?: string;
        descriptionPlaintext?: string;
        hostedUrl?: string;
        applyUrl?: string;
        createdAt?: number;
      }>;
      if (!Array.isArray(postings)) return [];
      const out: Internship[] = [];
      for (const p of postings) {
        if (!isEarlyCareerTitle(p.text)) continue;
        const kind = classifyEmployment(p.text, "");
        const loc = p.categories?.location || "See posting";
        const remote = /remote/i.test(loc) || /remote/i.test(p.text);
        const desc = (p.descriptionPlaintext ||
          (p.description ? stripHtml(p.description) : "") ||
          `${p.text} at ${displayName}`).slice(0, 800);
        out.push({
          id: `tlev-${variant}-${p.id}`,
          title: p.text,
          company: displayName,
          location: loc,
          remote,
          type: toType(kind),
          employmentKind: kind,
          duration: p.categories?.commitment || "See posting",
          description: desc,
          requirements: [],
          skills: extractSkills(`${p.text} ${desc}`).slice(0, 10),
          industry: "Technology",
          applicationUrl: p.hostedUrl || p.applyUrl || "",
          postedDate: p.createdAt
            ? new Date(p.createdAt).toISOString().slice(0, 10)
            : "",
          source: "company",
        });
        if (out.length >= 20) break;
      }
      return out;
    } catch {
      continue;
    }
  }
  return null;
}

/**
 * Check the public job boards (Greenhouse, then Lever) of the
 * companies a student named, up to 5. A company whose board slug
 * cannot be guessed returns null and is skipped quietly — the
 * student just sees no jobs from it.
 */
export async function fetchTargetCompanyJobs(
  companies: string[]
): Promise<{
  jobs: Internship[];
  debug: Partial<LiveFetchDebug>;
}> {
  const names = [...new Set(companies.map((c) => c.trim()).filter(Boolean))].slice(
    0,
    5
  );
  const results: Internship[] = [];
  const debug: Partial<LiveFetchDebug> = {
    targetOk: 0,
    targetFail: 0,
    targetErrors: [],
  };

  await Promise.all(
    names.map(async (name) => {
      try {
        const jobs =
          (await fetchGreenhouseBoard(name, name)) ??
          (await fetchLeverBoard(name, name));
        if (jobs === null) {
          debug.targetFail = (debug.targetFail || 0) + 1;
          debug.targetErrors?.push(`${name}: no Greenhouse/Lever board found`);
          return;
        }
        debug.targetOk = (debug.targetOk || 0) + 1;
        results.push(...jobs);
      } catch (e) {
        debug.targetFail = (debug.targetFail || 0) + 1;
        debug.targetErrors?.push(
          `${name}: ${e instanceof Error ? e.message : String(e)}`
        );
      }
    })
  );

  debug.targetCount = results.length;
  return { jobs: results, debug };
}

export async function fetchLiveInternships(options?: {
  includeMock?: boolean;
  mock?: Internship[];
  targetCompanies?: string[];
}): Promise<{
  jobs: Internship[];
  sources: string[];
  debug: LiveFetchDebug;
}> {
  const sources: string[] = [];
  const [remotiveResult, greenhouseResult, targetResult] = await Promise.all([
    fetchRemotive(50),
    fetchGreenhouseJobs(),
    fetchTargetCompanyJobs(options?.targetCompanies ?? []),
  ]);

  const debug: LiveFetchDebug = {
    ...remotiveResult.debug,
    ...greenhouseResult.debug,
    ...targetResult.debug,
  };

  if (remotiveResult.jobs.length) sources.push("Remotive");
  if (greenhouseResult.jobs.length) sources.push("Greenhouse");
  if (targetResult.jobs.length) sources.push("Target companies");

  let jobs = [
    ...remotiveResult.jobs,
    ...greenhouseResult.jobs,
    ...targetResult.jobs,
  ];

  jobs.sort((a, b) => {
    const ba = relevanceBoost(a.title, a.description);
    const bb = relevanceBoost(b.title, b.description);
    if (bb !== ba) return bb - ba;
    return (b.postedDate || "").localeCompare(a.postedDate || "");
  });

  const seen = new Set<string>();
  const seenUrls = new Set<string>();
  jobs = jobs.filter((j) => {
    const key = `${j.company.toLowerCase()}|${j.title.toLowerCase()}`;
    if (seen.has(key)) return false;
    const url = (j.applicationUrl || "").toLowerCase();
    if (url && seenUrls.has(url)) return false;
    seen.add(key);
    if (url) seenUrls.add(url);
    return true;
  });

  jobs = jobs.slice(0, 120);

  if (jobs.length === 0 && options?.includeMock && options.mock?.length) {
    jobs = [...options.mock];
    sources.push("Demo");
  }

  return { jobs, sources, debug };
}
