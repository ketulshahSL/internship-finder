/**
 * Unified storage layer.
 * Uses Supabase when configured, otherwise falls back to localStorage.
 * Keeps Phase 1 behavior working out of the box.
 */

import { StudentProfile, Application } from "@/types";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

const PROFILE_KEY_BASE = "studentProfile";
const APPS_KEY_BASE = "applications";

// Local copies are scoped per signed-in user (or "guest" when logged
// out) so one person's saved profile can never seed another person's
// form on a shared browser. The old unscoped key is left unread and
// removed on save.
function scopedKey(base: string, userId: string | null): string {
  return userId ? `${base}:${userId}` : `${base}:guest`;
}

async function currentUserId(): Promise<string | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = createClient();
  if (!supabase) return null;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

export async function loadProfile(
  fallback: StudentProfile
): Promise<StudentProfile> {
  if (typeof window === "undefined") return fallback;

  const userId = await currentUserId();

  if (userId) {
    const supabase = createClient();
    if (supabase) {
      const { data } = await supabase
        .from("profiles")
        .select("*")
        .eq("user_id", userId)
        .single();
      if (data) {
        return mapDbProfile(data, fallback);
      }
    }
  }

  try {
    const raw = localStorage.getItem(scopedKey(PROFILE_KEY_BASE, userId));
    if (raw) return { ...fallback, ...JSON.parse(raw) };
  } catch {}
  return fallback;
}

export async function saveProfile(
  profile: StudentProfile
): Promise<string | null> {
  if (typeof window === "undefined") return null;

  const userId = await currentUserId();

  // Always keep a local copy for offline / demo, scoped to this user.
  localStorage.setItem(
    scopedKey(PROFILE_KEY_BASE, userId),
    JSON.stringify(profile)
  );
  try {
    localStorage.removeItem(PROFILE_KEY_BASE);
  } catch {}

  if (userId) {
    const supabase = createClient();
    if (supabase) {
      const base = {
        user_id: userId,
        name: profile.name,
        email: profile.email,
        university: profile.university,
        major: profile.major,
        graduation_year: profile.graduationYear ?? null,
        gpa: profile.gpa ?? null,
        skills: profile.skills,
        preferred_locations: profile.preferredLocations,
        preferred_industries: profile.preferredIndustries,
        remote_preference: profile.remotePreference,
        bio: profile.bio ?? null,
        resume_text: profile.resumeText ?? null,
        resume_file_name: profile.resumeFileName ?? null,
        updated_at: new Date().toISOString(),
      };
      // linkedin_url / target_companies may not exist yet on
      // databases set up before those columns were added: if the
      // upsert names a missing column, drop it and retry rather than
      // failing the whole save. The ALTER TABLEs in schema.sql add
      // them permanently.
      const payload: Record<string, unknown> = {
        ...base,
        linkedin_url: profile.linkedinUrl || null,
        target_companies: profile.targetCompanies,
      };
      let error: { message: string } | null = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        const res = await supabase.from("profiles").upsert(payload);
        error = res.error;
        if (!error) break;
        const missing = ["linkedin_url", "target_companies"].find((c) =>
          error!.message.includes(c)
        );
        if (!missing) break;
        delete payload[missing];
      }
      if (error) return error.message;
    }
  }
  return null;
}

/**
 * One row per job: the applications table has no uniqueness on
 * internship_id, so the same job could be saved twice (two pages,
 * a double tap, a save before state loaded) and the list would show
 * the same job twice — more rows than the student actually saved.
 * Keep the first occurrence per job (lists are newest-first).
 */
export function dedupeApplications(
  apps: Application[]
): Application[] {
  const seen = new Set<string>();
  return apps.filter((a) => {
    if (seen.has(a.internshipId)) return false;
    seen.add(a.internshipId);
    return true;
  });
}

export async function loadApplications(
  fallback: Application[] = []
): Promise<Application[]> {
  if (typeof window === "undefined") return fallback;

  const userId = await currentUserId();

  if (userId) {
    const supabase = createClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("applications")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });
      // A successful read — even an empty one — is authoritative.
      // Only a failed read falls back to the offline copy, so a
      // stale browser copy can never resurrect jobs that were
      // removed from the database.
      if (!error && data) {
        const deduped = dedupeApplications(data.map(mapDbApplication));
        try {
          localStorage.setItem(
            scopedKey(APPS_KEY_BASE, userId),
            JSON.stringify(deduped)
          );
        } catch {}
        // Self-heal: drop duplicate rows for the same job so the
        // table stops growing extra rows the student never saved.
        const dropped = data
          .map(mapDbApplication)
          .filter((a) => !deduped.some((d) => d.id === a.id));
        if (dropped.length > 0) {
          try {
            await supabase
              .from("applications")
              .delete()
              .in(
                "id",
                dropped.map((a) => a.id)
              )
              .eq("user_id", userId);
          } catch {}
        }
        return deduped;
      }
    }
  }

  try {
    const raw = localStorage.getItem(scopedKey(APPS_KEY_BASE, userId));
    if (raw) return dedupeApplications(JSON.parse(raw));
  } catch {}
  // A signed-in user with no saved applications sees an empty list,
  // never demo applications: demo data is for logged-out browsing only.
  // (The same rule already applied to profiles after the cross-session
  // leak fix — demo placeholders must never appear in a real account.)
  return userId ? [] : fallback;
}

export async function saveApplications(apps: Application[]): Promise<void> {
  if (typeof window === "undefined") return;
  const userId = await currentUserId();
  localStorage.setItem(
    scopedKey(APPS_KEY_BASE, userId),
    JSON.stringify(apps)
  );
  try {
    localStorage.removeItem(APPS_KEY_BASE);
  } catch {}

  // For simplicity in Phase 2 we still primarily use localStorage for apps
  // and sync individual upserts when Supabase is present.
  // Full sync can be expanded later.
}

export async function deleteApplication(id: string): Promise<void> {
  if (typeof window === "undefined") return;

  const userId = await currentUserId();
  const existing = await loadApplications([]);
  const next = existing.filter((a) => a.id !== id);
  try {
    localStorage.setItem(
      scopedKey(APPS_KEY_BASE, userId),
      JSON.stringify(next)
    );
  } catch {}

  if (userId) {
    const supabase = createClient();
    if (supabase) {
      await supabase
        .from("applications")
        .delete()
        .eq("id", id)
        .eq("user_id", userId);
    }
  }
}

export async function upsertApplication(
  app: Application
): Promise<Application> {
  if (typeof window === "undefined") return app;

  const existing = await loadApplications([]);
  // One row per job: if this job is already saved under a different
  // row id (saved from another page, or twice in a row), update that
  // row instead of adding a second one.
  const byJob = existing.findIndex(
    (a) => a.internshipId === app.internshipId
  );
  const merged: Application =
    byJob >= 0 ? { ...existing[byJob], ...app, id: existing[byJob].id } : app;
  const idx = existing.findIndex((a) => a.id === merged.id);
  const next =
    idx >= 0
      ? existing.map((a, i) => (i === idx ? merged : a))
      : [...existing, merged];
  const userId = await currentUserId();
  localStorage.setItem(scopedKey(APPS_KEY_BASE, userId), JSON.stringify(next));

  if (userId) {
    const supabase = createClient();
    if (supabase) {
      const base = {
        id: merged.id,
        user_id: userId,
        internship_id: merged.internshipId,
        internship_title: merged.internshipTitle,
        company: merged.company,
        status: merged.status,
        applied_at: merged.appliedAt ?? null,
        notes: merged.notes ?? null,
        cover_letter: merged.coverLetter ?? null,
        updated_at: new Date().toISOString(),
      };
      // tailored_resume may not exist yet on databases set up before
      // the column was added: retry without it rather than failing
      // the whole save. The ALTER TABLE in schema.sql adds it.
      const { error } = await supabase
        .from("applications")
        .upsert({ ...base, tailored_resume: merged.tailoredResume ?? null });
      if (error && error.message.includes("tailored_resume")) {
        await supabase.from("applications").upsert(base);
      }
    }
  }
  return merged;
}

function mapDbProfile(row: Record<string, unknown>, fallback: StudentProfile): StudentProfile {
  return {
    id: (row.user_id as string) || fallback.id,
    name: (row.name as string) || "",
    email: (row.email as string) || "",
    university: (row.university as string) || "",
    major: (row.major as string) || "",
    graduationYear: (row.graduation_year as number | null) ?? undefined,
    gpa: (row.gpa as number | null) ?? undefined,
    skills: (row.skills as string[] | null) ?? [],
    preferredLocations: (row.preferred_locations as string[] | null) ?? [],
    preferredIndustries: (row.preferred_industries as string[] | null) ?? [],
    remotePreference:
      (row.remote_preference as StudentProfile["remotePreference"]) ||
      fallback.remotePreference,
    bio: (row.bio as string | null) ?? undefined,
    resumeText: (row.resume_text as string | null) ?? undefined,
    resumeFileName: (row.resume_file_name as string | null) ?? undefined,
    linkedinUrl: (row.linkedin_url as string | null) || "",
    targetCompanies: (row.target_companies as string[] | null) ?? [],
  };
}

function mapDbApplication(row: Record<string, unknown>): Application {
  return {
    id: row.id as string,
    internshipId: row.internship_id as string,
    internshipTitle: row.internship_title as string,
    company: row.company as string,
    status: row.status as Application["status"],
    appliedAt: (row.applied_at as string) || undefined,
    notes: (row.notes as string) || undefined,
    coverLetter: (row.cover_letter as string) || undefined,
    tailoredResume: (row.tailored_resume as string) || undefined,
  };
}
