import type { StudentProfile } from "@/types";

/**
 * Indeed + Handshake profile-setup guidance built from the student's
 * own resume/profile data. We cannot read their Indeed or Handshake
 * pages (no public API for either, and both block automated access),
 * so everything here is generated from data the student already gave
 * us, plus a checklist they work through on each site itself.
 */

export type JobBoardSuggestions = {
  headline: string;
  about: string;
  skillsToFeature: string[];
  checklist: { id: string; label: string; detail: string }[];
  profileUrl: string;
};

function firstSentence(text: string): string {
  const m = text.match(/[^.!?]+[.!?]/);
  return (m ? m[0] : text).trim();
}

function seekingLine(profile: StudentProfile, year: number | undefined): string {
  const industries = profile.preferredIndustries ?? [];
  return year
    ? `I'm currently looking for ${year} internship opportunities${
        industries.length > 0 ? ` in ${industries[0]}` : ""
      } where I can contribute and keep learning.`
    : "I'm currently looking for internship opportunities where I can contribute and keep learning.";
}

function aboutFromProfile(
  profile: StudentProfile,
  year: number | undefined,
  seeking: string
): string {
  const major = (profile.major || "").trim();
  const university = (profile.university || "").trim();
  const skills = profile.skills ?? [];
  if (profile.bio?.trim()) {
    return `${firstSentence(profile.bio)} ${seeking} Let's connect!`;
  }
  if (major || university) {
    return `I'm a${major ? ` ${major} student` : " student"}${
      university ? ` at ${university}` : ""
    }${year ? ` (Class of ${year})` : ""}${
      skills.length > 0
        ? `, working with ${skills.slice(0, 4).join(", ")}.`
        : "."
    } ${seeking} Let's connect!`;
  }
  return `${seeking} Let's connect!`;
}

function remotePreferenceLabel(
  pref: StudentProfile["remotePreference"]
): string {
  switch (pref) {
    case "remote":
      return "remote roles";
    case "hybrid":
      return "hybrid roles";
    case "onsite":
      return "on-site roles";
    default:
      return "remote, hybrid, and on-site roles";
  }
}

export function buildIndeedSuggestions(
  profile: StudentProfile
): JobBoardSuggestions {
  const major = (profile.major || "").trim();
  const university = (profile.university || "").trim();
  const year = profile.graduationYear;
  const skills = profile.skills ?? [];
  const locations = profile.preferredLocations ?? [];
  const companies = profile.targetCompanies ?? [];

  // Headline: role + top skills + what they're seeking.
  const parts: string[] = [];
  if (major) parts.push(`${major} Student`);
  if (skills.length > 0) parts.push(skills.slice(0, 3).join(" · "));
  parts.push(
    year ? `Seeking ${year} Internships` : "Seeking Internships"
  );
  const headline = parts.join(" | ") || "Student seeking internships";

  const about = aboutFromProfile(profile, year, seekingLine(profile, year));

  const checklist: JobBoardSuggestions["checklist"] = [
    {
      id: "headline",
      label: "Use the headline suggested above",
      detail:
        "Indeed shows your headline in search results — put your role and top skills in it, not just your school name.",
    },
    {
      id: "summary",
      label: "Fill in your Indeed summary",
      detail:
        "Copy the draft above and make it yours. A few short sentences about what you're studying and looking for is enough.",
    },
    {
      id: "skills",
      label: "Add your skills",
      detail:
        "Start with the skills listed above — these are the ones your resume already proves.",
    },
    {
      id: "resume",
      label: "Upload your resume and make it searchable",
      detail:
        "Upload the same resume you used here, then set it to searchable/visible so employers can find you — not just private.",
    },
    {
      id: "location",
      label: "Set your location and work preferences",
      detail: `Add ${locations.length > 0 ? locations.join(", ") : "the places you'd work"} and mark yourself open to ${remotePreferenceLabel(profile.remotePreference)} so the right roles find you.`,
    },
    {
      id: "alerts",
      label: "Turn on job alerts",
      detail: `Save a search for ${major ? `${major} intern` : "intern"} roles${locations.length > 0 ? ` in ${locations[0]}` : ""} and get new postings by email.`,
    },
    {
      id: "reviews",
      label: "Read employer reviews before you apply",
      detail:
        "Check ratings and reviews on the company's Indeed page — pay, culture, and interview experiences from people who worked there.",
    },
    {
      id: "track",
      label: "Track every application",
      detail:
        "Indeed's My Jobs / Applied list shows where you stand. Check it weekly and follow up on roles you haven't heard back on.",
    },
    {
      id: "complete",
      label: "Fill in every profile section",
      detail:
        "Education, work history, and certifications — complete profiles show up more in employer searches.",
    },
  ];

  if (companies.length > 0) {
    checklist.push({
      id: "follow",
      label: `Follow your target companies: ${companies.join(", ")}`,
      detail:
        "Following them shows their new postings first and tells you when they're hiring.",
    });
  }

  return {
    headline,
    about,
    skillsToFeature: skills.slice(0, 6),
    checklist,
    profileUrl: "https://www.indeed.com",
  };
}

export function buildHandshakeSuggestions(
  profile: StudentProfile
): JobBoardSuggestions {
  const major = (profile.major || "").trim();
  const university = (profile.university || "").trim();
  const year = profile.graduationYear;
  const skills = profile.skills ?? [];
  const locations = profile.preferredLocations ?? [];
  const industries = profile.preferredIndustries ?? [];
  const companies = profile.targetCompanies ?? [];
  const gpa = profile.gpa;

  // Headline: short and student-focused — Handshake shows it to
  // employers browsing student profiles.
  const parts: string[] = [];
  if (major) parts.push(`${major} Student`);
  if (university) parts.push(university);
  parts.push(
    year ? `Seeking ${year} Internships` : "Seeking Internships"
  );
  const headline = parts.join(" | ") || "Student seeking internships";

  // About: shorter than the Indeed version — two or three sentences.
  const seeking = seekingLine(profile, year);
  const about = profile.bio?.trim()
    ? `${firstSentence(profile.bio)} ${seeking}`
    : major || university
      ? `I'm a${major ? ` ${major} student` : " student"}${
          university ? ` at ${university}` : ""
        }${year ? ` (Class of ${year})` : ""}${
          skills.length > 0
            ? `, working with ${skills.slice(0, 3).join(", ")}.`
            : "."
        } ${seeking}`
      : seeking;

  const checklist: JobBoardSuggestions["checklist"] = [
    {
      id: "photo",
      label: "Add a clear headshot photo",
      detail:
        "Employers browsing student profiles notice photos first. Plain background, face clearly visible.",
    },
    {
      id: "education",
      label: "Complete your Education section",
      detail: `School, major, and expected graduation year${gpa ? ` — include your ${gpa} GPA` : ""}. Add relevant coursework or projects if you have them.`,
    },
    {
      id: "skills",
      label: "Add your skills",
      detail:
        "Start with the skills listed above — these are the ones your resume already proves.",
    },
    {
      id: "interests",
      label: "Set your career interests",
      detail: `Add the roles and places you're open to${industries.length > 0 ? ` — for example ${industries[0]}` : ""}${locations.length > 0 ? `, in ${locations.join(", ")}` : ""}. Employers filter by these.`,
    },
    {
      id: "resume",
      label: "Upload your resume as a document",
      detail:
        "Upload the same resume you used here so employers and your career center see the same story.",
    },
    {
      id: "visibility",
      label: "Make your profile visible to employers",
      detail:
        "In your privacy settings, allow employers to view your profile — hidden profiles don't get recruiter messages.",
    },
    {
      id: "alerts",
      label: "Save searches and turn on alerts",
      detail: `Save a search for ${major ? `${major} intern` : "intern"} roles${locations.length > 0 ? ` in ${locations[0]}` : ""} so new postings come to you.`,
    },
    {
      id: "appointment",
      label: "Book a career-center appointment",
      detail:
        "Most schools book advising, resume reviews, and mock interviews through Handshake — grab a slot before recruiting season peaks.",
    },
  ];

  if (companies.length > 0) {
    checklist.push({
      id: "follow",
      label: `Follow your target companies: ${companies.join(", ")}`,
      detail:
        "Following them shows their jobs and events in your feed — and recruiters notice engaged followers.",
    });
  }

  checklist.push({
    id: "events",
    label: "RSVP to a career fair or employer event",
    detail:
      "Employers track who shows up. One event can matter more than ten cold applications.",
  });

  return {
    headline,
    about,
    skillsToFeature: skills.slice(0, 6),
    checklist,
    profileUrl: "https://joinhandshake.com",
  };
}
