import { NextRequest, NextResponse } from "next/server";
import { getOpenAIClient, getModel, isLLMConfigured } from "@/lib/openai";
import {
  KNOWN_MAJORS,
  RESUME_SKILLS,
  matchKnownSkills,
} from "@/lib/skills";

// Header lines pack name + city + contact details onto one line after
// whitespace normalization ("Ronit Shah Plano, TX ronit@..."), so a
// naive "first 2-3 Title Case words" match swallows the city into the
// name. Trim trailing words the location pattern or the email address
// expose as not part of the name.
function extractCandidateName(text: string, email: string): string {
  const stop = new Set([
    "software", "senior", "junior", "full", "front", "back", "data",
    "product", "project", "curriculum", "resume", "profile", "summary",
    "contact", "education", "experience", "skills", "objective", "student",
  ]);
  const titleCase = text.match(/^([A-Z][a-z]+(?:\s[A-Z][a-z'.-]+){1,2})/);
  const allCaps = text.match(
    /^([A-Z][A-Z'.-]{1,}(?:\s[A-Z][A-Z'.-]{1,}){1,2})/
  );
  const m = titleCase || allCaps;
  if (!m || stop.has(m[1].split(" ")[0].toLowerCase())) return "";
  let name =
    allCaps && !titleCase
      ? m[1].toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase())
      : m[1];
  const rest = text.slice(m[0].length);
  // A trailing city word: the text right after the name starts with a
  // comma + state code, or a bare state code ("... Shah Plano, TX").
  const words = name.split(" ");
  if (words.length > 2 && /(^\s*,\s*[A-Z]{2}\b)|(^\s+[A-Z]{2}\b)/.test(rest)) {
    words.pop();
    name = words.join(" ");
  }
  // Email cross-check: keep the leading run of name words that appear
  // in the email local part ("ronitkshah06" supports Ronit + Shah,
  // not Plano). Only applied when it supports the first word and at
  // least two words — otherwise the email may not contain the name.
  const local =
    email.split("@")[0]?.toLowerCase().replace(/[^a-z]/g, "") ?? "";
  if (local.length >= 4) {
    const supported = (w: string) =>
      w.length >= 2 ? local.includes(w.toLowerCase()) : true;
    const parts = name.split(" ");
    if (parts.length >= 2 && supported(parts[0])) {
      const kept: string[] = [];
      for (const w of parts) {
        if (supported(w)) kept.push(w);
        else break;
      }
      if (kept.length >= 2) name = kept.join(" ");
    }
  }
  return name;
}

// School names span several words ("The University of Texas at
// Dallas"), which a single regex keeps truncating to "The
// University". Expand a token window around University/College
// instead, stopping at degree words, months, and separators.
function extractUniversity(text: string): string {
  const tokens = text.split(/\s+/);
  const connectors = new Set(["of", "at", "the", "a", "&", "and", "for"]);
  // A bare two-letter state code after a school name is a location
  // suffix ("Dallas, TX"), never part of the name itself.
  const US_STATES = new Set([
    "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "FL", "GA", "HI", "ID",
    "IL", "IN", "IA", "KS", "KY", "LA", "ME", "MD", "MA", "MI", "MN", "MS",
    "MO", "MT", "NE", "NV", "NH", "NJ", "NM", "NY", "NC", "ND", "OH", "OK",
    "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV",
    "WI", "WY", "DC",
  ]);
  const stopRight = new Set([
    "bachelor", "bachelors", "master", "masters", "doctorate", "associate",
    "degree", "diploma", "major", "minor", "gpa", "graduated", "graduation",
    "expected", "relevant", "coursework", "education", "experience",
    "skills", "certification", "jan", "feb", "mar", "apr", "may", "jun",
    "jul", "aug", "sep", "sept", "oct", "nov", "dec",
  ]);
  const clean = (t: string) => t.replace(/[,;:.]+$/, "");
  for (let i = 0; i < tokens.length; i++) {
    const tok = clean(tokens[i]);
    if (!/^(University|College|Institute|School)$/.test(tok)) continue;
    let start = i;
    while (start > 0 && start > i - 2) {
      const prev = clean(tokens[start - 1]);
      if (/^[A-Z][a-z]+$/.test(prev) || /^[A-Z]&[A-Z]$/.test(prev)) start--;
      else break;
    }
    let end = i;
    while (end + 1 < tokens.length && end - i < 6) {
      const raw = tokens[end + 1];
      if (/[@|•·]/.test(raw)) break;
      const next = clean(raw);
      const low = next.toLowerCase();
      if (stopRight.has(low)) break;
      if (US_STATES.has(next)) break;
      if (
        connectors.has(low) ||
        /^[A-Z][a-z]+$/.test(next) ||
        (/^[A-Z]+$/.test(next) && next.length <= 4)
      ) {
        end++;
      } else break;
    }
    const words = tokens.slice(start, end + 1).map(clean);
    // "The University of Texas at Dallas, Dallas, TX": the trailing
    // city duplicates a word already in the name and is followed by a
    // state code, so it is the location, not part of the school name.
    const after = end + 1 < tokens.length ? clean(tokens[end + 1]) : "";
    if (US_STATES.has(after) && words.length > 2) {
      const last = words[words.length - 1].toLowerCase();
      if (words.slice(0, -1).some((w) => w.toLowerCase() === last)) {
        words.pop();
      }
    }
    while (
      words.length > 1 &&
      connectors.has(words[words.length - 1].toLowerCase())
    )
      words.pop();
    if (words.length < 2) continue;
    const joined = words.join(" ");
    if (/high school|middle school/i.test(joined)) continue;
    return joined;
  }
  return "";
}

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
    } else if (name.endsWith(".docx")) {
      // Real Word parsing via mammoth (raw text from the OOXML zip).
      try {
        const { extractRawText } = await import("mammoth");
        const buffer = Buffer.from(await file.arrayBuffer());
        const { value } = await extractRawText({ buffer });
        text = value || "";
      } catch (e) {
        console.error("DOCX parse failed:", e);
        return NextResponse.json(
          {
            error:
              "Could not read this Word file. Try exporting it as PDF or TXT.",
          },
          { status: 422 }
        );
      }
    } else if (name.endsWith(".doc")) {
      // Legacy binary .doc (OLE) has no lightweight parser; ask for a
      // modern export instead of silently returning garbage.
      return NextResponse.json(
        {
          error:
            "Older .doc files can't be read. Please save the resume as .docx, PDF, or TXT and upload again.",
        },
        { status: 422 }
      );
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
    let linkedinUrl = "";
    let university = "";
    let major = "";
    let graduationYear: number | undefined;
    let gpa: number | undefined;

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
      const found = matchKnownSkills(text, RESUME_SKILLS);
      const knownSkillSet = new Set(
        RESUME_SKILLS.map((s) => s.toLowerCase())
      );
      // Also parse the resume's own Skills section, so tools that are
      // not in the list above still get picked up. Items that match a
      // known skill are kept even when they contain a filtered word
      // ("Project Management", "Risk Management").
      const section = text.match(
        /(?:skills?\s*[:\-\u2013\u2014]|(?:(?:technical|core)\s+competencies|competencies|technologies|expertise)\b[^:]{0,60}[:\-\u2013\u2014])\s*(.{20,600}?)(?=\s(?:experience|education|projects?|work history|certifications|awards|summary|objective|contact|earlier career)\b|$)/i
      );
      const sectionSkills: string[] = [];
      if (section) {
        for (const raw of section[1].split(/[,;\u2022\u00b7|/\n]/)) {
          const t = raw.trim().replace(/^[\u2022\-*]\s*/, "");
          if (t.length < 2 || t.length > 35) continue;
          if (t.split(/\s+/).length > 4) continue;
          if (/[.!?]$/.test(t)) continue;
          if (t.includes("&") || t.includes("(") || t.includes(")")) continue;
          if (knownSkillSet.has(t.toLowerCase())) {
            sectionSkills.push(t);
            continue;
          }
          if (/\b(years?|experience|proficient|knowledge|ability|familiar|strong|working|excellent|built|developed|managed|led|strategy|governance|leadership|management|planning|transformation|delivery|oversight)\b/i.test(t)) continue;
          if (/^\d+$/.test(t)) continue;
          sectionSkills.push(t);
        }
      }
      const seen = new Set<string>();
      skills = [...sectionSkills, ...found]
        .filter((s) => {
          const k = s.toLowerCase();
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        })
        .slice(0, 40);
    }

    // Heuristic contact/education extraction for anything the LLM missed
    // (or when no LLM key is set). Conservative on purpose: only fill
    // fields with an explicit, unambiguous match.
    if (!email) {
      const m = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
      if (m) email = m[0];
    }
    if (!linkedinUrl) {
      const m = text.match(
        /(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[A-Za-z0-9\-_./%]+/i
      );
      if (m) linkedinUrl = m[0].replace(/[.,;:)]+$/, "").replace(/\/$/, "");
    }
    if (!university) {
      university = extractUniversity(text);
    }
    if (!university) {
      const m = text.match(
        /(?:[A-Z][a-z]+(?:\s[A-Z][a-z]+){0,3}\s(?:University|College)|(?:University|College)\s+of\s+[A-Z][a-z]+(?:\s[A-Z][a-z]+)?)/
      );
      if (m) university = m[0].trim();
    }
    if (!major) {
      const found = KNOWN_MAJORS.find((mj) =>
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
        if (y >= 1950 && y <= 2032) graduationYear = y;
      }
    }
    if (!graduationYear) {
      // Fallback: a year inside the Education section, e.g.
      // "B.S., Electrical Engineering | Kansas State University | Dec 1996".
      // Prefer a month+year ("Dec 1996"), else the last year in the block.
      const edu =
        text.match(
          /education\b(.{0,200}?)(?=\b(?:experience|skills|projects?|work history|certifications|awards|summary|objective|earlier career|contact)\b|$)/i
        ) || text.match(/education\b(.{0,200})/i);
      if (edu) {
        const block = edu[1];
        const monthYear = block.match(
          /\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+((?:19|20)\d{2})\b/i
        );
        if (monthYear) {
          const y = parseInt(monthYear[1], 10);
          if (y >= 1950 && y <= 2032) graduationYear = y;
        } else {
          const years = [...block.matchAll(/\b((?:19|20)\d{2})\b/g)]
            .map((y) => parseInt(y[1], 10))
            .filter((y) => y >= 1950 && y <= 2032);
          if (years.length > 0) graduationYear = years[years.length - 1];
        }
      }
    }
    if (!gpa) {
      const m = text.match(/\bGPA\b\s*[:\-]?\s*([0-4]\.\d{1,2})\b/i);
      if (m) gpa = parseFloat(m[1]);
    }
    if (!candidateName) {
      candidateName = extractCandidateName(text, email);
    }

    // Location from the contact header ("Plano, TX") — only the first
    // 300 characters, so job locations further down don't leak in.
    let location = "";
    {
      const m = text
        .slice(0, 300)
        .match(/([A-Z][a-z]+(?:\s[A-Z][a-z]+){0,2},\s[A-Z]{2})\b/);
      if (m) {
        location = m[1];
        // A surname or corporate word can glue onto the city
        // ("Shah Plano, TX", "Technology Plano, TX") — drop leading
        // words that are part of the candidate's name or corporate.
        const corp = new Set([
          "technology", "engineering", "solutions", "systems",
          "services", "consulting", "global", "digital", "enterprise",
          "technical", "leadership", "software", "group", "labs",
          "industries", "partners", "company",
        ]);
        const nameWords = new Set(
          candidateName.toLowerCase().split(/\s+/).filter(Boolean)
        );
        const comma = location.indexOf(",");
        const words = location.slice(0, comma).split(" ");
        while (
          words.length > 1 &&
          (corp.has(words[0].toLowerCase()) ||
            nameWords.has(words[0].toLowerCase()))
        ) {
          words.shift();
        }
        location = `${words.join(" ")}${location.slice(comma)}`;
      }
    }

    // No LLM summary? Build a short bio from the extracted facts so the
    // profile's bio still gets filled in.
    if (!summary) {
      const creds = [
        major,
        university,
        graduationYear ? `Class of ${graduationYear}` : "",
      ]
        .filter(Boolean)
        .join(" \u00b7 ");
      const skillBit = skills.length
        ? ` Skilled in ${skills.slice(0, 5).join(", ")}.`
        : "";
      const built = `${creds ? creds + "." : ""}${skillBit}`.trim();
      if (built.length >= 20) summary = built.slice(0, 240);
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
      linkedinUrl: linkedinUrl || undefined,
      university: university || undefined,
      major: major || undefined,
      graduationYear,
      gpa,
      location: location || undefined,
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
