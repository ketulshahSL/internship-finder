"use client";

import { RankedInternship } from "@/types";
import Link from "next/link";

interface Props {
  internship: RankedInternship;
  onSave?: (id: string) => void;
  isSaved?: boolean;
}

function EmploymentBadge({ kind }: { kind?: string }) {
  const k = kind || "other";
  if (k === "intern") {
    return (
      <span className="inline-flex items-center rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-medium text-violet-800">
        Intern
      </span>
    );
  }
  if (k === "co-op") {
    return (
      <span className="inline-flex items-center rounded-full bg-fuchsia-100 px-2.5 py-0.5 text-xs font-medium text-fuchsia-800">
        Co-op
      </span>
    );
  }
  if (k === "contract") {
    return (
      <span className="inline-flex items-center rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-medium text-sky-800">
        Contract
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700">
      Full-time
    </span>
  );
}

export default function InternshipCard({
  internship,
  onSave,
  isSaved = false,
}: Props) {
  const scoreColor =
    internship.matchScore >= 80
      ? "bg-emerald-100 text-emerald-800"
      : internship.matchScore >= 60
        ? "bg-amber-100 text-amber-800"
        : "bg-zinc-100 text-zinc-700";

  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-semibold text-zinc-900 text-lg truncate">
              {internship.title}
            </h3>
            <EmploymentBadge kind={internship.employmentKind} />
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${scoreColor}`}
            >
              {internship.matchScore}% match
            </span>
          </div>
          <p className="text-zinc-600 mt-0.5">
            {internship.company} · {internship.location}
            {internship.remote && (
              <span className="ml-2 text-indigo-600 text-sm">Remote OK</span>
            )}
          </p>
        </div>
      </div>

      <p className="mt-3 text-sm text-zinc-600 line-clamp-2">
        {internship.description}
      </p>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {internship.skills.slice(0, 5).map((skill) => (
          <span
            key={skill}
            className="inline-flex items-center rounded-md bg-zinc-100 px-2 py-0.5 text-xs text-zinc-700"
          >
            {skill}
          </span>
        ))}
      </div>

      {internship.matchReasons.length > 0 && (
        <div className="mt-3 text-sm text-zinc-500">
          <span className="font-medium text-zinc-700">Why it matches: </span>
          {internship.matchReasons[0]}
        </div>
      )}

      <div className="mt-4 flex items-center gap-2">
        <a
          href={internship.applicationUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700 transition-colors"
        >
          Apply on site
        </a>
        <button
          onClick={() => onSave?.(internship.id)}
          className={`inline-flex items-center rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors ${
            isSaved
              ? "border-indigo-200 bg-indigo-50 text-indigo-700"
              : "border-zinc-300 text-zinc-700 hover:bg-zinc-50"
          }`}
        >
          {isSaved ? "Saved" : "Save"}
        </button>
        <Link
          href={`/internships/${internship.id}`}
          className="ml-auto text-sm text-indigo-600 hover:text-indigo-800 font-medium"
        >
          Details →
        </Link>
      </div>
    </div>
  );
}
