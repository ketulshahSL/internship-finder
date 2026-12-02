"use client";

import { useEffect, useState } from "react";
import { mockStudent } from "@/lib/mock-data";
import { StudentProfile } from "@/types";
import ProfileForm from "@/components/ProfileForm";
import { loadProfile, saveProfile } from "@/lib/storage";
import { mergeResumeIntoProfile } from "@/lib/profile-merge";
import { useAuth } from "@/components/auth/AuthProvider";

export default function ProfilePage() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<StudentProfile>(mockStudent);
  const [resumeName, setResumeName] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);
  const [parseMessage, setParseMessage] = useState<string | null>(null);

  // Reload whenever the signed-in user changes (sign in / sign out),
  // so a logged-out visitor never keeps seeing the previous account's
  // profile, and signing back in restores the account's own data.
  useEffect(() => {
    loadProfile(mockStudent).then((p) => {
      setProfile(p);
      setResumeName(p.resumeFileName ?? null);
    });
  }, [user]);

  async function handleSave(updated: StudentProfile): Promise<string | null> {
    setProfile(updated);
    return saveProfile(updated);
  }

  async function handleResumeUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setParsing(true);
    setParseMessage(null);

    try {
      const form = new FormData();
      form.append("file", file);

      const res = await fetch("/api/parse-resume", {
        method: "POST",
        body: form,
      });
      const data = await res.json();

      if (!res.ok) {
        const updated = { ...profile, resumeFileName: file.name };
        setProfile(updated);
        setResumeName(file.name);
        const saveError = await saveProfile(updated);
        setParseMessage(
          saveError
            ? `${data.error || "Parse failed"} (Profile could not be saved to the database: ${saveError})`
            : data.error || "Parse failed"
        );
        return;
      }

      const updated = mergeResumeIntoProfile(
        profile,
        { ...data, fileName: data.fileName || file.name },
        mockStudent
      );

      setProfile(updated);
      setResumeName(updated.resumeFileName || file.name);
      const saveError = await saveProfile(updated);
      setParseMessage(
        (data.source === "llm+parse"
          ? `Parsed with AI — found ${data.skills?.length || 0} skills.`
          : `Extracted text and ${data.skills?.length || 0} skills (heuristic). Add OPENAI_API_KEY for smarter parsing.`) +
          (saveError
            ? ` But the profile could not be saved to the database: ${saveError}`
            : "")
      );
    } catch (err) {
      setParseMessage(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setParsing(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-8">
      <h1 className="text-2xl font-bold text-zinc-900 mb-2">Your Profile</h1>
      <p className="text-zinc-600 mb-8">
        This information powers match ranking and cover letter generation.
      </p>

      <div className="mb-10 rounded-xl border border-zinc-200 bg-white p-6">
        <h2 className="font-semibold text-zinc-900 mb-3">Resume</h2>
        <div className="flex flex-wrap items-center gap-4">
          <label className="cursor-pointer inline-flex items-center rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50">
            {parsing ? "Parsing…" : "Upload Resume"}
            <input
              type="file"
              accept=".pdf,.doc,.docx,.txt,.md"
              className="hidden"
              onChange={handleResumeUpload}
              disabled={parsing}
            />
          </label>
          {resumeName && (
            <span className="text-sm text-zinc-600">
              Current: <span className="font-medium">{resumeName}</span>
            </span>
          )}
        </div>
        {parseMessage && (
          <p className="mt-2 text-sm text-indigo-700">{parseMessage}</p>
        )}
        <p className="mt-2 text-xs text-zinc-500">
          PDF or TXT recommended. We extract text and skills (AI when
          OPENAI_API_KEY is set). Skills are merged into your profile.
        </p>
        {profile.resumeText && (
          <details className="mt-4">
            <summary className="text-sm text-zinc-500 cursor-pointer">
              Preview extracted text
            </summary>
            <pre className="mt-2 max-h-40 overflow-auto rounded bg-zinc-50 p-3 text-xs text-zinc-600 whitespace-pre-wrap">
              {profile.resumeText.slice(0, 2000)}
              {profile.resumeText.length > 2000 ? "…" : ""}
            </pre>
          </details>
        )}
      </div>

      <div className="rounded-xl border border-zinc-200 bg-white p-6">
        <h2 className="font-semibold text-zinc-900 mb-5">Profile Details</h2>
        <ProfileForm initialProfile={profile} onSave={handleSave} />
      </div>
    </div>
  );
}
