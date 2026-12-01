import { EmploymentKind, Internship } from "@/types";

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
  const common = [
    "Python",
    "JavaScript",
    "TypeScript",
    "React",
    "Node.js",
    "SQL",
    "Java",
    "C++",
    "Go",
    "Rust",
    "Machine Learning",
    "PyTorch",
    "TensorFlow",
    "Git",
    "AWS",
    "Docker",
    "Kubernetes",
    "Next.js",
    "Data Analysis",
    "Figma",
  ];
  const lower = text.toLowerCase();
  return common.filter((s) => {
    const escaped = s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?<!\\w)${escaped}(?!\\w)`, "i").test(lower);
  });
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

export async function fetchLiveInternships(options?: {
  includeMock?: boolean;
  mock?: Internship[];
}): Promise<{
  jobs: Internship[];
  sources: string[];
  debug: LiveFetchDebug;
}> {
  const sources: string[] = [];
  const [remotiveResult, greenhouseResult] = await Promise.all([
    fetchRemotive(50),
    fetchGreenhouseJobs(),
  ]);

  const debug: LiveFetchDebug = {
    ...remotiveResult.debug,
    ...greenhouseResult.debug,
  };

  if (remotiveResult.jobs.length) sources.push("Remotive");
  if (greenhouseResult.jobs.length) sources.push("Greenhouse");

  let jobs = [...remotiveResult.jobs, ...greenhouseResult.jobs];

  jobs.sort((a, b) => {
    const ba = relevanceBoost(a.title, a.description);
    const bb = relevanceBoost(b.title, b.description);
    if (bb !== ba) return bb - ba;
    return (b.postedDate || "").localeCompare(a.postedDate || "");
  });

  const seen = new Set<string>();
  jobs = jobs.filter((j) => {
    const key = `${j.company.toLowerCase()}|${j.title.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  jobs = jobs.slice(0, 120);

  if (jobs.length === 0 && options?.includeMock && options.mock?.length) {
    jobs = [...options.mock];
    sources.push("Demo");
  }

  return { jobs, sources, debug };
}
