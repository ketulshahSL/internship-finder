import { NextRequest, NextResponse } from "next/server";
import { getOpenAIClient, getModel, isLLMConfigured } from "@/lib/openai";

/**
 * POST /api/form-fill
 * Body: { pageHtml?: string, pageUrl?: string, profile: {...}, coverLetter?: string }
 *
 * Returns a field map the Playwright helper (or the student) can use to fill a form.
 * Never submits — human must confirm.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { pageHtml, pageUrl, profile, coverLetter } = body;

    if (!profile) {
      return NextResponse.json({ error: "profile required" }, { status: 400 });
    }

    const defaults: Record<string, string> = {
      "full name": profile.name || "",
      name: profile.name || "",
      "first name": (profile.name || "").split(" ")[0] || "",
      "last name": (profile.name || "").split(" ").slice(1).join(" ") || "",
      email: profile.email || "",
      university: profile.university || "",
      school: profile.university || "",
      major: profile.major || "",
      "graduation year": String(profile.graduationYear || ""),
      gpa: profile.gpa != null ? String(profile.gpa) : "",
      phone: "",
      linkedin: "",
      portfolio: "",
      "cover letter": coverLetter || "",
      "additional information": coverLetter || profile.bio || "",
    };

    // Heuristic selectors from HTML if provided
    const fieldHints: Array<{
      label: string;
      suggestedValue: string;
      selectorHint?: string;
    }> = [];

    if (typeof pageHtml === "string" && pageHtml.length > 0) {
      const labelRegex =
        /<label[^>]*>([\s\S]*?)<\/label>|<input[^>]+(?:name|id|placeholder)=["']([^"']+)["'][^>]*>/gi;
      let m: RegExpExecArray | null;
      const seen = new Set<string>();
      while ((m = labelRegex.exec(pageHtml)) !== null) {
        const raw = (m[1] || m[2] || "").replace(/<[^>]+>/g, "").trim();
        if (!raw || raw.length > 80) continue;
        const key = raw.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);

        let value = "";
        for (const [k, v] of Object.entries(defaults)) {
          if (key.includes(k) && v) {
            value = v;
            break;
          }
        }
        fieldHints.push({
          label: raw,
          suggestedValue: value,
          selectorHint: m[2] ? `[name="${m[2]}"], #${m[2]}` : undefined,
        });
      }
    }

    // LLM enrichment when available
    if (isLLMConfigured() && pageHtml) {
      try {
        const openai = getOpenAIClient();
        const completion = await openai.chat.completions.create({
          model: getModel(),
          temperature: 0.2,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content: `You map application form fields to student data. Return JSON:
{ "fields": [ { "label": string, "selector": string, "value": string } ] }
Only use values present in the student profile / cover letter. selector should be a CSS selector guess. Do not invent experience.`,
            },
            {
              role: "user",
              content: JSON.stringify({
                profile,
                coverLetter: (coverLetter || "").slice(0, 1500),
                pageUrl,
                htmlSnippet: pageHtml.slice(0, 12000),
              }),
            },
          ],
        });
        const parsed = JSON.parse(
          completion.choices[0]?.message?.content || "{}"
        );
        if (Array.isArray(parsed.fields) && parsed.fields.length) {
          return NextResponse.json({
            fields: parsed.fields,
            source: "llm",
            warning:
              "Review every value before submit. The agent never auto-submits.",
          });
        }
      } catch (e) {
        console.error("LLM form-fill failed:", e);
      }
    }

    // Fallback: defaults list
    const fields =
      fieldHints.length > 0
        ? fieldHints.map((h) => ({
            label: h.label,
            selector: h.selectorHint || "",
            value: h.suggestedValue,
          }))
        : Object.entries(defaults)
            .filter(([, v]) => v)
            .map(([label, value]) => ({ label, selector: "", value }));

    return NextResponse.json({
      fields,
      source: fieldHints.length ? "heuristic" : "profile-defaults",
      warning:
        "Review every value before submit. The agent never auto-submits.",
      pageUrl: pageUrl || null,
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "form-fill failed" },
      { status: 500 }
    );
  }
}
