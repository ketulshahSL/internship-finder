"use client";

import { useEffect, useState } from "react";
import { mockStudent } from "@/lib/mock-data";
import { StudentProfile } from "@/types";
import ProfileForm from "@/components/ProfileForm";
import LinkedinSuggestions from "@/components/LinkedinSuggestions";
import JobBoardSuggestions from "@/components/JobBoardSuggestions";
import { loadProfile, saveProfile } from "@/lib/storage";
import { mergeResumeIntoProfile } from "@/lib/profile-merge";
import type { ParsedResumeData } from "@/lib/profile-merge";
import {
  detectForeignResume,
  isOwnResumeEmail,
  type ForeignResumeCheck,
} from "@/lib/resume-guard";
import { useAuth } from "@/components/auth/AuthProvider";

// Resumes are all laid out differently, so extraction misses things.
// After an upload (or a save), the fields below that are still empty
// are called out by key so the student can fill them in by hand.
const FIELD_LABELS: Record<string, string> = {
  name: "Full name",
  email: "Email",
  linkedinUrl: "LinkedIn profile",
  university: "University",
  major: "Major",
  graduationYear: "Graduation year",
  skills: "Skills",
  preferredLocations: "Preferred location",
};

function missingFieldsOf(p: StudentProfile): string[] {
  const missing: string[] = [];
  if (!p.name.trim()) missing.push("name");
  if (!p.email.trim()) missing.push("email");
  if (!p.linkedinUrl?.trim()) missing.push("linkedinUrl");
  if (!p.university.trim()) missing.push("university");
  if (!p.major.trim()) missing.push("major");
  if (p.graduationYear === undefined) missing.push("graduationYear");
  if (p.skills.length === 0) missing.push("skills");
  if (p.preferredLocations.length === 0) missing.push("preferredLocations");
  return missing;
}

export default function ProfilePage() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<StudentProfile>(mockStudent);
  const [resumeName, setResumeName] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);
  const [parseMessage, setParseMessage] = useState<string | null>(null);
  const [missing, setMissing] = useState<string[]>([]);
  const [showOnboarding, setShowOnboarding] = useState(false);
  // A resume held back because it names someone else: nothing is
  // saved until the user explicitly confirms or discards it.
  const [pendingResume, setPendingResume] = useState<
    (ParsedResumeData & { fileName: string }) | null
  >(null);
  const [foreignCheck, setForeignCheck] = useState<ForeignResumeCheck | null>(
    null
  );

  // After signing up, new accounts land here to set the preferences
  // that personalize the feed: locations + companies to watch.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("onboarding") === "1") {
      setShowOnboarding(true);
    }
  }, []);

  // Reload whenever the signed-in user changes (sign in / sign out),
  // so a logged-out visitor never keeps seeing the previous account's
  // profile, and signing back in restores the account's own data.
  useEffect(() => {
    loadProfile(mockStudent).then((p) => {
      setProfile(p);
      setResumeName(p.resumeFileName ?? null);
    });
    // A resume held for confirmation belongs to the previous account.
    setPendingResume(null);
    setForeignCheck(null);
  }, [user]);

  async function handleSave(updated: StudentProfile): Promise<string | null> {
    setProfile(updated);
    setMissing(missingFieldsOf(updated));
    return saveProfile(updated);
  }

  async function handleResumeUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    // Let the same file be picked again after a discard.
    e.target.value = "";
    setPendingResume(null);
    setForeignCheck(null);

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

      const parsed = { ...data, fileName: data.fileName || file.name };

      // Security: a resume that names someone else must never
      // overwrite the signed-in user's stored profile. Hold it for an
      // explicit confirmation instead of saving anything.
      const check = detectForeignResume(
        parsed,
        profile,
        user?.email ?? null,
        mockStudent
      );
      if (user && check.foreign) {
        setPendingResume(parsed);
        setForeignCheck(check);
        return;
      }

      const merged = mergeResumeIntoProfile(profile, parsed, mockStudent, {
        // Logged out there is no account row at stake (guest preview
        // only). Signed in, replace mode only when the resume's email
        // proves it is the owner's own (corrupted-row recovery).
        allowReplaceForDifferentName: !user
          ? true
          : isOwnResumeEmail(parsed, user.email),
      });
      // A resume upload never changes the account email: the stored
      // row keeps the authenticated user's email.
      const updated = user?.email ? { ...merged, email: user.email } : merged;

      setProfile(updated);
      setResumeName(updated.resumeFileName || file.name);
      setMissing(missingFieldsOf(updated));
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

  async function handleConfirmForeignResume() {
    if (!pendingResume) return;
    const merged = mergeResumeIntoProfile(
      profile,
      pendingResume,
      mockStudent,
      { allowReplaceForDifferentName: true }
    );
    // Explicit confirmation applies the resume's fields, but the
    // other person's email never enters this account's row.
    const updated = user?.email ? { ...merged, email: user.email } : merged;
    setPendingResume(null);
    setForeignCheck(null);
    setProfile(updated);
    setResumeName(updated.resumeFileName || pendingResume.fileName);
    setMissing(missingFieldsOf(updated));
    const saveError = await saveProfile(updated);
    setParseMessage(
      saveError
        ? `Profile could not be saved to the database: ${saveError}`
        : "Profile updated from the resume you confirmed. Your account email was kept."
    );
  }

  function handleDiscardForeignResume() {
    setPendingResume(null);
    setForeignCheck(null);
    setParseMessage(
      "Discarded — nothing was saved. Your profile is unchanged."
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-8">
      <h1 className="text-2xl font-bold text-zinc-900 mb-2">Your Profile</h1>
      <p className="text-zinc-600 mb-8">
        This information powers match ranking and cover letter generation.
      </p>

      {showOnboarding && (
        <div className="mb-6 rounded-xl border border-indigo-200 bg-indigo-50 p-4">
          <p className="text-sm text-indigo-900">
            <span className="font-semibold">Welcome!</span> Set your
            preferred locations below, and list up to 5 companies
            you&apos;re interested in — we&apos;ll check those
            companies&apos; own job boards for internships near you.
          </p>
          <button
            onClick={() => setShowOnboarding(false)}
            className="mt-2 text-sm font-medium text-indigo-700 hover:text-indigo-900"
          >
            Got it
          </button>
        </div>
      )}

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
        {pendingResume && foreignCheck && (
          <div className="mt-3 rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900">
            <p className="font-semibold">This resume belongs to someone else.</p>
            <p className="mt-1">
              It names {pendingResume.name || "a different person"}
              {pendingResume.email
                ? ` (${pendingResume.email})`
                : " (no email on the resume)"}
              , which doesn&apos;t match your account ({user?.email}).
              Nothing was saved — your profile is unchanged.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                onClick={handleConfirmForeignResume}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
              >
                Use it anyway — update my profile
              </button>
              <button
                onClick={handleDiscardForeignResume}
                className="rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-100"
              >
                Discard
              </button>
            </div>
          </div>
        )}
        {missing.length > 0 && (
          <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            Please review your profile below — we couldn&apos;t find{" "}
            {missing.map((k) => FIELD_LABELS[k]).join(", ")}. Resumes are
            all laid out differently, so check each highlighted field and
            fill in what&apos;s missing, then save.
          </div>
        )}
        <p className="mt-2 text-xs text-zinc-500">
          PDF, Word, or TXT. We extract text and skills (AI when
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
        <ProfileForm
          initialProfile={profile}
          onSave={handleSave}
          missingFields={missing}
        />
      </div>

      <LinkedinSuggestions profile={profile} />

      <JobBoardSuggestions profile={profile} />
    </div>
  );
}
