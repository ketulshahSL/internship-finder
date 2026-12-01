import { NextRequest, NextResponse } from "next/server";
import { getOpenAIClient, getModel, isLLMConfigured } from "@/lib/openai";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      studentProfile,
      internship,
      tone = "professional",
    } = body;

    if (!studentProfile || !internship) {
      return NextResponse.json(
        { error: "Missing studentProfile or internship" },
        { status: 400 }
      );
    }

    if (!isLLMConfigured()) {
      const letter = buildTemplateLetter(studentProfile, internship);
      return NextResponse.json({
        coverLetter: letter,
        source: "template",
        message:
          "OPENAI_API_KEY not set — used template. Add key to .env.local for AI letters.",
      });
    }

    const openai = getOpenAIClient();
    const model = getModel();

    const toneInstruction =
      tone === "enthusiastic"
        ? "Write in an enthusiastic, energetic tone while remaining professional."
        : tone === "concise"
          ? "Keep it to under 250 words. No fluff."
          : "Use a polished, professional tone.";

    const completion = await openai.chat.completions.create({
      model,
      temperature: 0.6,
      messages: [
        {
          role: "system",
          content: `You are an expert career coach helping a college student write a tailored internship cover letter.
${toneInstruction}
Rules:
- Reference specific skills and experiences from the student's profile that match the role.
- Mention the company and role by name.
- Keep it to 3 short paragraphs plus greeting and closing.
- Do not invent experience the student did not provide.
- Output only the letter text, no markdown or commentary.`,
        },
        {
          role: "user",
          content: `Student:
Name: ${studentProfile.name}
Email: ${studentProfile.email}
University: ${studentProfile.university}
Major: ${studentProfile.major}
Graduation year: ${studentProfile.graduationYear}
Skills: ${(studentProfile.skills || []).join(", ")}
Bio: ${studentProfile.bio || "N/A"}
Resume excerpt: ${(studentProfile.resumeText || "").slice(0, 1500)}

Internship:
Title: ${internship.title}
Company: ${internship.company}
Location: ${internship.location}
Description: ${internship.description}
Requirements: ${(internship.requirements || []).join("; ")}
Desired skills: ${(internship.skills || []).join(", ")}

Write the cover letter.`,
        },
      ],
    });

    const coverLetter =
      completion.choices[0]?.message?.content?.trim() ||
      buildTemplateLetter(studentProfile, internship);

    return NextResponse.json({
      coverLetter,
      source: "llm",
      model,
    });
  } catch (error) {
    console.error("generate-cover-letter error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to generate cover letter",
      },
      { status: 500 }
    );
  }
}

function buildTemplateLetter(
  student: {
    name: string;
    email: string;
    university: string;
    major: string;
    graduationYear: number;
    skills: string[];
    bio?: string;
  },
  internship: { title: string; company: string }
) {
  return `Dear ${internship.company} Hiring Team,

I am a ${student.major} student at ${student.university} (Class of ${student.graduationYear}) and I am excited to apply for the ${internship.title} position.

${student.bio || "I am passionate about building technology that makes a real impact."} My relevant skills include ${(student.skills || []).slice(0, 5).join(", ")}.

I would welcome the chance to discuss how I can contribute to ${internship.company}. Thank you for your time and consideration.

Sincerely,
${student.name}
${student.email}`;
}
