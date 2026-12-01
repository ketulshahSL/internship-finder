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
      // pdf-parse works in Node; dynamic import to avoid edge issues
      try {
        const buffer = Buffer.from(await file.arrayBuffer());
        const pdfParse = (await import("pdf-parse")).default as (
          buf: Buffer
        ) => Promise<{ text: string }>;
        const data = await pdfParse(buffer);
        text = data.text || "";
      } catch (e) {
        console.error("pdf-parse failed:", e);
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

    return NextResponse.json({
      text,
      skills,
      summary,
      experienceHighlights,
      fileName: file.name,
      source: isLLMConfigured() ? "llm+parse" : "heuristic",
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
