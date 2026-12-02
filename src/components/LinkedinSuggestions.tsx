"use client";

import { useMemo, useState } from "react";
import type { StudentProfile } from "@/types";
import { buildLinkedinSuggestions } from "@/lib/linkedin-suggestions";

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

export default function LinkedinSuggestions({
  profile,
}: {
  profile: StudentProfile;
}) {
  const suggestions = useMemo(
    () => buildLinkedinSuggestions(profile),
    [profile]
  );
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
    <section className="mt-10 rounded-xl border border-zinc-200 bg-white p-4 sm:p-6">
      <h2 className="text-lg font-semibold text-zinc-900">
        Make your LinkedIn stronger
      </h2>
      <p className="mt-1 text-sm text-zinc-600">
        Recruiters find interns on LinkedIn. These suggestions are built
        from your resume and profile — copy them over, then work through
        the checklist on LinkedIn itself.
        {profile.linkedinUrl ? (
          <>
            {" "}
            <a
              href={profile.linkedinUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-indigo-700 hover:text-indigo-900"
            >
              View my LinkedIn →
            </a>
          </>
        ) : (
          " Add your LinkedIn URL above and it will link here."
        )}
      </p>

      <div className="mt-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-zinc-900">
            Suggested headline
          </h3>
          <CopyButton text={suggestions.headline} label="Copy headline" />
        </div>
        <p className="mt-1 rounded-lg bg-zinc-50 p-3 text-sm text-zinc-800">
          {suggestions.headline}
        </p>
      </div>

      <div className="mt-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-zinc-900">
            Suggested About section
          </h3>
          <CopyButton text={suggestions.about} label="Copy About" />
        </div>
        <p className="mt-1 whitespace-pre-line rounded-lg bg-zinc-50 p-3 text-sm text-zinc-800">
          {suggestions.about}
        </p>
      </div>

      {suggestions.skillsToFeature.length > 0 && (
        <div className="mt-4">
          <h3 className="text-sm font-semibold text-zinc-900">
            Skills to feature on LinkedIn
          </h3>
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

      <div className="mt-5 border-t border-zinc-100 pt-4">
        <h3 className="text-sm font-semibold text-zinc-900">
          Checklist — {checked.size} of {suggestions.checklist.length} done
        </h3>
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
    </section>
  );
}
