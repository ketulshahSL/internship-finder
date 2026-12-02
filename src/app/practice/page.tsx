"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/auth/AuthProvider";
import { loadProfile } from "@/lib/storage";
import { fetchJobs } from "@/lib/jobs/client";
import { mockStudent } from "@/lib/mock-data";
import type { Internship, StudentProfile } from "@/types";
import { getInterviewQuestions } from "@/lib/interview-questions";
import { analyzeAnswer, type AnswerFeedback } from "@/lib/interview-feedback";

type PracticeAnswer = {
  videoUrl: string | null;
  transcript: string;
  durationSec: number;
  feedback: AnswerFeedback;
  checks: boolean[];
};

type RecognitionInstance = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult:
    | ((event: {
        results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }>;
      }) => void)
    | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function createRecognition(): RecognitionInstance | null {
  const w = window as unknown as {
    SpeechRecognition?: new () => RecognitionInstance;
    webkitSpeechRecognition?: new () => RecognitionInstance;
  };
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!Ctor) return null;
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

const CHECK_LABELS = [
  "I answered the question that was asked",
  "I gave a specific example of something I did",
  "I kept it focused (under 2½ minutes)",
];

function formatElapsed(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default function PracticePage() {
  const { user, loading: authLoading } = useAuth();
  const [profile, setProfile] = useState<StudentProfile>(mockStudent);
  const [jobs, setJobs] = useState<Internship[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string>("general");
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<Record<number, PracticeAnswer>>({});
  const [showSummary, setShowSummary] = useState(false);

  const [cameraState, setCameraState] = useState<
    "idle" | "ready" | "denied" | "nocam"
  >("idle");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState("");

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recognitionRef = useRef<RecognitionInstance | null>(null);
  const transcriptRef = useRef("");
  const finalCountRef = useRef(0);
  const startRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const previewRef = useRef<HTMLVideoElement | null>(null);
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const reviewRef = useRef<HTMLDivElement | null>(null);
  const summaryRef = useRef<HTMLDivElement | null>(null);
  const scrollAfterSaveRef = useRef(false);

  const selectedJob = useMemo(
    () => jobs.find((j) => j.id === selectedJobId) ?? null,
    [jobs, selectedJobId]
  );
  const { questions, askQuestions } = useMemo(
    () => getInterviewQuestions(selectedJob, profile),
    [selectedJob, profile]
  );

  useEffect(() => {
    loadProfile(mockStudent).then(setProfile);
    fetchJobs({
      companies: user ? (profile.targetCompanies ?? []) : [],
    }).then(({ jobs: liveJobs }) => setJobs(liveJobs));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // A job link (?job=<id>) opens practice for that role.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("job");
    if (id) setSelectedJobId(id);
  }, []);

  // Stop camera/mic and release recordings when leaving the page.
  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      recognitionRef.current?.stop();
      if (timerRef.current) clearInterval(timerRef.current);
      Object.values(answersRef.current).forEach((a) => {
        if (a.videoUrl) URL.revokeObjectURL(a.videoUrl);
      });
    };
  }, []);

  useEffect(() => {
    if (previewRef.current && streamRef.current) {
      previewRef.current.srcObject = streamRef.current;
    }
  }, [cameraState, recording]);

  // After a recording stops, bring the review into view instead of
  // leaving it below the video, off-screen.
  useEffect(() => {
    if (scrollAfterSaveRef.current) {
      scrollAfterSaveRef.current = false;
      const t = setTimeout(() => {
        reviewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 150);
      return () => clearTimeout(t);
    }
  }, [answers]);

  async function startCamera() {
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });
      streamRef.current = stream;
      setCameraState("ready");
    } catch {
      setCameraState("denied");
      setCameraError(
        "Camera or microphone was blocked. Allow access in the browser, or practice without a camera below."
      );
    }
  }

  function startRecording() {
    transcriptRef.current = "";
    finalCountRef.current = 0;
    setLiveTranscript("");
    chunksRef.current = [];
    startRef.current = Date.now();
    setElapsed(0);

    if (streamRef.current) {
      try {
        const recorder = new MediaRecorder(streamRef.current);
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) chunksRef.current.push(e.data);
        };
        recorderRef.current = recorder;
        recorder.start();
      } catch {
        recorderRef.current = null;
      }
    }

    const recognition = createRecognition();
    if (recognition) {
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = "en-US";
      recognition.onresult = (e) => {
        let interim = "";
        for (let i = 0; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) {
            if (i >= finalCountRef.current) {
              transcriptRef.current += `${r[0].transcript} `;
              finalCountRef.current = i + 1;
            }
          } else {
            interim += r[0].transcript;
          }
        }
        setLiveTranscript(interim);
      };
      recognition.onerror = () => {};
      try {
        recognition.start();
        recognitionRef.current = recognition;
      } catch {
        recognitionRef.current = null;
      }
    }

    timerRef.current = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startRef.current) / 1000));
    }, 500);
    setRecording(true);
  }

  function stopRecording() {
    const durationSec = Math.floor((Date.now() - startRef.current) / 1000);
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setRecording(false);

    const transcript = transcriptRef.current.trim();
    const finish = (videoUrl: string | null) => {
      const old = answers[current];
      if (old?.videoUrl) URL.revokeObjectURL(old.videoUrl);
      scrollAfterSaveRef.current = true;
      setAnswers((prev) => ({
        ...prev,
        [current]: {
          videoUrl,
          transcript,
          durationSec,
          feedback: analyzeAnswer(transcript, durationSec),
          checks: prev[current]?.checks ?? [false, false, false],
        },
      }));
    };

    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (recorder && recorder.state !== "inactive") {
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "video/webm",
        });
        finish(chunksRef.current.length ? URL.createObjectURL(blob) : null);
      };
      recorder.stop();
    } else {
      finish(null);
    }
  }

  function changeJob(jobId: string) {
    // A new role means a new question set: start the session fresh.
    Object.values(answers).forEach((a) => {
      if (a.videoUrl) URL.revokeObjectURL(a.videoUrl);
    });
    setAnswers({});
    setCurrent(0);
    setShowSummary(false);
    setSelectedJobId(jobId);
  }

  function startOver() {
    Object.values(answers).forEach((a) => {
      if (a.videoUrl) URL.revokeObjectURL(a.videoUrl);
    });
    setAnswers({});
    setCurrent(0);
    setShowSummary(false);
  }

  const answeredCount = Object.keys(answers).length;
  const answeredAll = answeredCount >= questions.length;

  // Submitting shows the feedback view at the top of the page — scroll
  // to it, or a click from further down the page looks like nothing
  // happened.
  function submitForFeedback() {
    setShowSummary(true);
    setTimeout(() => {
      summaryRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 100);
  }

  function jumpToQuestion(index: number) {    setCurrent(index);
    setShowSummary(false);
    if (answers[index]) {
      setTimeout(() => {
        reviewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 100);
    }
  }

  function toggleCheck(index: number, checkIndex: number) {    setAnswers((prev) => {
      const answer = prev[index];
      if (!answer) return prev;
      const checks = [...answer.checks];
      checks[checkIndex] = !checks[checkIndex];
      return { ...prev, [index]: { ...answer, checks } };
    });
  }

  if (authLoading) {
    return (
      <div className="min-h-screen bg-white">
        <p className="mx-auto max-w-3xl px-4 py-12 text-zinc-600">Loading…</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-white">
      <div className="mx-auto max-w-3xl px-4 py-12">
        <h1 className="text-2xl font-bold text-zinc-900">Mock Interview Practice</h1>
        <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm text-amber-900">
            Sign in to practice interviews for the roles that match your
            profile. Your recordings stay in this browser and are never
            uploaded.
          </p>
          <Link
            href="/auth"
            className="mt-3 inline-block text-sm font-medium text-indigo-700 hover:text-indigo-900"
          >
            Sign in or create an account →
          </Link>
        </div>
      </div>
      </div>
    );
  }

  const answer = answers[current];
  const showPlayback = !recording && answer?.videoUrl;

  return (
    <div className="min-h-screen bg-white">
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-2xl font-bold text-zinc-900">Mock Interview Practice</h1>
      <p className="text-sm text-zinc-600 mt-1">
        Answer out loud, on camera, like a real interview. Watch yourself
        back and read the feedback. Nothing is recorded until you press
        start, and nothing ever leaves this browser.
      </p>

      {answeredCount > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <span className="text-sm text-zinc-600">
            Answered {answeredCount} of {questions.length}
          </span>
          <button
            onClick={submitForFeedback}
            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Submit for feedback →
          </button>
          {answeredAll && !showSummary && (
            <span className="text-sm font-medium text-emerald-700">
              All questions answered — submit for your feedback.
            </span>
          )}
        </div>
      )}

      {showSummary && (
        <div
          ref={summaryRef}
          className="mt-6 rounded-xl border border-zinc-200 bg-white p-4 scroll-mt-20"
        >
          <h2 className="text-base font-semibold text-zinc-900">
            Your feedback
          </h2>
          {(() => {
            const list = Object.values(answers);
            const avgDuration = Math.round(
              list.reduce((s, a) => s + a.durationSec, 0) / list.length
            );
            const totalFillers = list.reduce(
              (s, a) => s + a.feedback.fillerCount,
              0
            );
            const withExample = list.filter(
              (a) => a.feedback.hasExample
            ).length;
            const withOutcome = list.filter(
              (a) => a.feedback.hasOutcome
            ).length;
            const paced = list.filter(
              (a) => a.feedback.pace !== "unknown"
            );
            const avgWpm =
              paced.length > 0
                ? Math.round(
                    paced.reduce((s, a) => s + a.feedback.wpm, 0) /
                      paced.length
                  )
                : 0;
            const totalWords = list.reduce(
              (s, a) => s + a.feedback.words,
              0
            );
            const avgFillerPer100 =
              totalWords > 0
                ? Math.round((totalFillers / totalWords) * 100 * 10) / 10
                : 0;
            return (
              <>
                <div className="mt-2 flex flex-wrap gap-4 text-sm text-zinc-600">
                  <span>Answered {list.length} of {questions.length}</span>
                  <span>Average answer: {formatElapsed(avgDuration)}</span>
                  <span>Filler words total: {totalFillers}</span>
                  <span>
                    Specific example: {withExample}/{list.length}
                  </span>
                  <span>
                    Ended with a result: {withOutcome}/{list.length}
                  </span>
                </div>
                <ul className="mt-3 space-y-1">
                  <li className="text-sm text-zinc-700">
                    • You gave a specific example in {withExample} of{" "}
                    {list.length} answers.
                    {withExample < list.length &&
                      " Interviewers remember stories — add one example per answer."}
                  </li>
                  <li className="text-sm text-zinc-700">
                    • You ended with a result in {withOutcome} of{" "}
                    {list.length} answers.
                    {withOutcome < list.length &&
                      " Finish each answer with what happened because of what you did."}
                  </li>
                  {paced.length > 0 && (
                    <li className="text-sm text-zinc-700">
                      • Pace averaged {avgWpm} words/min.
                      {avgWpm < 110
                        ? " A little slow — aim for a conversational speed."
                        : avgWpm > 170
                          ? " A little fast — slow down slightly so the interviewer can follow."
                          : " Good conversational pace."}
                    </li>
                  )}
                  <li className="text-sm text-zinc-700">
                    • {totalFillers} filler words in total (
                    {avgFillerPer100} per 100 words).
                    {avgFillerPer100 > 4 &&
                      " A silent pause sounds more confident than filling the gap."}
                  </li>
                </ul>
              </>
            );
          })()}
          <div className="mt-4 space-y-3">
            {questions.map((q, i) => {
              const a = answers[i];
              if (!a) return null;
              return (
                <div
                  key={i}
                  className="rounded-lg border border-zinc-100 bg-zinc-50 p-3"
                >
                  <p className="text-sm font-medium text-zinc-900">{q}</p>
                  <p className="mt-1 text-sm text-zinc-600">
                    {formatElapsed(a.durationSec)} · {a.feedback.words} words
                    {a.feedback.pace !== "unknown" &&
                      ` · ${a.feedback.wpm} words/min`}
                    {` · ${a.feedback.fillerCount} filler words`}
                  </p>
                  <p className="mt-1 text-sm text-zinc-700">
                    {a.feedback.tips[0]}
                  </p>
                  <button
                    onClick={() => jumpToQuestion(i)}
                    className="mt-2 text-sm font-medium text-indigo-700 hover:text-indigo-900"
                  >
                    Watch &amp; review this answer →
                  </button>
                </div>
              );
            })}
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              onClick={() => setShowSummary(false)}
              className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Back to questions
            </button>
            <button
              onClick={startOver}
              className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Practice again from the start
            </button>
          </div>
        </div>
      )}

      <div className="mt-6">
        <label className="block text-sm font-medium text-zinc-700 mb-1">
          Practice for a role
        </label>
        <select
          value={selectedJobId}
          onChange={(e) => changeJob(e.target.value)}
          disabled={recording}
          className="w-full sm:w-96 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900"
        >
          <option value="general">General practice ({profile.major || "any major"})</option>
          {jobs.slice(0, 40).map((job) => (
            <option key={job.id} value={job.id}>
              {job.title} — {job.company}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-5">
        <div className="md:col-span-2">
          <h2 className="text-sm font-semibold text-zinc-900 mb-2">Questions</h2>
          <ol className="space-y-2">
            {questions.map((q, i) => (
              <li key={i}>
                <button
                  onClick={() => !recording && jumpToQuestion(i)}
                  disabled={recording}
                  className={`w-full text-left rounded-lg border px-3 py-2 text-sm ${
                    i === current
                      ? "border-indigo-300 bg-indigo-50 text-indigo-900"
                      : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                  } ${answers[i] ? "font-medium" : ""}`}
                >
                  <span className="text-zinc-400 mr-2">{i + 1}.</span>
                  {q}
                  {answers[i] && (
                    <span className="ml-2 text-xs text-emerald-700">✓ answered</span>
                  )}
                </button>
              </li>
            ))}
          </ol>
        </div>

        <div className="md:col-span-3">
          <div className="rounded-xl border border-zinc-200 bg-zinc-950 overflow-hidden">
            {showPlayback ? (
              <video
                key={answer.videoUrl}
                src={answer.videoUrl!}
                controls
                playsInline
                className="w-full aspect-video bg-black"
              />
            ) : cameraState === "ready" || cameraState === "nocam" ? (
              <video
                ref={previewRef}
                autoPlay
                muted
                playsInline
                className="w-full aspect-video bg-black object-cover"
              />
            ) : (
              <div className="aspect-video flex items-center justify-center text-center px-6">
                <p className="text-sm text-zinc-400">
                  Your camera preview appears here. Start the camera when
                  you&apos;re ready — nothing is recorded until you press
                  record.
                </p>
              </div>
            )}
          </div>

          <p className="mt-3 text-base font-medium text-zinc-900">
            {questions[current]}
          </p>

          {cameraError && (
            <p className="mt-2 text-sm text-red-600">{cameraError}</p>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-3">
            {cameraState === "idle" && (
              <>
                <button
                  onClick={startCamera}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
                >
                  Start camera
                </button>
                <button
                  onClick={() => setCameraState("nocam")}
                  className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Practice without camera
                </button>
              </>
            )}
            {(cameraState === "ready" || cameraState === "nocam") &&
              !recording && (
                <button
                  onClick={startRecording}
                  className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
                >
                  ● Start recording
                </button>
              )}
            {recording && (
              <>
                <button
                  onClick={stopRecording}
                  className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
                >
                  ■ Stop &amp; review
                </button>
                <span className="text-sm font-mono text-zinc-700">
                  {formatElapsed(elapsed)}
                </span>
              </>
            )}
            {cameraState === "denied" && (
              <button
                onClick={() => setCameraState("nocam")}
                className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
              >
                Practice without camera
              </button>
            )}
          </div>

          {recording && liveTranscript && (
            <p className="mt-3 text-sm text-zinc-500 italic">{liveTranscript}…</p>
          )}

          {answer && !recording && (
            <div
              ref={reviewRef}
              className="mt-5 rounded-xl border border-zinc-200 bg-white p-4 scroll-mt-20"
            >
              <h3 className="text-sm font-semibold text-zinc-900">
                Your answer — {formatElapsed(answer.durationSec)}
              </h3>
              <div className="mt-2 flex flex-wrap gap-4 text-sm text-zinc-600">
                <span>{answer.feedback.words} words</span>
                <span>
                  Pace:{" "}
                  {answer.feedback.pace === "unknown"
                    ? "—"
                    : `${answer.feedback.wpm} words/min (${answer.feedback.pace})`}
                </span>
                <span>
                  Filler words: {answer.feedback.fillerCount}
                  {answer.feedback.words > 0 &&
                    ` (${answer.feedback.fillerPer100} per 100 words)`}
                </span>
              </div>
              {answer.transcript ? (
                <p className="mt-3 text-sm text-zinc-700 bg-zinc-50 rounded-lg p-3">
                  &ldquo;{answer.transcript}&rdquo;
                </p>
              ) : (
                <p className="mt-3 text-sm text-amber-800 bg-amber-50 rounded-lg p-3">
                  No transcript was captured. Live transcription needs
                  Chrome or Edge with microphone access — the recording
                  and checklist below still work.
                </p>
              )}
              <ul className="mt-3 space-y-1">
                {answer.feedback.tips.map((tip, i) => (
                  <li key={i} className="text-sm text-zinc-700">
                    • {tip}
                  </li>
                ))}
              </ul>
              <div className="mt-4 space-y-2 border-t border-zinc-100 pt-3">
                <p className="text-xs font-medium text-zinc-500">
                  Watch your recording, then check yourself honestly:
                </p>
                {CHECK_LABELS.map((label, i) => (
                  <label key={i} className="flex items-start gap-2 text-sm text-zinc-700">
                    <input
                      type="checkbox"
                      checked={answer.checks[i] || false}
                      onChange={() => toggleCheck(current, i)}
                      className="mt-0.5 h-4 w-4 accent-indigo-600"
                    />
                    {label}
                  </label>
                ))}
              </div>
              <button
                onClick={startRecording}
                disabled={cameraState === "idle" || cameraState === "denied"}
                className="mt-4 rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
              >
                Retake this question
              </button>
              {current < questions.length - 1 ? (
                <button
                  onClick={() => setCurrent(current + 1)}
                  className="mt-4 ml-2 rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
                >
                  Next question →
                </button>
              ) : (
                <button
                  onClick={submitForFeedback}
                  className="mt-4 ml-2 rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
                >
                  Submit for feedback →
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="mt-8 rounded-xl border border-indigo-100 bg-indigo-50 p-4">
        <h2 className="text-sm font-semibold text-indigo-900">
          Questions YOU can ask them
        </h2>
        <p className="text-sm text-indigo-800 mt-1">
          Good candidates ask questions too. These fit this kind of role —
          pick two before a real interview:
        </p>
        <ul className="mt-2 space-y-1">
          {askQuestions.map((q, i) => (
            <li key={i} className="text-sm text-indigo-900">
              • {q}
            </li>
          ))}
        </ul>
      </div>
    </div>
    </div>
  );
}
