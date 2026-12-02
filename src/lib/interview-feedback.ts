/**
 * Transcript-based answer feedback. Heuristics only, presented as
 * observations — never a score. No audio or video leaves the browser;
 * this runs on the transcript the browser's speech recognition
 * produced locally.
 */

const FILLERS = [
  "you know",
  "i mean",
  "sort of",
  "kind of",
  "basically",
  "actually",
  "literally",
  "um",
  "uh",
  "like",
];

export type AnswerFeedback = {
  words: number;
  durationSec: number;
  wpm: number;
  pace: "slow" | "good" | "fast" | "unknown";
  fillerCount: number;
  fillerPer100: number;
  lengthNote: "very-short" | "good" | "long";
  hasExample: boolean;
  hasAction: boolean;
  hasOutcome: boolean;
  transcriptAvailable: boolean;
  tips: string[];
};

function countFillers(lower: string): number {
  let count = 0;
  let text = ` ${lower} `;
  for (const phrase of FILLERS) {
    // Multi-word fillers first; single words matched on boundaries.
    const pattern = new RegExp(
      `(?<![a-z])${phrase.replace(/ /g, "\\s+")}(?![a-z])`,
      "g"
    );
    const matches = text.match(pattern);
    if (matches) count += matches.length;
  }
  return count;
}

export function analyzeAnswer(
  transcript: string,
  durationSec: number
): AnswerFeedback {
  const words = transcript.split(/\s+/).filter(Boolean).length;
  const lower = transcript.toLowerCase();
  const transcriptAvailable = words > 0;

  const wpm =
    durationSec > 0 && words > 0 ? Math.round(words / (durationSec / 60)) : 0;
  const pace: AnswerFeedback["pace"] =
    !transcriptAvailable || durationSec < 5
      ? "unknown"
      : wpm < 110
        ? "slow"
        : wpm > 170
          ? "fast"
          : "good";

  const fillerCount = countFillers(lower);
  const fillerPer100 =
    words > 0 ? Math.round((fillerCount / words) * 100 * 10) / 10 : 0;

  const lengthNote: AnswerFeedback["lengthNote"] =
    durationSec > 0 && durationSec < 20
      ? "very-short"
      : durationSec > 150
        ? "long"
        : "good";

  const hasExample = /for example|for instance|one time|when i\b/i.test(lower);
  const hasAction =
    // Allow one word between "I" and the verb ("I basically built").
    /\bi (?:\w+ )?(built|led|created|fixed|designed|developed|wrote|organized|ran|shipped|presented|analyzed|improved|started|taught|helped|managed|launched|delivered)\b/i.test(
      lower
    );
  const hasOutcome =
    /result|outcome|improved|increased|decreased|saved|grew|reduced|shipped|launched|won/i.test(
      lower
    );

  const tips: string[] = [];
  if (!transcriptAvailable) {
    tips.push(
      "No transcript was captured — the feedback below is limited. Try Chrome or Edge for live transcription."
    );
  } else {
    if (lengthNote === "very-short") {
      tips.push(
        "Short answer — add one specific example of something you did."
      );
    }
    if (lengthNote === "long") {
      tips.push(
        "Over 2½ minutes — try to land the main point in the first 30 seconds."
      );
    }
    if (pace === "slow") {
      tips.push(
        "Slow pace — pauses are fine, but keep a conversational speed overall."
      );
    }
    if (pace === "fast") {
      tips.push(
        "Fast pace — slow down a little so the interviewer can follow."
      );
    }
    if (fillerPer100 > 4) {
      tips.push(
        "A lot of filler words (um, like). A silent pause sounds more confident than filling the gap."
      );
    }
    if (words >= 20 && !hasExample) {
      tips.push(
        "Add a specific example — interviewers remember stories, not claims."
      );
    }
    if (words >= 20 && !hasAction) {
      tips.push("Say what YOU did, not just what the team did.");
    }
    if (words >= 20 && !hasOutcome) {
      tips.push("End with what happened as a result.");
    }
    if (tips.length === 0) {
      tips.push("Solid answer — clear, specific, and well paced.");
    }
  }

  return {
    words,
    durationSec,
    wpm,
    pace,
    fillerCount,
    fillerPer100,
    lengthNote,
    hasExample,
    hasAction,
    hasOutcome,
    transcriptAvailable,
    tips,
  };
}
