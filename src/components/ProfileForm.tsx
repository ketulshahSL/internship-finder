"use client";

import { useEffect, useState } from "react";
import { StudentProfile } from "@/types";

interface Props {
  initialProfile: StudentProfile;
  onSave: (profile: StudentProfile) => Promise<string | null>;
  // Keys of fields the last upload/save could not fill in: the form
  // highlights them and asks the student to check each one.
  missingFields: string[];
}

export default function ProfileForm({
  initialProfile,
  onSave,
  missingFields,
}: Props) {
  const [profile, setProfile] = useState<StudentProfile>(initialProfile);
  const [skillsInput, setSkillsInput] = useState(profile.skills.join(", "));
  const [locationsInput, setLocationsInput] = useState(
    profile.preferredLocations.join(", ")
  );
  const [industriesInput, setIndustriesInput] = useState(
    profile.preferredIndustries.join(", ")
  );
  const [companiesInput, setCompaniesInput] = useState(
    (profile.targetCompanies ?? []).join(", ")
  );
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [linkedinError, setLinkedinError] = useState<string | null>(null);
  const [outstanding, setOutstanding] = useState<string[]>(missingFields);

  const clearOutstanding = (key: string) =>
    setOutstanding((o) => o.filter((k) => k !== key));
  const flagged = (key: string) => outstanding.includes(key);
  const fieldClass = (key: string) =>
    "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500" +
    (flagged(key) ? " ring-2 ring-amber-400 border-amber-400" : "");
  const reviewHint = (key: string) =>
    flagged(key) ? (
      <p className="mt-1 text-xs text-amber-700">
        We couldn&apos;t find this on your resume — please check it.
      </p>
    ) : null;

  useEffect(() => {
    setOutstanding(missingFields);
  }, [missingFields]);

  // Keep the form in sync when the parent profile changes, e.g. after a
  // resume upload extracts new skills/bio/contact details. Without this,
  // useState keeps showing the values from the first render forever.
  useEffect(() => {
    setProfile(initialProfile);
    setSkillsInput(initialProfile.skills.join(", "));
    setLocationsInput(initialProfile.preferredLocations.join(", "));
    setIndustriesInput(initialProfile.preferredIndustries.join(", "));
    setCompaniesInput((initialProfile.targetCompanies ?? []).join(", "));
  }, [initialProfile]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    // LinkedIn is required: a malformed URL blocks the save so the
    // student fixes it now; an empty one is flagged for review above
    // instead of trapping a student who has no profile yet.
    const linkedin = profile.linkedinUrl?.trim() ?? "";
    if (linkedin && !/linkedin\.com/i.test(linkedin)) {
      setLinkedinError(
        "Enter your full LinkedIn URL, like linkedin.com/in/yourname."
      );
      return;
    }
    setLinkedinError(null);
    const updated: StudentProfile = {
      ...profile,
      skills: skillsInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      preferredLocations: locationsInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      preferredIndustries: industriesInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      // Up to 5 companies, de-duplicated: we check each one's own
      // job board for internships.
      targetCompanies: [
        ...new Set(
          companiesInput
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
            .map((s) => s.toLowerCase())
        ),
      ]
        .slice(0, 5)
        .map(
          (lower) =>
            companiesInput
              .split(",")
              .map((s) => s.trim())
              .find((s) => s.toLowerCase() === lower)!
        ),
    };
    const err = await onSave(updated);
    if (err) {
      setSaveError(err);
      setSaved(false);
    } else {
      setSaveError(null);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-zinc-700 mb-1">
            Full Name
          </label>
          <input
            type="text"
            value={profile.name}
            onChange={(e) => {
              setProfile({ ...profile, name: e.target.value });
              clearOutstanding("name");
            }}
            className={fieldClass("name")}
            required
          />
          {reviewHint("name")}
        </div>
        <div>
          <label className="block text-sm font-medium text-zinc-700 mb-1">
            Email
          </label>
          <input
            type="email"
            value={profile.email}
            onChange={(e) => {
              setProfile({ ...profile, email: e.target.value });
              clearOutstanding("email");
            }}
            className={fieldClass("email")}
            required
          />
          {reviewHint("email")}
        </div>
        <div>
          <label className="block text-sm font-medium text-zinc-700 mb-1">
            University
          </label>
          <input
            type="text"
            value={profile.university}
            onChange={(e) => {
              setProfile({ ...profile, university: e.target.value });
              clearOutstanding("university");
            }}
            className={fieldClass("university")}
          />
          {reviewHint("university")}
        </div>
        <div>
          <label className="block text-sm font-medium text-zinc-700 mb-1">
            Major
          </label>
          <input
            type="text"
            value={profile.major}
            onChange={(e) => {
              setProfile({ ...profile, major: e.target.value });
              clearOutstanding("major");
            }}
            className={fieldClass("major")}
          />
          {reviewHint("major")}
        </div>
        <div>
          <label className="block text-sm font-medium text-zinc-700 mb-1">
            Graduation Year
          </label>
          <input
            type="number"
            value={profile.graduationYear ?? ""}
            onChange={(e) => {
              setProfile({
                ...profile,
                graduationYear: e.target.value
                  ? parseInt(e.target.value)
                  : undefined,
              });
              clearOutstanding("graduationYear");
            }}
            className={fieldClass("graduationYear")}
          />
          {reviewHint("graduationYear")}
        </div>
        <div>
          <label className="block text-sm font-medium text-zinc-700 mb-1">
            GPA (optional)
          </label>
          <input
            type="number"
            step="0.01"
            min="0"
            max="4"
            value={profile.gpa ?? ""}
            onChange={(e) =>
              setProfile({
                ...profile,
                gpa: e.target.value ? parseFloat(e.target.value) : undefined,
              })
            }
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-zinc-700 mb-1">
          LinkedIn Profile{" "}
          <span className="text-zinc-500 font-normal">(required)</span>
        </label>
        <input
          type="text"
          value={profile.linkedinUrl ?? ""}
          onChange={(e) => {
            setProfile({ ...profile, linkedinUrl: e.target.value });
            clearOutstanding("linkedinUrl");
            setLinkedinError(null);
          }}
          placeholder="https://www.linkedin.com/in/yourname"
          className={fieldClass("linkedinUrl")}
        />
        {reviewHint("linkedinUrl")}
        {linkedinError && (
          <p className="mt-1 text-xs text-red-600">{linkedinError}</p>
        )}
        <p className="mt-1 text-xs text-zinc-500">
          Don&apos;t have a LinkedIn profile yet? Create one — it&apos;s free
          — then paste the URL here.
        </p>
      </div>

      <div>
        <label className="block text-sm font-medium text-zinc-700 mb-1">
          Skills (comma-separated)
        </label>
        <input
          type="text"
          value={skillsInput}
          onChange={(e) => {
            setSkillsInput(e.target.value);
            clearOutstanding("skills");
          }}
          placeholder="Python, React, SQL, Machine Learning..."
          className={fieldClass("skills")}
        />
        {reviewHint("skills")}
      </div>

      <div>
        <label className="block text-sm font-medium text-zinc-700 mb-1">
          Preferred Locations (comma-separated)
        </label>
        <input
          type="text"
          value={locationsInput}
          onChange={(e) => {
            setLocationsInput(e.target.value);
            clearOutstanding("preferredLocations");
          }}
          placeholder="San Francisco, Remote, New York..."
          className={fieldClass("preferredLocations")}
        />
        {reviewHint("preferredLocations")}
      </div>

      <div>
        <label className="block text-sm font-medium text-zinc-700 mb-1">
          Preferred Industries (comma-separated)
        </label>
        <input
          type="text"
          value={industriesInput}
          onChange={(e) => setIndustriesInput(e.target.value)}
          placeholder="Technology, FinTech, AI/ML..."
          className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-zinc-700 mb-1">
          Companies you&apos;re interested in (up to 5, comma-separated)
        </label>
        <input
          type="text"
          value={companiesInput}
          onChange={(e) => setCompaniesInput(e.target.value)}
          placeholder="AT&T, Texas Instruments, American Airlines..."
          className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <p className="mt-1 text-xs text-zinc-500">
          We&apos;ll check each company&apos;s own job board for internships.
          Only companies on Greenhouse or Lever can be checked this way.
        </p>
      </div>

      <div>
        <label className="block text-sm font-medium text-zinc-700 mb-1">
          Remote Preference
        </label>
        <select
          value={profile.remotePreference}
          onChange={(e) =>
            setProfile({
              ...profile,
              remotePreference: e.target.value as StudentProfile["remotePreference"],
            })
          }
          className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="any">Any</option>
          <option value="remote">Remote only</option>
          <option value="hybrid">Hybrid</option>
          <option value="onsite">On-site only</option>
        </select>
      </div>

      <div>
        <label className="block text-sm font-medium text-zinc-700 mb-1">
          Short Bio
        </label>
        <textarea
          value={profile.bio ?? ""}
          onChange={(e) => setProfile({ ...profile, bio: e.target.value })}
          rows={3}
          className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          placeholder="Tell companies a bit about yourself..."
        />
      </div>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 transition-colors"
        >
          Save Profile
        </button>
        {saved && (
          <span className="text-sm text-emerald-600 font-medium">
            Saved successfully!
          </span>
        )}
        {saveError && (
          <span className="text-sm text-red-600 font-medium">
            Could not save to the database: {saveError}
          </span>
        )}
      </div>
    </form>
  );
}
