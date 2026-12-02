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
 * Replace mode: the resume belongs to a different person than the
 * profile on screen (different name), or the profile on screen is
 * still the untouched demo placeholder. The old person's values must
 * not survive: every field comes from the parse, defaulting to blank
 * when the parse did not supply it. This is what makes uploading a
 * different resume after logging out (or on a shared browser) show
 * the new person's data instead of the previous owner's.
 */
export function mergeResumeIntoProfile(
  current: StudentProfile,
  data: ParsedResumeData,
  demo: StudentProfile
): StudentProfile {
  const currentName = normName(current.name);
  const parsedName = normName(data.name);
  const demoName = normName(demo.name);

  const isFreshProfile =
    currentName === "" || currentName === demoName;
  const isNewPerson =
    parsedName !== "" && currentName !== "" && parsedName !== currentName;
  const replaceMode = isFreshProfile || isNewPerson;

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
