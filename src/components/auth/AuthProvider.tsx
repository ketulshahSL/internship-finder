"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import type { User } from "@supabase/supabase-js";

type AuthContextValue = {
  user: User | null;
  loading: boolean;
  configured: boolean;
  signInWithEmail: (email: string, password: string) => Promise<string | null>;
  signUpWithEmail: (
    email: string,
    password: string,
    fullName?: string
  ) => Promise<string | null>;
  signInWithMagicLink: (email: string) => Promise<string | null>;
  sendEmailOtp: (email: string, fullName?: string) => Promise<string | null>;
  verifyEmailOtp: (email: string, token: string) => Promise<string | null>;
  resetPassword: (email: string) => Promise<string | null>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const configured = isSupabaseConfigured();

  useEffect(() => {
    if (!configured) {
      setLoading(false);
      return;
    }
    const supabase = createClient();
    if (!supabase) {
      setLoading(false);
      return;
    }

    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user);
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, [configured]);

  async function signInWithEmail(email: string, password: string) {
    const supabase = createClient();
    if (!supabase) return "Supabase is not configured";
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    return error?.message ?? null;
  }

  async function signUpWithEmail(
    email: string,
    password: string,
    fullName?: string
  ) {
    const supabase = createClient();
    if (!supabase) return "Supabase is not configured";
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
      },
    });
    return error?.message ?? null;
  }

  async function signInWithMagicLink(email: string) {
    const supabase = createClient();
    if (!supabase) return "Supabase is not configured";
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo:
          typeof window !== "undefined"
            ? `${window.location.origin}/auth/callback`
            : undefined,
      },
    });
    return error?.message ?? null;
  }

  // Email OTP code: same signInWithOtp call as the magic link, but no
  // redirect — the user types the 6-digit code from the email instead.
  // The code only reaches the inbox if the project's Magic Link email
  // template contains the {{ .Token }} variable (dashboard setting).
  // A new user is created and signed in on verify; an existing user is
  // signed in. The optional name lands in user metadata, which the
  // handle_new_user trigger copies into the new profile row.
  async function sendEmailOtp(email: string, fullName?: string) {
    const supabase = createClient();
    if (!supabase) return "Supabase is not configured";
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: true,
        ...(fullName ? { data: { full_name: fullName } } : {}),
      },
    });
    return error?.message ?? null;
  }

  async function verifyEmailOtp(email: string, token: string) {
    const supabase = createClient();
    if (!supabase) return "Supabase is not configured";
    const { error } = await supabase.auth.verifyOtp({
      email,
      token,
      type: "email",
    });
    return error?.message ?? null;
  }

  async function resetPassword(email: string) {
    const supabase = createClient();
    if (!supabase) return "Supabase is not configured";
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo:
        typeof window !== "undefined"
          ? `${window.location.origin}/auth/callback?next=/auth/reset-password`
          : undefined,
    });
    return error?.message ?? null;
  }

  async function signOut() {
    const supabase = createClient();
    if (supabase) await supabase.auth.signOut();
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        configured,
        signInWithEmail,
        signUpWithEmail,
        signInWithMagicLink,
        sendEmailOtp,
        verifyEmailOtp,
        resetPassword,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
