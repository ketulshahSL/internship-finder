import type { StudentProfile } from "@/types";
import type { ParsedResumeData } from "@/lib/profile-merge";

/**
 * Identity guard for resume uploads.
 *
 * A logged-in user's stored name/email must never be replaced by resume
 * data belonging to a different person without an explicit in-app
 * confirmation. The authenticated account email is the anchor of
 * identity: a resume whose email matches the account is the owner's
 * own resume even when the stored row itself is corrupted (the
 * recovery case), and a resume naming someone else is foreign even
 * when it carries no email line.
 *
 * Logged-out (guest) uploads are never foreign: with no account row
 * at stake, the old shared-browser behavior (a new resume replaces
 * the guest preview) is preserved.
 */

export type ForeignResumeCheck = {
  foreign: boolean;
  reasons: string[];
};

function normEmail(s: string | undefined | null): string {
  return (s ?? "").trim().toLowerCase();
}

function nameTokens(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter(Boolean);
}

/**
 * Same person by name? Token sets equal, or one a subset of the other
 * when the smaller set has at least two tokens — so "Ketul Shah"
 * matches "Ketul Dilipkumar Shah" (middle name) but "Ronit Shah"
 * never matches "Ketul Shah", and a first-name-only parse never
 * silently counts as the same person.
 */
export function samePersonName(
  a: string | undefined,
  b: string | undefined
): boolean {
  const tokensA = nameTokens(a ?? "");
  const tokensB = nameTokens(b ?? "");
  if (tokensA.length === 0 || tokensB.length === 0) return false;
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  const smaller = setA.size <= setB.size ? setA : setB;
  const larger = setA.size <= setB.size ? setB : setA;
  if (smaller.size < 2) return false;
  for (const t of smaller) {
    if (!larger.has(t)) return false;
  }
  return true;
}

/** True when the resume's email is the signed-in account's email. */
export function isOwnResumeEmail(
  parsed: ParsedResumeData,
  authEmail: string | null | undefined
): boolean {
  const parsedEmail = normEmail(parsed.email);
  const accountEmail = normEmail(authEmail);
  return parsedEmail !== "" && accountEmail !== "" && parsedEmail === accountEmail;
}

export function detectForeignResume(
  parsed: ParsedResumeData,
  current: StudentProfile,
  authEmail: string | null | undefined,
  demo: StudentProfile
): ForeignResumeCheck {
  const reasons: string[] = [];
  const accountEmail = normEmail(authEmail);

  // No signed-in account: guest preview only, nothing at stake.
  if (accountEmail === "") {
    return { foreign: false, reasons };
  }

  // Rule 1: the resume's email is the account email → the owner's own
  // resume, even if the stored name differs (corrupted-row recovery).
  if (isOwnResumeEmail(parsed, authEmail)) {
    return { foreign: false, reasons };
  }

  // Rule 2: a parsed email different from the account email.
  if (normEmail(parsed.email) !== "") {
    reasons.push("email-mismatch");
  }

  // Rule 3: a parsed name different from the stored real name. The
  // demo placeholder and a blank name are not real names, so a
  // first-time setup never trips this.
  const currentName = (current.name ?? "").trim();
  const isRealName =
    currentName !== "" &&
    currentName.toLowerCase() !== demo.name.trim().toLowerCase();
  const parsedName = (parsed.name ?? "").trim();
  if (
    isRealName &&
    parsedName !== "" &&
    !samePersonName(parsedName, currentName)
  ) {
    reasons.push("name-mismatch");
  }

  return { foreign: reasons.length > 0, reasons };
}
