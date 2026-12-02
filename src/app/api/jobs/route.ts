import { NextRequest, NextResponse } from "next/server";
import { fetchLiveInternships } from "@/lib/jobs/sources";
import { mockInternships } from "@/lib/mock-data";

// Always run dynamically on the server (no static cache of empty live results)
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/jobs?live=1&companies=AT&T,Texas Instruments
 * Returns live Remotive + Greenhouse jobs when available, plus
 * early-career roles from the named companies' own job boards
 * (Greenhouse/Lever, up to 5 companies).
 * Demo only if live returns nothing.
 * ?debug=1 includes fetch diagnostics.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const live = searchParams.get("live") !== "0";
  const debugFlag = searchParams.get("debug") === "1";
  const targetCompanies = (searchParams.get("companies") || "")
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean)
    .slice(0, 5);

  try {
    if (!live) {
      return NextResponse.json({
        jobs: mockInternships,
        sources: ["Demo"],
        count: mockInternships.length,
      });
    }

    const { jobs, sources, debug } = await fetchLiveInternships({
      includeMock: true,
      mock: mockInternships,
      targetCompanies,
    });

    return NextResponse.json({
      jobs,
      sources,
      count: jobs.length,
      fetchedAt: new Date().toISOString(),
      ...(debugFlag ? { debug } : {}),
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json(
      {
        jobs: mockInternships,
        sources: ["Demo (fallback)"],
        count: mockInternships.length,
        error: e instanceof Error ? e.message : "Fetch failed",
      },
      { status: 200 }
    );
  }
}
