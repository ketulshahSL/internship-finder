import { Internship, RankedInternship, StudentProfile } from "@/types";

/**
 * Improved Phase 2 matching algorithm.
 * Factors: skills (weighted), industry, location/remote, major alignment,
 * experience keywords in resume text, and requirement coverage.
 */
export function rankInternships(
  internships: Internship[],
  profile: StudentProfile
): RankedInternship[] {
  return internships
    .map((internship) => {
      const { score, reasons } = calculateMatch(internship, profile);
      return {
        ...internship,
        matchScore: score,
        matchReasons: reasons,
      };
    })
    .sort((a, b) => b.matchScore - a.matchScore);
}

function normalize(s: string): string {
  return s.toLowerCase().trim();
}

function calculateMatch(
  internship: Internship,
  profile: StudentProfile
): { score: number; reasons: string[] } {
  let score = 0;
  const reasons: string[] = [];
  const studentSkills = new Set(profile.skills.map(normalize));
  const resumeLower = (profile.resumeText || "").toLowerCase();
  const majorLower = normalize(profile.major);

  // --- 1. Skill overlap (max 35) ---
  const matchingSkills = internship.skills.filter((s) =>
    studentSkills.has(normalize(s))
  );
  const skillRatio =
    internship.skills.length > 0
      ? matchingSkills.length / internship.skills.length
      : 0;
  const skillScore = Math.round(skillRatio * 35);
  score += skillScore;
  if (matchingSkills.length > 0) {
    reasons.push(
      `Skills match (${matchingSkills.length}/${internship.skills.length}): ${matchingSkills.slice(0, 4).join(", ")}`
    );
  }

  // Bonus for high-value skills
  const highValue = ["machine learning", "pytorch", "tensorflow", "react", "typescript", "system design"];
  const hvHits = matchingSkills.filter((s) =>
    highValue.some((h) => normalize(s).includes(h) || h.includes(normalize(s)))
  );
  if (hvHits.length > 0) {
    score += Math.min(8, hvHits.length * 3);
    reasons.push(`Strong technical overlap: ${hvHits.join(", ")}`);
  }

  // --- 2. Industry preference (max 18) ---
  const industryMatch = profile.preferredIndustries.some(
    (ind) => normalize(ind) === normalize(internship.industry)
  );
  if (industryMatch) {
    score += 18;
    reasons.push(`Preferred industry: ${internship.industry}`);
  } else if (
    profile.preferredIndustries.some(
      (ind) =>
        normalize(internship.industry).includes(normalize(ind)) ||
        normalize(ind).includes(normalize(internship.industry))
    )
  ) {
    score += 10;
    reasons.push(`Related industry: ${internship.industry}`);
  }

  // --- 3. Location / remote (max 22) ---
  const locLower = normalize(internship.location);
  const prefersRemote =
    profile.remotePreference === "remote" || profile.remotePreference === "any";

  let locationScored = false;
  if (internship.remote && profile.remotePreference === "remote") {
    score += 22;
    reasons.push("Fully remote (matches your preference)");
    locationScored = true;
  } else if (
    profile.preferredLocations.some((loc) => locLower.includes(normalize(loc)))
  ) {
    score += 20;
    reasons.push(`Location match: ${internship.location}`);
    locationScored = true;
  } else if (internship.remote && prefersRemote) {
    score += 14;
    reasons.push("Remote-friendly option available");
    locationScored = true;
  } else if (
    (profile.remotePreference === "onsite" ||
      profile.remotePreference === "hybrid") &&
    !internship.remote
  ) {
    score += 6;
  }

  if (!locationScored && profile.remotePreference === "any") {
    score += 5;
  }

  // --- 4. Major alignment (max 12) ---
  const titleLower = normalize(internship.title);
  const descLower = normalize(internship.description);
  // Was CS-only, so finance, nursing, design, and other majors could
  // never earn alignment points. Same +12/+6 shape, keyed off the
  // student's own major family.
  const majorAlignments: { major: string[]; title: string[] }[] = [
    {
      major: ["computer", "software", "data", "information", "ai", "machine learning", "cyber"],
      title: ["software", "engineer", "developer", "data", "machine learning", "ai ", "research", "security", "cloud", "devops"],
    },
    {
      major: ["financ", "econom", "account", "business"],
      title: ["financ", "analyst", "accounting", "bank", "business", "consult", "audit", "treasury"],
    },
    {
      major: ["marketing", "communication", "public relations", "advertis"],
      title: ["marketing", "communication", "social media", "content", "brand", "advertis"],
    },
    {
      major: ["nurs", "health", "biolog", "pre-med", "medicine", "clinical", "pharm"],
      title: ["nurs", "health", "clinical", "medical", "patient", "lab", "pharm"],
    },
    {
      major: ["mechanic", "electrical", "civil", "chemical", "aerospace", "industrial", "biomedical", "engineering"],
      title: ["engineer", "mechanical", "electrical", "civil", "manufacturing", "design", "quality"],
    },
    {
      major: ["psycholog", "sociolog", "human resources", "hr"],
      title: ["human resources", "recruit", "psych", "counsel", "people", "talent"],
    },
    {
      major: ["design", "graphic", "art", "film", "media"],
      title: ["design", "graphic", "ux", "ui", "creative", "video", "motion"],
    },
  ];
  const alignment = majorAlignments.find((a) =>
    a.major.some((k) => majorLower.includes(k))
  );
  if (alignment) {
    if (alignment.title.some((k) => titleLower.includes(k))) {
      score += 12;
      reasons.push("Strongly aligned with your major");
    } else if (
      alignment.major.some((k) => descLower.includes(k)) ||
      alignment.title.some((k) => descLower.includes(k))
    ) {
      score += 6;
    }
  }

  // --- 5. Resume / bio keyword coverage (max 10) ---
  const reqText = internship.requirements.join(" ").toLowerCase();
  const profileCorpus =
    `${resumeLower} ${profile.bio || ""} ${profile.skills.join(" ")}`.toLowerCase();
  let reqHits = 0;
  const reqKeywords = [
    "python",
    "javascript",
    "react",
    "sql",
    "machine learning",
    "git",
    "research",
    "api",
    "statistics",
    "typescript",
    "excel",
    "tableau",
    "power bi",
    "financial modeling",
    "accounting",
  ];
  for (const kw of reqKeywords) {
    if (reqText.includes(kw) && profileCorpus.includes(kw)) reqHits++;
  }
  if (reqHits >= 2) {
    score += Math.min(10, reqHits * 2);
    reasons.push("Your background covers several listed requirements");
  }

  score = Math.max(0, Math.min(100, Math.round(score)));

  if (reasons.length === 0) {
    reasons.push("General fit based on available profile data");
  }

  return { score, reasons: reasons.slice(0, 3) };
}

export function generateMatchSummary(ranked: RankedInternship): string {
  if (ranked.matchScore >= 85) {
    return `Excellent match (${ranked.matchScore}%). ${ranked.matchReasons[0]}`;
  }
  if (ranked.matchScore >= 65) {
    return `Strong match (${ranked.matchScore}%). ${ranked.matchReasons[0]}`;
  }
  if (ranked.matchScore >= 45) {
    return `Decent match (${ranked.matchScore}%). Review requirements carefully.`;
  }
  return `Lower match (${ranked.matchScore}%). May still be worth exploring.`;
}
