"use client";

import { useMemo, useState } from "react";
import type { StudentProfile } from "@/types";
import {
  buildHandshakeSuggestions,
  buildIndeedSuggestions,
  type JobBoardSuggestions,
} from "@/lib/job-board-suggestions";

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          // Clipboard unavailable (permissions): the text is
          // selectable, so the student can copy it manually.
        }
      }}
      className="rounded-lg border border-zinc-300 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
    >
      {copied ? "Copied ✓" : label}
    </button>
  );
}

function BoardSection({
  title,
  intro,
  suggestions,
  linkLabel,
}: {
  title: string;
  intro: string;
  suggestions: JobBoardSuggestions;
  linkLabel: string;
}) {
  const [checked, setChecked] = useState<Set<string>>(new Set());

  function toggle(id: string) {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="mt-6 border-t border-zinc-100 pt-5 first:mt-0 first:border-t-0 first:pt-0">
      <h3 className="text-base font-semibold text-zinc-900">{title}</h3>
      <p className="mt-1 text-sm text-zinc-600">
        {intro}{" "}
        <a
          href={suggestions.profileUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-indigo-700 hover:text-indigo-900"
        >
          {linkLabel} →
        </a>
      </p>

      <div className="mt-4">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-sm font-semibold text-zinc-900">
            Suggested headline
          </h4>
          <CopyButton text={suggestions.headline} label="Copy headline" />
        </div>
        <p className="mt-1 rounded-lg bg-zinc-50 p-3 text-sm text-zinc-800">
          {suggestions.headline}
        </p>
      </div>

      <div className="mt-4">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-sm font-semibold text-zinc-900">
            Suggested summary
          </h4>
          <CopyButton text={suggestions.about} label="Copy summary" />
        </div>
        <p className="mt-1 whitespace-pre-line rounded-lg bg-zinc-50 p-3 text-sm text-zinc-800">
          {suggestions.about}
        </p>
      </div>

      {suggestions.skillsToFeature.length > 0 && (
        <div className="mt-4">
          <h4 className="text-sm font-semibold text-zinc-900">
            Skills to feature
          </h4>
          <div className="mt-2 flex flex-wrap gap-2">
            {suggestions.skillsToFeature.map((skill) => (
              <span
                key={skill}
                className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-800"
              >
                {skill}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="mt-5">
        <h4 className="text-sm font-semibold text-zinc-900">
          Checklist — {checked.size} of {suggestions.checklist.length} done
        </h4>
        <div className="mt-2 space-y-2">
          {suggestions.checklist.map((item) => (
            <label
              key={item.id}
              className="flex items-start gap-2 text-sm text-zinc-700"
            >
              <input
                type="checkbox"
                checked={checked.has(item.id)}
                onChange={() => toggle(item.id)}
                className="mt-0.5 h-4 w-4 accent-indigo-600"
              />
              <span>
                <span className="font-medium text-zinc-900">{item.label}</span>
                <span className="text-zinc-500"> — {item.detail}</span>
              </span>
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function JobBoardSuggestions({
  profile,
}: {
  profile: StudentProfile;
}) {
  const indeed = useMemo(() => buildIndeedSuggestions(profile), [profile]);
  const handshake = useMemo(
    () => buildHandshakeSuggestions(profile),
    [profile]
  );

  return (
    <section className="mt-10 rounded-xl border border-zinc-200 bg-white p-4 sm:p-6">
      <h2 className="text-lg font-semibold text-zinc-900">
        Get your Indeed and Handshake profiles ready
      </h2>
      <p className="mt-1 text-sm text-zinc-600">
        Most students also search on Indeed and Handshake, so those
        profiles matter just as much as this one. We can&apos;t see your
        pages on those sites, so this is a checklist built from your
        resume data — work through it on each site.
      </p>

      <BoardSection
        title="Your Indeed profile"
        intro="Indeed is where most employers post — a complete, searchable profile gets found."
        suggestions={indeed}
        linkLabel="Open Indeed"
      />

      <BoardSection
        title="Your Handshake profile"
        intro="Handshake is how schools and employers reach students — keep it visible and up to date."
        suggestions={handshake}
        linkLabel="Open Handshake"
      />
    </section>
  );
}
