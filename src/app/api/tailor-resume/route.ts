import { NextRequest, NextResponse } from "next/server";
import { getOpenAIClient, getModel, isLLMConfigured } from "@/lib/openai";

/**
 * POST /api/tailor-resume
 * Body: { studentProfile, internship }
 * Returns a tailored resume in plain text. The tailored version only
 * ever uses facts from the student's own resume/profile: it reorders
 * and emphasizes, never invents jobs, skills, dates, or achievements.
 * Without OPENAI_API_KEY a template built from the structured profile
 * is returned instead (same honesty rule).
 */

type Profile = {
  name: string;
  email: string;
  linkedinUrl?: string;
  university: string;
  major: string;
  graduationYear?: number;
  gpa?: number;
  skills: string[];
  preferredLocations: string[];
  bio?: string;
  resumeText?: string;
};

type Job = {
  title: string;
  company: string;
  location: string;
  description: string;
  requirements: string[];
  skills: string[];
};

/** Profile skills ordered by relevance to the job, then the rest. */
function orderSkillsByRelevance(profile: Profile, job: Job): string[] {
  const jobText = [
    job.title,
    job.description,
    (job.requirements || []).join(" "),
    (job.skills || []).join(" "),
  ]
    .join(" ")
    .toLowerCase();
  const matching: string[] = [];
  const rest: string[] = [];
  for (const skill of profile.skills || []) {
    (jobText.includes(skill.toLowerCase()) ? matching : rest).push(skill);
  }
  return [...matching, ...rest];
}

/** Verbatim experience/projects section carried over from the
 *  uploaded resume text, so nothing about work history is reworded
 *  or invented by the template path. */
function extractExperienceSection(resumeText?: string): string {
  if (!resumeText) return "";
  const lines = resumeText.split(/\r?\n/);
  const startRe =
    /^(experience|employment|work history|work experience|professional experience|relevant experience|projects|internships)\b/i;
  const stopRe =
    /^(education|skills|technical skills|certifications|awards|activities|summary|objective|additional information)\b/i;
  let start = -1;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.length > 0 && line.length < 60 && startRe.test(line)) {
      start = i + 1;
      break;
    }
  }
  if (start < 0) return "";
  const out: string[] = [];
  for (let i = start; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.length > 0 && line.length < 60 && stopRe.test(line)) break;
    if (line) out.push(lines[i].trimEnd());
    if (out.join("\n").length > 1800) break;
  }
  return out.join("\n").trim();
}

function buildTemplateResume(profile: Profile, job: Job): string {
  const skills = orderSkillsByRelevance(profile, job);
  const lines: string[] = [];
  lines.push(profile.name);
  const contact = [profile.email, profile.linkedinUrl, profile.preferredLocations[0]]
    .filter(Boolean)
    .join(" | ");
  if (contact) lines.push(contact);
  lines.push("");
  lines.push("SUMMARY");
  lines.push(
    profile.bio ||
      `${profile.major} student at ${profile.university} seeking a ${job.title} role at ${job.company}.`
  );
  lines.push("");
  lines.push("SKILLS");
  lines.push(skills.join(", ") || "See profile.");
  lines.push("");
  lines.push("EDUCATION");
  lines.push(
    `${profile.university} — ${profile.major}` +
      (profile.graduationYear ? `, expected ${profile.graduationYear}` : "") +
      (profile.gpa != null ? `, GPA ${profile.gpa}` : "")
  );
  const experience = extractExperienceSection(profile.resumeText);
  lines.push("");
  lines.push("EXPERIENCE");
  lines.push(
    experience ||
      "See your uploaded resume — add your experience bullets here before sending."
  );
  lines.push("");
  lines.push(
    `Tailored for: ${job.title} at ${job.company} (${job.location}). Built only from your profile and uploaded resume — review before sending.`
  );
  return lines.join("\n");
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { studentProfile, internship } = body as {
      studentProfile: Profile;
      internship: Job;
    };

    if (!studentProfile || !internship) {
      return NextResponse.json(
        { error: "Missing studentProfile or internship" },
        { status: 400 }
      );
    }

    if (!isLLMConfigured()) {
      return NextResponse.json({
        tailoredResume: buildTemplateResume(studentProfile, internship),
        source: "template",
        message:
          "OPENAI_API_KEY not set — used template. Add key to .env.local for AI-tailored resumes.",
      });
    }

    const openai = getOpenAIClient();
    const model = getModel();

    const completion = await openai.chat.completions.create({
      model,
      temperature: 0.3,
      messages: [
        {
          role: "system",
          content: `You are an expert resume writer helping a college student tailor their resume for one specific internship.
Hard rules:
- Use ONLY facts from the student's resume text and profile below. Never invent jobs, employers, titles, dates, degrees, skills, or achievements.
- Reorder and emphasize: put the experience and skills most relevant to this role first, and trim what is least relevant. Do not drop any job the student actually held.
- Keep every employer, title, and date exactly as written in the resume.
- Output plain text only: contact header, summary, skills, experience, education. No markdown, no commentary, no invented summary claims.`,
        },
        {
          role: "user",
          content: `Student profile:
Name: ${studentProfile.name}
Email: ${studentProfile.email}
LinkedIn: ${studentProfile.linkedinUrl || "N/A"}
University: ${studentProfile.university}
Major: ${studentProfile.major}
Graduation year: ${studentProfile.graduationYear ?? "N/A"}
GPA: ${studentProfile.gpa ?? "N/A"}
Skills: ${(studentProfile.skills || []).join(", ")}
Locations: ${(studentProfile.preferredLocations || []).join(", ")}

Resume text:
${(studentProfile.resumeText || "").slice(0, 2500)}

Internship:
Title: ${internship.title}
Company: ${internship.company}
Location: ${internship.location}
Description: ${internship.description}
Requirements: ${(internship.requirements || []).join("; ")}
Desired skills: ${(internship.skills || []).join(", ")}

Write the tailored resume.`,
        },
      ],
    });

    const tailoredResume =
      completion.choices[0]?.message?.content?.trim() ||
      buildTemplateResume(studentProfile, internship);

    return NextResponse.json({
      tailoredResume,
      source: "llm",
      model,
    });
  } catch (error) {
    console.error("tailor-resume error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to tailor resume",
      },
      { status: 500 }
    );
  }
}
