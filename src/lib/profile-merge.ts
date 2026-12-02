import type { StudentProfile } from "@/types";

/**
 * What /api/parse-resume returns (subset the profile page uses).
 */
export type ParsedResumeData = {
  name?: string;
  email?: string;
  linkedinUrl?: string;
  university?: string;
  major?: string;
  graduationYear?: number;
  gpa?: number;
  skills?: string[];
  summary?: string;
  location?: string;
  text?: string;
  fileName?: string;
};

function normName(s: string | undefined): string {
  return (s ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Merge parsed resume data into the current profile.
 *
 * Conservative mode (same person re-uploading): never overwrite values
 * the student already entered — only fill a field that is blank or
 * still holds the demo placeholder, and union skills.
 *
 * Replace mode: the profile on screen is still the untouched demo
 * placeholder (or blank), or the caller verified the resume belongs
 * to the signed-in user (parsed email matches the account email —
 * the recovery case where a corrupted row must be restored from the
 * owner's own resume). Replace mode must NEVER fire for a foreign
 * resume: a different person's resume must not wipe a real stored
 * profile, so callers pass allowReplaceForDifferentName only after
 * the identity check in src/lib/resume-guard.ts clears it. The
 * default is blocked.
 */
export type MergeResumeOptions = {
  allowReplaceForDifferentName?: boolean;
};

export function mergeResumeIntoProfile(
  current: StudentProfile,
  data: ParsedResumeData,
  demo: StudentProfile,
  options?: MergeResumeOptions
): StudentProfile {
  const currentName = normName(current.name);
  const parsedName = normName(data.name);
  const demoName = normName(demo.name);

  const isFreshProfile =
    currentName === "" || currentName === demoName;
  const isNewPerson =
    parsedName !== "" && currentName !== "" && parsedName !== currentName;
  const replaceMode =
    isFreshProfile ||
    (isNewPerson && options?.allowReplaceForDifferentName === true);

  const pick = <T,>(
    field: keyof StudentProfile,
    extracted: T | undefined,
    fallback: T
  ): T =>
    extracted !== undefined &&
    (fallback === undefined ||
      fallback === "" ||
      (demo as unknown as Record<string, unknown>)[field as string] ===
        fallback)
      ? extracted
      : fallback;

  if (replaceMode) {
    return {
      ...current,
      resumeFileName: data.fileName,
      resumeText: data.text,
      name: data.name ?? "",
      email: data.email ?? "",
      linkedinUrl: data.linkedinUrl ?? "",
      university: data.university ?? "",
      major: data.major ?? "",
      graduationYear: data.graduationYear,
      gpa: data.gpa,
      skills: [...(data.skills ?? [])],
      preferredLocations: data.location ? [data.location] : [],
      preferredIndustries: [],
      remotePreference: demo.remotePreference,
      bio: data.summary,
    };
  }

  // Conservative mode: same person.
  const mergedSkills = Array.from(
    new Set([...(current.skills || []), ...(data.skills || [])])
  );

  return {
    ...current,
    resumeFileName: data.fileName,
    resumeText: data.text,
    skills: mergedSkills,
    bio:
      current.bio && current.bio !== demo.bio
        ? current.bio
        : data.summary || current.bio,
    name: pick("name", data.name, current.name),
    email: pick("email", data.email, current.email),
    linkedinUrl: pick("linkedinUrl", data.linkedinUrl, current.linkedinUrl),
    university: pick("university", data.university, current.university),
    major: pick("major", data.major, current.major),
    graduationYear: pick(
      "graduationYear",
      data.graduationYear,
      current.graduationYear
    ),
    gpa: pick("gpa", data.gpa, current.gpa),
    preferredLocations:
      data.location &&
      (current.preferredLocations.length === 0 ||
        JSON.stringify(current.preferredLocations) ===
          JSON.stringify(demo.preferredLocations))
        ? [data.location]
        : current.preferredLocations,
  };
}
