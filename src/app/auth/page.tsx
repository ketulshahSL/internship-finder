"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/components/auth/AuthProvider";
import { createClient } from "@/lib/supabase/client";

type Mode = "signin" | "signup" | "magic" | "reset";

export default function AuthPage() {
  const {
    configured,
    signInWithEmail,
    signUpWithEmail,
    signInWithMagicLink,
    resetPassword,
    user,
  } = useAuth();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [major, setMajor] = useState("");
  const [college, setCollege] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // The landing page links here with #signup so a new visitor lands
  // directly on the create-account form.
  useEffect(() => {
    if (window.location.hash === "#signup") setMode("signup");
  }, []);

  if (user) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="text-zinc-700 mb-4">
          Signed in as <strong>{user.email}</strong>
        </p>
        <p className="mb-4">
          <Link
            href="/profile?onboarding=1"
            className="text-indigo-600 font-medium hover:text-indigo-800"
          >
            Set your locations &amp; target companies →
          </Link>
        </p>
        <Link
          href="/dashboard"
          className="text-indigo-600 font-medium hover:text-indigo-800"
        >
          Go to dashboard →
        </Link>
      </div>
    );
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setLoading(true);
    try {
      if (!configured) {
        setError(
          "Sign-in is not set up yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in Vercel (Settings -> Environment Variables, Production), then redeploy."
        );
        return;
      }
      let err: string | null = null;
      if (mode === "signin") {
        err = await signInWithEmail(email, password);
        if (!err) router.push("/dashboard");
      } else if (mode === "signup") {
        err = await signUpWithEmail(email, password, name);
        if (!err) {
          // Save the major + college captured at registration onto
          // the profile row, so the feed is personalized from the
          // first sign-in. Best-effort: the profile form stays the
          // fallback if this write fails.
          try {
            const supabase = createClient();
            if (supabase) {
              const { data } = await supabase.auth.getUser();
              const uid = data.user?.id;
              if (uid) {
                await supabase.from("profiles").upsert({
                  user_id: uid,
                  name,
                  email,
                  major,
                  university: college,
                });
              }
            }
          } catch {
            /* profile form remains the fallback */
          }
          setMessage(
            "Check your email to confirm your account (if confirmation is enabled)."
          );
        }
      } else if (mode === "magic") {
        err = await signInWithMagicLink(email);
        if (!err) {
          setMessage("Magic link sent — check your email.");
        }
      } else {
        err = await resetPassword(email);
        if (!err) {
          setMessage("Password reset link sent — check your email.");
        }
      }
      if (err) setError(err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <h1 className="text-2xl font-bold text-zinc-900">{mode === "reset" ? "Reset password" : "Sign in"}</h1>
      <p className="text-sm text-zinc-600 mt-1">
        An account is required — your profile, saved jobs, tailored
        materials, and practice sessions are saved to it.
      </p>

      {!configured && (
        <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Sign-in needs Supabase keys. Add NEXT_PUBLIC_SUPABASE_URL and
          NEXT_PUBLIC_SUPABASE_ANON_KEY in Vercel (Settings -&gt;
          Environment Variables, Production), run supabase/schema.sql in
          your Supabase project&apos;s SQL editor, then redeploy. See
          .env.example for the exact names.
        </div>
      )}

      <div className="mt-6 flex gap-2 text-sm">
        {(
          [
            ["signin", "Password"],
            ["signup", "Sign up"],
            ["magic", "Magic link"],
          ] as const
        ).map(([m, label]) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={`rounded-full px-3 py-1 font-medium ${
              mode === m
                ? "bg-indigo-600 text-white"
                : "bg-zinc-100 text-zinc-600"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        {mode === "signup" && (
          <div>
            <label className="block text-sm font-medium text-zinc-700 mb-1">
              Full name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400"
            />
          </div>
        )}
        {mode === "signup" && (
          <div>
            <label className="block text-sm font-medium text-zinc-700 mb-1">
              Major
            </label>
            <input
              type="text"
              required
              value={major}
              onChange={(e) => setMajor(e.target.value)}
              placeholder="e.g., Nursing, Finance, Undecided"
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400"
            />
          </div>
        )}
        {mode === "signup" && (
          <div>
            <label className="block text-sm font-medium text-zinc-700 mb-1">
              College
            </label>
            <input
              type="text"
              required
              value={college}
              onChange={(e) => setCollege(e.target.value)}
              placeholder="e.g., The University of Texas at Dallas"
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400"
            />
          </div>
        )}
        <div>
          <label className="block text-sm font-medium text-zinc-700 mb-1">
            Email
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400"
          />
        </div>
        {mode !== "magic" && mode !== "reset" && (
          <div>
            <label className="block text-sm font-medium text-zinc-700 mb-1">
              Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400"
            />
          </div>
        )}
        {mode === "signin" && (
          <p className="text-right text-sm">
            <button
              type="button"
              onClick={() => setMode("reset")}
              className="text-indigo-600 hover:text-indigo-800"
            >
              Forgot password?
            </button>
          </p>
        )}
        {error && <p className="text-sm text-red-600">{error}</p>}
        {message && <p className="text-sm text-emerald-700">{message}</p>}
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {loading
            ? "Please wait…"
            : mode === "signin"
              ? "Sign in"
              : mode === "signup"
                ? "Create account"
                : mode === "reset"
                  ? "Send reset link"
                  : "Send magic link"}
        </button>
      </form>
    </div>
  );
}
