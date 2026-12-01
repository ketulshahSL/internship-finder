import { NextRequest, NextResponse } from "next/server";
import { getOpenAIClient, getModel, isLLMConfigured } from "@/lib/openai";

/**
 * Accepts multipart form-data with a "file" field (PDF, TXT, or DOCX text).
 * Extracts plain text and optionally uses an LLM to pull structured skills/experience.
 */
export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    const name = file.name.toLowerCase();
    let text = "";

    if (name.endsWith(".txt") || name.endsWith(".md")) {
      text = await file.text();
    } else if (name.endsWith(".pdf")) {
      // unpdf bundles pdf.js for serverless runtimes; pdf-parse loads its
      // pdf.js build via a dynamic require that Vercel's file tracing
      // does not include, so every PDF failed in production.
      try {
        const { extractText } = await import("unpdf");
        const buffer = Buffer.from(await file.arrayBuffer());
        const { text: pdfText } = await extractText(new Uint8Array(buffer), {
          mergePages: true,
        });
        text = pdfText || "";
      } catch (e) {
        console.error("PDF parse failed:", e);
        return NextResponse.json(
          {
            error:
              "Could not parse PDF. Try uploading a .txt export of your resume.",
          },
          { status: 422 }
        );
      }
    } else if (name.endsWith(".doc") || name.endsWith(".docx")) {
      // Lightweight fallback: treat as binary-ish; recommend TXT/PDF for MVP
      text = await file.text();
      if (text.includes("PK") || text.length < 50) {
        return NextResponse.json(
          {
            error:
              "DOCX binary parsing is limited in Phase 2. Please export as PDF or TXT for best results.",
          },
          { status: 422 }
        );
      }
    } else {
      return NextResponse.json(
        { error: "Unsupported file type. Use PDF, TXT, or DOCX." },
        { status: 415 }
      );
    }

    text = text.replace(/\s+/g, " ").trim().slice(0, 12000);

    if (!text || text.length < 40) {
      return NextResponse.json(
        { error: "Could not extract meaningful text from the file." },
        { status: 422 }
      );
    }

    // Structured extraction with LLM when available
    let skills: string[] = [];
    let summary = "";
    let experienceHighlights: string[] = [];
    let candidateName = "";
    let email = "";
    let university = "";
    let major = "";
    let graduationYear: number | undefined;

    if (isLLMConfigured()) {
      try {
        const openai = getOpenAIClient();
        const completion = await openai.chat.completions.create({
          model: getModel(),
          temperature: 0.2,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content: `Extract structured data from a student resume. Return JSON with keys:
- skills: string[] (technical and soft skills, max 20)
- summary: string (2-3 sentence professional summary)
- experienceHighlights: string[] (up to 5 short bullet-style highlights)
- name: string (the candidate's full name as printed at the top, or "")
- email: string (contact email, or "")
- university: string (school name, or "")
- major: string (field of study, or "")
- graduationYear: number (4-digit graduation/expected-graduation year, or null)
Only use information present in the resume.`,
            },
            {
              role: "user",
              content: text.slice(0, 8000),
            },
          ],
        });

        const raw = completion.choices[0]?.message?.content || "{}";
        const parsed = JSON.parse(raw);
        skills = Array.isArray(parsed.skills) ? parsed.skills : [];
        summary = typeof parsed.summary === "string" ? parsed.summary : "";
        experienceHighlights = Array.isArray(parsed.experienceHighlights)
          ? parsed.experienceHighlights
          : [];
        candidateName =
          typeof parsed.name === "string" ? parsed.name.trim() : "";
        email = typeof parsed.email === "string" ? parsed.email.trim() : "";
        university =
          typeof parsed.university === "string" ? parsed.university.trim() : "";
        major = typeof parsed.major === "string" ? parsed.major.trim() : "";
        if (
          typeof parsed.graduationYear === "number" &&
          parsed.graduationYear >= 1900 &&
          parsed.graduationYear <= 2100
        ) {
          graduationYear = Math.floor(parsed.graduationYear);
        }
      } catch (e) {
        console.error("LLM resume parse failed, returning raw text only:", e);
      }
    }

    // Heuristic skill extraction if LLM not available
    if (skills.length === 0) {
      const common = [
        "Python",
        "JavaScript",
        "TypeScript",
        "React",
        "Node.js",
        "SQL",
        "Java",
        "C++",
        "Machine Learning",
        "PyTorch",
        "TensorFlow",
        "Git",
        "AWS",
        "Docker",
        "HTML",
        "CSS",
        "Data Analysis",
        "Excel",
        "Figma",
        "Next.js",
      ];
      skills = common.filter((s) => {
        const escaped = s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        return new RegExp(`(?<!\\w)${escaped}(?!\\w)`, "i").test(text);
      });
    }

    // Heuristic contact/education extraction for anything the LLM missed
    // (or when no LLM key is set). Conservative on purpose: only fill
    // fields with an explicit, unambiguous match.
    if (!email) {
      const m = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
      if (m) email = m[0];
    }
    if (!university) {
      const m = text.match(
        /([A-Z][A-Za-z]+(?:\s[A-Z][A-Za-z]+){0,3}\s(?:University|College)(?:\s+of\s+[A-Z][A-Za-z]+)?)/
      );
      if (m) university = m[1].trim();
    }
    if (!major) {
      const majors = [
        "Computer Science",
        "Electrical Engineering",
        "Mechanical Engineering",
        "Data Science",
        "Information Technology",
        "Computer Engineering",
        "Electronics Engineering",
        "Mathematics",
        "Physics",
        "Business Administration",
        "Economics",
      ];
      const found = majors.find((mj) =>
        new RegExp(`(?<!\\w)${mj}(?!\\w)`, "i").test(text)
      );
      if (found) major = found;
    }
    if (!graduationYear) {
      const m = text.match(
        /(?:graduat\w*|class of|expected(?:\s+graduation)?)\D{0,25}((?:19|20)\d{2})/i
      );
      if (m) {
        const y = parseInt(m[1], 10);
        if (y >= 2024 && y <= 2032) graduationYear = y;
      }
    }
    if (!candidateName) {
      // Resumes usually start with the name. Skip text that is clearly
      // a title or section heading instead.
      const stop = new Set([
        "software", "senior", "junior", "full", "front", "back", "data",
        "product", "project", "curriculum", "resume", "profile", "summary",
        "contact", "education", "experience", "skills", "objective",
      ]);
      const m = text.match(/^([A-Z][a-z]+(?:\s[A-Z][a-z'.-]+){1,2})/);
      if (m && !stop.has(m[1].split(" ")[0].toLowerCase())) {
        candidateName = m[1];
      }
    }

    return NextResponse.json({
      text,
      skills,
      summary,
      experienceHighlights,
      fileName: file.name,
      source: isLLMConfigured() ? "llm+parse" : "heuristic",
      name: candidateName || undefined,
      email: email || undefined,
      university: university || undefined,
      major: major || undefined,
      graduationYear,
    });
  } catch (error) {
    console.error("parse-resume error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to parse resume",
      },
      { status: 500 }
    );
  }
}
