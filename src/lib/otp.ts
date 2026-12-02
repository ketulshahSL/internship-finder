// Pure helpers for the email OTP code sign-in flow (no Supabase calls here,
// so they can be unit-tested without a client).

/** Trim and lowercase an email address before any auth call. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Minimal well-formedness check — Supabase does the authoritative check. */
export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/** Strip non-digits and cap at 6 characters (what the code input allows). */
export function normalizeOtpCode(code: string): string {
  return code.replace(/\D/g, "").slice(0, 6);
}

/** Supabase email OTP codes are exactly 6 digits. */
export function isValidOtpCode(code: string): boolean {
  return /^\d{6}$/.test(code);
}

/**
 * Rewrite known Supabase OTP errors in plain language. Unknown messages
 * pass through unchanged so no information is ever hidden.
 */
export function mapOtpError(message: string): string {
  const lower = message.toLowerCase();
  if (
    lower.includes("rate limit") ||
    lower.includes("only request this after") ||
    lower.includes("after 60 seconds")
  ) {
    return "Slow down — wait a bit before requesting another code.";
  }
  if (lower.includes("expired")) {
    return "That code expired — request a new one.";
  }
  if (lower.includes("invalid") || lower.includes("token")) {
    return "That code doesn't match — check the email and try again.";
  }
  return message;
}
