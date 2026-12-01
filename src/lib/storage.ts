/**
 * Unified storage layer.
 * Uses Supabase when configured, otherwise falls back to localStorage.
 * Keeps Phase 1 behavior working out of the box.
 */

import { StudentProfile, Application } from "@/types";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

const PROFILE_KEY = "studentProfile";
const APPS_KEY = "applications";

export async function loadProfile(
  fallback: StudentProfile
): Promise<StudentProfile> {
  if (typeof window === "undefined") return fallback;

  if (isSupabaseConfigured()) {
    const supabase = createClient();
    if (supabase) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const { data } = await supabase
          .from("profiles")
          .select("*")
          .eq("user_id", user.id)
          .single();
        if (data) {
          return mapDbProfile(data, fallback);
        }
      }
    }
  }

  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) return { ...fallback, ...JSON.parse(raw) };
  } catch {}
  return fallback;
}

export async function saveProfile(
  profile: StudentProfile
): Promise<string | null> {
  if (typeof window === "undefined") return null;

  // Always keep a local copy for offline / demo
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));

  if (isSupabaseConfigured()) {
    const supabase = createClient();
    if (supabase) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const { error } = await supabase.from("profiles").upsert({
          user_id: user.id,
          name: profile.name,
          email: profile.email,
          university: profile.university,
          major: profile.major,
          graduation_year: profile.graduationYear,
          gpa: profile.gpa ?? null,
          skills: profile.skills,
          preferred_locations: profile.preferredLocations,
          preferred_industries: profile.preferredIndustries,
          remote_preference: profile.remotePreference,
          bio: profile.bio ?? null,
          resume_text: profile.resumeText ?? null,
          resume_file_name: profile.resumeFileName ?? null,
          updated_at: new Date().toISOString(),
        });
        if (error) return error.message;
      }
    }
  }
  return null;
}

export async function loadApplications(
  fallback: Application[] = []
): Promise<Application[]> {
  if (typeof window === "undefined") return fallback;

  if (isSupabaseConfigured()) {
    const supabase = createClient();
    if (supabase) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const { data } = await supabase
          .from("applications")
          .select("*")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false });
        if (data && data.length > 0) {
          return data.map(mapDbApplication);
        }
      }
    }
  }

  try {
    const raw = localStorage.getItem(APPS_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return fallback;
}

export async function saveApplications(apps: Application[]): Promise<void> {
  if (typeof window === "undefined") return;
  localStorage.setItem(APPS_KEY, JSON.stringify(apps));

  // For simplicity in Phase 2 we still primarily use localStorage for apps
  // and sync individual upserts when Supabase is present.
  // Full sync can be expanded later.
}

export async function upsertApplication(app: Application): Promise<void> {
  if (typeof window === "undefined") return;

  const existing = await loadApplications([]);
  const idx = existing.findIndex((a) => a.id === app.id);
  const next =
    idx >= 0
      ? existing.map((a, i) => (i === idx ? app : a))
      : [...existing, app];
  localStorage.setItem(APPS_KEY, JSON.stringify(next));

  if (isSupabaseConfigured()) {
    const supabase = createClient();
    if (supabase) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        await supabase.from("applications").upsert({
          id: app.id,
          user_id: user.id,
          internship_id: app.internshipId,
          internship_title: app.internshipTitle,
          company: app.company,
          status: app.status,
          applied_at: app.appliedAt ?? null,
          notes: app.notes ?? null,
          cover_letter: app.coverLetter ?? null,
          updated_at: new Date().toISOString(),
        });
      }
    }
  }
}

function mapDbProfile(row: Record<string, unknown>, fallback: StudentProfile): StudentProfile {
  return {
    id: (row.user_id as string) || fallback.id,
    name: (row.name as string) || fallback.name,
    email: (row.email as string) || fallback.email,
    university: (row.university as string) || fallback.university,
    major: (row.major as string) || fallback.major,
    graduationYear: (row.graduation_year as number) || fallback.graduationYear,
    gpa: (row.gpa as number) ?? fallback.gpa,
    skills: (row.skills as string[]) || fallback.skills,
    preferredLocations:
      (row.preferred_locations as string[]) || fallback.preferredLocations,
    preferredIndustries:
      (row.preferred_industries as string[]) || fallback.preferredIndustries,
    remotePreference:
      (row.remote_preference as StudentProfile["remotePreference"]) ||
      fallback.remotePreference,
    bio: (row.bio as string) ?? fallback.bio,
    resumeText: (row.resume_text as string) ?? fallback.resumeText,
    resumeFileName: (row.resume_file_name as string) ?? fallback.resumeFileName,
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
  };
}
