/**
 * Major taxonomy: every declared major maps to one family, and each
 * family knows (a) the keywords that identify it from a major string,
 * (b) the job-title keywords that count as "for this major" (used by
 * matching and by the "For your major" rail), (c) the employer job
 * boards (Greenhouse/Lever) verified to actually post early-career
 * roles in that field, and (d) the search terms for aggregators
 * (Adzuna, JSearch) that cover the fields employer boards don't.
 *
 * Board slugs were verified live on Dec 1, 2026: each listed board
 * returned at least one early-career-titled role. Boards that exist
 * but posted no early-career roles that day (Coursera, Zocdoc,
 * Spotify, Etsy, Udemy, Hopper, and others) are deliberately NOT
 * listed — intern hiring is seasonal, and a dead board is a wasted
 * call. Re-probe before adding one.
 *
 * Families with no boards (hospitality, general) are covered by the
 * aggregators, not by boards — hotels, restaurants, and government
 * employers rarely use Greenhouse/Lever.
 */

export type MajorBoard = {
  slug: string;
  name: string;
};

export type MajorFamily = {
  id: string;
  label: string;
  /** Industry label stamped on jobs fetched from this family's boards. */
  industry: string;
  /** Substring keywords matched against the student's declared major. */
  majorKeywords: string[];
  /** Substring keywords matched against job titles/descriptions. */
  titleKeywords: string[];
  /** Base search terms for aggregators; " intern" is appended. */
  searchTerms: string;
  boards: MajorBoard[];
};

export const MAJOR_FAMILIES: MajorFamily[] = [
  {
    id: "tech",
    label: "Technology",
    industry: "Technology",
    majorKeywords: [
      "computer",
      "software",
      "data",
      "information",
      "ai",
      "machine learning",
      "cyber",
    ],
    titleKeywords: [
      "software",
      "engineer",
      "developer",
      "data",
      "machine learning",
      "ai ",
      "research",
      "security",
      "cloud",
      "devops",
    ],
    searchTerms: "software engineer",
    // Covered by the default feed (Remotive + Greenhouse boards).
    boards: [],
  },
  {
    id: "finance",
    label: "Finance & Business",
    industry: "Finance",
    majorKeywords: ["financ", "econom", "account", "business"],
    titleKeywords: [
      "financ",
      "analyst",
      "accounting",
      "bank",
      "business",
      "consult",
      "audit",
      "treasury",
    ],
    searchTerms: "finance",
    boards: [
      { slug: "coinbase", name: "Coinbase" },
      { slug: "affirm", name: "Affirm" },
      { slug: "faire", name: "Faire" },
      { slug: "brex", name: "Brex" },
      { slug: "flexport", name: "Flexport" },
    ],
  },
  {
    id: "marketing",
    label: "Marketing & Communications",
    industry: "Marketing",
    majorKeywords: [
      "marketing",
      "communication",
      "public relations",
      "advertis",
      "journalism",
    ],
    titleKeywords: [
      "marketing",
      "communication",
      "social media",
      "content",
      "brand",
      "advertis",
    ],
    searchTerms: "marketing",
    boards: [
      { slug: "pinterest", name: "Pinterest" },
      { slug: "reddit", name: "Reddit" },
      { slug: "gofundme", name: "GoFundMe" },
    ],
  },
  {
    id: "health",
    label: "Healthcare",
    industry: "Healthcare",
    majorKeywords: [
      "nurs",
      "health",
      "biolog",
      "pre-med",
      "medicine",
      "clinical",
      "pharm",
      "kinesiology",
      "exercise science",
      "athletic training",
      "public health",
    ],
    titleKeywords: [
      "nurs",
      "health",
      "clinical",
      "medical",
      "patient",
      "lab",
      "pharm",
    ],
    searchTerms: "nursing",
    boards: [{ slug: "onemedical", name: "One Medical" }],
  },
  {
    id: "engineering",
    label: "Engineering",
    industry: "Engineering",
    majorKeywords: [
      "mechanic",
      "electrical",
      "civil",
      "chemical",
      "aerospace",
      "industrial",
      "biomedical",
      "engineering",
    ],
    titleKeywords: [
      "engineer",
      "mechanical",
      "electrical",
      "civil",
      "manufacturing",
      "design",
      "quality",
    ],
    searchTerms: "engineering",
    boards: [
      { slug: "spacex", name: "SpaceX" },
      { slug: "zoox", name: "Zoox" },
      { slug: "axon", name: "Axon" },
      { slug: "nuro", name: "Nuro" },
      { slug: "relativity", name: "Relativity Space" },
    ],
  },
  {
    id: "people",
    label: "People & HR",
    industry: "Human Resources",
    majorKeywords: ["psycholog", "sociolog", "human resources", "hr"],
    titleKeywords: [
      "human resources",
      "recruit",
      "psych",
      "counsel",
      "people",
      "talent",
    ],
    searchTerms: "human resources",
    boards: [{ slug: "gusto", name: "Gusto" }],
  },
  {
    id: "design",
    label: "Design & Media",
    industry: "Design",
    majorKeywords: ["design", "graphic", "art", "film", "media"],
    titleKeywords: [
      "design",
      "graphic",
      "ux",
      "ui",
      "creative",
      "video",
      "motion",
    ],
    searchTerms: "design",
    boards: [
      { slug: "pinterest", name: "Pinterest" },
      { slug: "reddit", name: "Reddit" },
    ],
  },
  {
    id: "education",
    label: "Education",
    industry: "Education",
    majorKeywords: [
      "education",
      "teaching",
      "early childhood",
      "curriculum",
      "instruction",
    ],
    titleKeywords: [
      "teacher",
      "educat",
      "tutor",
      "curriculum",
      "student success",
      "learning",
    ],
    searchTerms: "education",
    boards: [
      { slug: "duolingo", name: "Duolingo" },
      { slug: "ixllearning", name: "IXL Learning" },
    ],
  },
  {
    id: "lawgov",
    label: "Law & Government",
    industry: "Government",
    majorKeywords: [
      "political",
      "criminal justice",
      "pre-law",
      "public policy",
      "legal",
      "government",
      "law",
    ],
    titleKeywords: [
      "legal",
      "policy",
      "government",
      "compliance",
      "advocacy",
      "counsel",
    ],
    searchTerms: "legal",
    boards: [
      { slug: "palantir", name: "Palantir" },
      { slug: "axon", name: "Axon" },
    ],
  },
  {
    id: "environment",
    label: "Environment & Energy",
    industry: "Energy",
    majorKeywords: [
      "environment",
      "sustainability",
      "agricultur",
      "ecology",
      "natural resources",
      "forestry",
    ],
    titleKeywords: [
      "environment",
      "sustainab",
      "agricultur",
      "conservation",
      "energy",
    ],
    searchTerms: "environmental",
    boards: [{ slug: "chargepoint", name: "ChargePoint" }],
  },
  {
    id: "hospitality",
    label: "Hospitality & Tourism",
    industry: "Hospitality",
    majorKeywords: [
      "hospitality",
      "hotel",
      "tourism",
      "recreation",
      "sports management",
      "event management",
    ],
    titleKeywords: [
      "hospitality",
      "hotel",
      "tourism",
      "event",
      "guest",
      "resort",
    ],
    searchTerms: "hospitality",
    // No verified Greenhouse/Lever boards in this field; aggregators
    // (Adzuna/JSearch) are the coverage. Airbnb is in the default feed.
    boards: [],
  },
  {
    id: "nonprofit",
    label: "Nonprofit & Social Work",
    industry: "Nonprofit",
    majorKeywords: ["social work", "nonprofit", "philanthropy", "community development"],
    titleKeywords: [
      "nonprofit",
      "social work",
      "community",
      "case manag",
      "advocacy",
    ],
    searchTerms: "nonprofit",
    boards: [{ slug: "gofundme", name: "GoFundMe" }],
  },
  {
    id: "sciences",
    label: "Sciences & Math",
    industry: "Science",
    majorKeywords: [
      "chemistry",
      "physics",
      "mathematic",
      "statistic",
      "geology",
      "astronomy",
      "biochemistry",
    ],
    titleKeywords: [
      "research",
      "lab",
      "scientist",
      "data",
      "analyst",
      "quality",
    ],
    searchTerms: "research",
    boards: [{ slug: "ginkgobioworks", name: "Ginkgo Bioworks" }],
  },
  {
    id: "humanities",
    label: "Humanities & Languages",
    industry: "Media",
    majorKeywords: [
      "history",
      "philosophy",
      "english",
      "literature",
      "language",
      "linguistic",
      "classics",
      "religious",
    ],
    titleKeywords: [
      "content",
      "writing",
      "editorial",
      "research",
      "communication",
      "language",
    ],
    searchTerms: "editorial",
    boards: [
      { slug: "duolingo", name: "Duolingo" },
      { slug: "pinterest", name: "Pinterest" },
    ],
  },
  {
    id: "general",
    label: "General",
    industry: "General",
    majorKeywords: [],
    titleKeywords: [],
    searchTerms: "internship",
    boards: [],
  },
];

const GENERAL_FAMILY = MAJOR_FAMILIES[MAJOR_FAMILIES.length - 1];

/** First family whose major keywords appear in the major string. */
export function detectMajorFamily(major: string): MajorFamily {
  const majorLower = (major || "").toLowerCase().trim();
  if (!majorLower) return GENERAL_FAMILY;
  for (const family of MAJOR_FAMILIES) {
    if (
      family.majorKeywords.some((k) => majorLower.includes(k))
    ) {
      return family;
    }
  }
  return GENERAL_FAMILY;
}

/** True when a job's title/description reads as "for this major". */
export function isFamilyJob(
  family: MajorFamily,
  title: string,
  description: string
): boolean {
  if (family.titleKeywords.length === 0) return false;
  const haystack = `${title} ${description}`.toLowerCase();
  return family.titleKeywords.some((k) => haystack.includes(k));
}
