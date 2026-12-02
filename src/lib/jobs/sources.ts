import { EmploymentKind, Internship } from "@/types";
import { JOB_SKILLS, matchKnownSkills } from "@/lib/skills";
import {
  detectMajorFamily,
  type MajorBoard,
} from "@/lib/major-families";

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
  majorOk?: number;
  majorFail?: number;
  majorCount?: number;
  majorErrors?: string[];
  adzunaStatus?: string;
  adzunaCount?: number;
  adzunaError?: string;
  jsearchStatus?: string;
  jsearchCount?: number;
  jsearchError?: string;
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
  displayName: string,
  industry = "Technology"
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
          industry,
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
  displayName: string,
  industry = "Technology"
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
          industry,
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

/**
 * Check the verified employer boards for the student's major family
 * (see major-families.ts). Same Greenhouse-then-Lever pattern as
 * target companies, but with explicit slugs and the family's
 * industry label, up to 8 boards.
 */
export async function fetchMajorBoardJobs(
  boards: MajorBoard[],
  industry: string
): Promise<{
  jobs: Internship[];
  debug: Partial<LiveFetchDebug>;
}> {
  const list = boards.slice(0, 8);
  const results: Internship[] = [];
  const debug: Partial<LiveFetchDebug> = {
    majorOk: 0,
    majorFail: 0,
    majorErrors: [],
  };

  await Promise.all(
    list.map(async (board) => {
      try {
        const jobs =
          (await fetchGreenhouseBoard(board.slug, board.name, industry)) ??
          (await fetchLeverBoard(board.slug, board.name, industry));
        if (jobs === null) {
          debug.majorFail = (debug.majorFail || 0) + 1;
          debug.majorErrors?.push(`${board.name}: no Greenhouse/Lever board found`);
          return;
        }
        debug.majorOk = (debug.majorOk || 0) + 1;
        results.push(...jobs);
      } catch (e) {
        debug.majorFail = (debug.majorFail || 0) + 1;
        debug.majorErrors?.push(
          `${board.name}: ${e instanceof Error ? e.message : String(e)}`
        );
      }
    })
  );

  debug.majorCount = results.length;
  return { jobs: results, debug };
}

// --- Aggregators (Adzuna + JSearch) -------------------------------------
// Both are key-gated: without keys they return nothing and the feed
// works exactly as before (boards only). Both are cached server-side
// so one student's repeated page loads don't burn the free quotas
// (Adzuna 250/day, JSearch ~100–300/month on its free tier).
// Neither throws: a failed aggregator call degrades to boards only.

const aggregatorCache = new Map<string, { at: number; jobs: Internship[] }>();

function aggregatorCacheGet(key: string, ttlMs: number): Internship[] | null {
  const hit = aggregatorCache.get(key);
  if (!hit || Date.now() - hit.at > ttlMs) return null;
  return hit.jobs;
}

function aggregatorCacheSet(key: string, jobs: Internship[]): void {
  if (aggregatorCache.size > 100) {
    const first = aggregatorCache.keys().next().value;
    if (first) aggregatorCache.delete(first);
  }
  aggregatorCache.set(key, { at: Date.now(), jobs });
}

function formatSalaryRange(
  min: unknown,
  max: unknown
): string | undefined {
  const lo = typeof min === "number" && min > 0 ? Math.round(min) : null;
  const hi = typeof max === "number" && max > 0 ? Math.round(max) : null;
  if (lo && hi) return `$${lo.toLocaleString()}–$${hi.toLocaleString()}`;
  return undefined;
}

/** Aggregator listings use looser early-career wording ("Summer
 *  Analyst", "Rotational Program", "Fellow") than employer boards. */
function isAggregatorEarlyCareer(title: string): boolean {
  return (
    isEarlyCareerTitle(title) ||
    /summer|fellow|externship|rotational/i.test(title)
  );
}

type AdzunaRaw = {
  id?: number | string;
  title?: string;
  company?: { display_name?: string };
  location?: { display_name?: string };
  description?: string;
  redirect_url?: string;
  created?: string;
  category?: { label?: string };
  salary_min?: number;
  salary_max?: number;
};

function adzunaIndustry(label: string | undefined): string {
  const l = (label || "").toLowerCase();
  if (/it |software|tech/.test(l)) return "Technology";
  if (/account|financ|bank/.test(l)) return "Finance";
  if (/health|nurs|medic|pharm/.test(l)) return "Healthcare";
  if (/engineer/.test(l)) return "Engineering";
  if (/marketing|media|pr |advert/.test(l)) return "Marketing";
  if (/teach|education/.test(l)) return "Education";
  if (/legal|law/.test(l)) return "Legal";
  if (/hospitality|catering|hotel/.test(l)) return "Hospitality";
  if (/charity|voluntary/.test(l)) return "Nonprofit";
  if (/scientific|research|lab/.test(l)) return "Science";
  if (/human resources|recruit/.test(l)) return "Human Resources";
  return "General";
}

export function mapAdzunaJob(j: AdzunaRaw): Internship | null {
  const title = (j.title || "").trim();
  const company = j.company?.display_name || "";
  const url = j.redirect_url || "";
  if (!title || !company || !url) return null;
  const desc =
    stripHtml(j.description || "").slice(0, 800) || `${title} at ${company}`;
  const loc = j.location?.display_name || "See posting";
  const kind = classifyEmployment(title, desc);
  return {
    id: `adz-${j.id}`,
    title,
    company,
    location: loc,
    remote: /remote/i.test(`${title} ${loc}`),
    type: toType(kind),
    employmentKind: kind,
    duration: "See posting",
    description: desc,
    requirements: [],
    skills: extractSkills(`${title} ${desc}`).slice(0, 10),
    industry: adzunaIndustry(j.category?.label),
    applicationUrl: url,
    postedDate: (j.created || "").slice(0, 10),
    salary: formatSalaryRange(j.salary_min, j.salary_max),
    source: "adzuna",
  };
}

export async function fetchAdzunaJobs(
  what: string,
  where: string
): Promise<{
  jobs: Internship[];
  debug: Partial<LiveFetchDebug>;
}> {
  const debug: Partial<LiveFetchDebug> = {};
  const appId = process.env.ADZUNA_APP_ID;
  const appKey = process.env.ADZUNA_APP_KEY;
  if (!appId || !appKey) {
    debug.adzunaStatus = "not configured";
    return { jobs: [], debug };
  }
  const key = `adz:${what}|${where}`;
  const cached = aggregatorCacheGet(key, 60 * 60 * 1000);
  if (cached) {
    debug.adzunaStatus = "cached";
    debug.adzunaCount = cached.length;
    return { jobs: cached, debug };
  }
  try {
    const url = new URL("https://api.adzuna.com/v1/api/jobs/us/search/1");
    url.searchParams.set("app_id", appId);
    url.searchParams.set("app_key", appKey);
    url.searchParams.set("results_per_page", "50");
    url.searchParams.set("what", what);
    url.searchParams.set("content-type", "application/json");
    url.searchParams.set("sort_by", "date");
    url.searchParams.set("max_days_old", "60");
    if (where) {
      url.searchParams.set("where", where);
      url.searchParams.set("distance", "25");
    }
    const res = await fetch(url.toString(), {
      cache: "no-store",
      headers: FETCH_HEADERS,
      signal: AbortSignal.timeout(15000),
    });
    debug.adzunaStatus = String(res.status);
    if (!res.ok) {
      debug.adzunaError = `HTTP ${res.status}`;
      return { jobs: [], debug };
    }
    const data = (await res.json()) as { results?: AdzunaRaw[] };
    const jobs = ((data.results || []) as AdzunaRaw[])
      .map(mapAdzunaJob)
      .filter(
        (j): j is Internship => j !== null && isAggregatorEarlyCareer(j.title)
      )
      .slice(0, 40);
    debug.adzunaCount = jobs.length;
    aggregatorCacheSet(key, jobs);
    return { jobs, debug };
  } catch (e) {
    debug.adzunaError = e instanceof Error ? e.message : String(e);
    return { jobs: [], debug };
  }
}

type JSearchRaw = {
  job_id?: string;
  job_title?: string;
  employer_name?: string;
  job_city?: string;
  job_state?: string;
  job_country?: string;
  job_description?: string;
  job_apply_link?: string;
  job_google_link?: string;
  job_posted_at_datetime_utc?: string;
  job_is_remote?: boolean;
  job_min_salary?: number | null;
  job_max_salary?: number | null;
};

export function mapJSearchJob(j: JSearchRaw): Internship | null {
  const title = (j.job_title || "").trim();
  const company = j.employer_name || "";
  const url = j.job_apply_link || j.job_google_link || "";
  if (!title || !company || !url) return null;
  const desc =
    stripHtml(j.job_description || "").slice(0, 800) ||
    `${title} at ${company}`;
  const place = [j.job_city, j.job_state].filter(Boolean).join(", ");
  const remote =
    j.job_is_remote === true || /remote/i.test(`${title} ${place}`);
  const loc = place || (remote ? "Remote" : "See posting");
  const kind = classifyEmployment(title, desc);
  return {
    id: `js-${j.job_id || `${company}-${title}`.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    title,
    company,
    location: loc,
    remote,
    type: toType(kind),
    employmentKind: kind,
    duration: "See posting",
    description: desc,
    requirements: [],
    skills: extractSkills(`${title} ${desc}`).slice(0, 10),
    industry: "General",
    applicationUrl: url,
    postedDate: (j.job_posted_at_datetime_utc || "").slice(0, 10),
    salary: formatSalaryRange(j.job_min_salary, j.job_max_salary),
    source: "jsearch",
  };
}

/**
 * JSearch (RapidAPI) aggregates Indeed, LinkedIn, ZipRecruiter, and
 * Glassdoor listings — the boards with no public API of their own.
 * Same key-gated, cached, never-throws pattern as Adzuna, with a
 * longer cache: its free tier is only ~100–300 calls a month.
 */
export async function fetchJSearchJobs(
  query: string
): Promise<{
  jobs: Internship[];
  debug: Partial<LiveFetchDebug>;
}> {
  const debug: Partial<LiveFetchDebug> = {};
  const apiKey = process.env.RAPIDAPI_KEY;
  if (!apiKey) {
    debug.jsearchStatus = "not configured";
    return { jobs: [], debug };
  }
  const key = `js:${query}`;
  const cached = aggregatorCacheGet(key, 6 * 60 * 60 * 1000);
  if (cached) {
    debug.jsearchStatus = "cached";
    debug.jsearchCount = cached.length;
    return { jobs: cached, debug };
  }
  try {
    const url = new URL("https://jsearch.p.rapidapi.com/search");
    url.searchParams.set("query", query);
    url.searchParams.set("num_pages", "2");
    url.searchParams.set("country", "us");
    const res = await fetch(url.toString(), {
      cache: "no-store",
      headers: {
        ...FETCH_HEADERS,
        "X-RapidAPI-Key": apiKey,
        "X-RapidAPI-Host": "jsearch.p.rapidapi.com",
      },
      signal: AbortSignal.timeout(15000),
    });
    debug.jsearchStatus = String(res.status);
    if (!res.ok) {
      debug.jsearchError = `HTTP ${res.status}`;
      return { jobs: [], debug };
    }
    const data = (await res.json()) as { data?: JSearchRaw[] };
    const jobs = ((data.data || []) as JSearchRaw[])
      .map(mapJSearchJob)
      .filter(
        (j): j is Internship => j !== null && isAggregatorEarlyCareer(j.title)
      )
      .slice(0, 30);
    debug.jsearchCount = jobs.length;
    aggregatorCacheSet(key, jobs);
    return { jobs, debug };
  } catch (e) {
    debug.jsearchError = e instanceof Error ? e.message : String(e);
    return { jobs: [], debug };
  }
}

export async function fetchLiveInternships(options?: {
  includeMock?: boolean;
  mock?: Internship[];
  targetCompanies?: string[];
  major?: string;
  where?: string;
}): Promise<{
  jobs: Internship[];
  sources: string[];
  debug: LiveFetchDebug;
}> {
  // Personalized sources (major boards + aggregators) run only when
  // the caller passes a major — i.e. a signed-in student. Anonymous
  // loads stay on the board-only feed, which also keeps the
  // aggregator quotas for real students.
  const personalize = options?.major !== undefined;
  const family = personalize
    ? detectMajorFamily(options?.major || "")
    : null;
  const where = (options?.where || "").trim();
  const adzunaWhere = /remote/i.test(where) ? "" : where;
  const searchWhat =
    family && family.searchTerms !== "internship"
      ? `${family.searchTerms} intern`
      : "internship";

  const sources: string[] = [];
  const [
    remotiveResult,
    greenhouseResult,
    targetResult,
    majorResult,
    adzunaResult,
    jsearchResult,
  ] = await Promise.all([
    fetchRemotive(50),
    fetchGreenhouseJobs(),
    fetchTargetCompanyJobs(options?.targetCompanies ?? []),
    personalize && family && family.id !== "general" && family.boards.length
      ? fetchMajorBoardJobs(family.boards, family.industry)
      : Promise.resolve({ jobs: [] as Internship[], debug: {} }),
    personalize
      ? fetchAdzunaJobs(searchWhat, adzunaWhere)
      : Promise.resolve({ jobs: [] as Internship[], debug: {} }),
    personalize
      ? fetchJSearchJobs(searchWhat)
      : Promise.resolve({ jobs: [] as Internship[], debug: {} }),
  ]);

  const debug: LiveFetchDebug = {
    ...remotiveResult.debug,
    ...greenhouseResult.debug,
    ...targetResult.debug,
    ...majorResult.debug,
    ...adzunaResult.debug,
    ...jsearchResult.debug,
  };

  if (remotiveResult.jobs.length) sources.push("Remotive");
  if (greenhouseResult.jobs.length) sources.push("Greenhouse");
  if (targetResult.jobs.length) sources.push("Target companies");
  if (majorResult.jobs.length) sources.push("Major boards");
  if (adzunaResult.jobs.length) sources.push("Adzuna");
  if (jsearchResult.jobs.length) sources.push("JSearch");

  let jobs = [
    ...remotiveResult.jobs,
    ...greenhouseResult.jobs,
    ...targetResult.jobs,
    ...majorResult.jobs,
    ...adzunaResult.jobs,
    ...jsearchResult.jobs,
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
