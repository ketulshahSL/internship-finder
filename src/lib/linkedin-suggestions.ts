import type { StudentProfile } from "@/types";

/**
 * LinkedIn improvement suggestions built from the student's own
 * resume/profile data. We cannot read their LinkedIn page
 * (LinkedIn blocks automated access and has no API for it), so
 * everything here is generated from data the student already gave
 * us, plus a checklist they work through on LinkedIn itself.
 */

export type LinkedinSuggestions = {
  headline: string;
  about: string;
  skillsToFeature: string[];
  checklist: { id: string; label: string; detail: string }[];
};

function firstSentence(text: string): string {
  const m = text.match(/[^.!?]+[.!?]/);
  return (m ? m[0] : text).trim();
}

export function buildLinkedinSuggestions(
  profile: StudentProfile
): LinkedinSuggestions {
  const major = (profile.major || "").trim();
  const university = (profile.university || "").trim();
  const year = profile.graduationYear;
  const skills = profile.skills ?? [];
  const industries = profile.preferredIndustries ?? [];
  const companies = profile.targetCompanies ?? [];

  // Headline: role + school + top skills + what they're seeking.
  const parts: string[] = [];
  if (major) parts.push(`${major} Student`);
  if (university) parts.push(university);
  if (skills.length > 0) parts.push(skills.slice(0, 3).join(" · "));
  parts.push(
    year ? `Seeking ${year} Internships` : "Seeking Internships"
  );
  const headline = parts.join(" | ") || "Student seeking internships";

  // About: their own bio first when present, then a seeking line.
  const seekingLine = year
    ? `I'm currently looking for ${year} internship opportunities${
        industries.length > 0 ? ` in ${industries[0]}` : ""
      } where I can contribute and keep learning.`
    : "I'm currently looking for internship opportunities where I can contribute and keep learning.";
  const about = profile.bio?.trim()
    ? `${firstSentence(profile.bio)} ${seekingLine} Let's connect!`
    : major || university
      ? `I'm a${major ? ` ${major} student` : " student"}${
          university ? ` at ${university}` : ""
        }${year ? ` (Class of ${year})` : ""}${
          skills.length > 0
            ? `, working with ${skills.slice(0, 4).join(", ")}.`
            : "."
        } ${seekingLine} Let's connect!`
      : `${seekingLine} Let's connect!`;

  const checklist: LinkedinSuggestions["checklist"] = [
    {
      id: "photo",
      label: "Add a clear headshot photo",
      detail:
        "A plain background, face clearly visible. Profiles with a photo get far more views.",
    },
    {
      id: "headline",
      label: "Use the headline suggested above",
      detail:
        "Recruiters search by skills and role — put both in the headline, not just your school name.",
    },
    {
      id: "about",
      label: "Fill in the About section",
      detail:
        "Copy the draft above and make it yours. Two or three short paragraphs is enough.",
    },
    {
      id: "experience",
      label: "Mirror every resume role on LinkedIn",
      detail:
        "Same titles and dates as your resume, with 2–3 bullet points each about what you did and what happened.",
    },
    {
      id: "skills",
      label: "Add at least 5 skills",
      detail:
        "Start with the skills listed above — these are the ones your resume already proves.",
    },
    {
      id: "education",
      label: "Complete the Education section",
      detail:
        "School, major, and expected graduation year. Add relevant coursework or projects if you have them.",
    },
    {
      id: "open-to",
      label: "Turn on “Open to work” for internships",
      detail:
        "On your profile, set Open to → Internships, and add the locations you listed here.",
    },
    {
      id: "url",
      label: "Claim a custom profile URL",
      detail:
        "Edit your public profile URL to linkedin.com/in/yourname so it looks clean on a resume.",
    },
  ];

  if (companies.length > 0) {
    checklist.push({
      id: "follow",
      label: `Follow your target companies: ${companies.join(", ")}`,
      detail:
        "Following them shows their jobs and posts in your feed — and recruiters notice engaged followers.",
    });
  }

  checklist.push({
    id: "connections",
    label: "Build to 50+ connections",
    detail:
      "Classmates, professors, past coworkers, and people you meet at events. A bigger network surfaces more jobs.",
  });

  return {
    headline,
    about,
    skillsToFeature: skills.slice(0, 6),
    checklist,
  };
}
