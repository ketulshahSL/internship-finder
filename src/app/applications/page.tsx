"use client";

import { useEffect, useState } from "react";
import { Application, Internship } from "@/types";
import { fetchJobs } from "@/lib/jobs/client";
import { mockApplications, mockInternships } from "@/lib/mock-data";
import { loadApplications, upsertApplication, deleteApplication } from "@/lib/storage";
import Link from "next/link";

const statusColors: Record<Application["status"], string> = {
  saved: "bg-zinc-100 text-zinc-700",
  applied: "bg-blue-100 text-blue-800",
  interview: "bg-amber-100 text-amber-800",
  offer: "bg-emerald-100 text-emerald-800",
  rejected: "bg-red-100 text-red-800",
  withdrawn: "bg-zinc-100 text-zinc-500",
};

export default function ApplicationsPage() {
  const [applications, setApplications] = useState<Application[]>([]);
  const [liveJobs, setLiveJobs] = useState<Record<string, Internship>>({});

  useEffect(() => {
    loadApplications(mockApplications).then(setApplications);
    fetchJobs().then(({ jobs }) => {
      setLiveJobs(Object.fromEntries(jobs.map((j) => [j.id, j])));
    });
  }, []);

  async function updateStatus(id: string, status: Application["status"]) {
    const updated = applications.map((a) =>
      a.id === id
        ? {
            ...a,
            status,
            appliedAt:
              status === "applied" && !a.appliedAt
                ? new Date().toISOString().slice(0, 10)
                : a.appliedAt,
          }
        : a
    );
    setApplications(updated);
    const app = updated.find((a) => a.id === id);
    if (app) await upsertApplication(app);
  }

  async function updateNotes(id: string, notes: string) {
    const updated = applications.map((a) =>
      a.id === id ? { ...a, notes } : a
    );
    setApplications(updated);
    const app = updated.find((a) => a.id === id);
    if (app) await upsertApplication(app);
  }

  async function removeApplication(id: string) {
    const updated = applications.filter((a) => a.id !== id);
    setApplications(updated);
    await deleteApplication(id);
  }

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900">My Applications</h1>
          <p className="text-zinc-600 mt-1">
            Track status and notes for every role you care about
          </p>
        </div>
        <Link
          href="/internships"
          className="text-sm font-medium text-indigo-600 hover:text-indigo-800"
        >
          + Find more
        </Link>
      </div>

      {applications.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-12 text-center">
          <p className="text-zinc-500 mb-4">No applications yet.</p>
          <Link
            href="/internships"
            className="inline-flex items-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Browse internships
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {applications.map((app) => {
            const internship =
              liveJobs[app.internshipId] ??
              mockInternships.find((i) => i.id === app.internshipId);
            return (
              <div
                key={app.id}
                className="rounded-xl border border-zinc-200 bg-white p-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-zinc-900">
                      {app.internshipTitle}
                    </h3>
                    <p className="text-sm text-zinc-600">{app.company}</p>
                    {app.appliedAt && (
                      <p className="text-xs text-zinc-400 mt-1">
                        Applied: {app.appliedAt}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={app.status}
                      onChange={(e) =>
                        updateStatus(
                          app.id,
                          e.target.value as Application["status"]
                        )
                      }
                      className={`rounded-full px-3 py-1 text-xs font-medium border-0 ${statusColors[app.status]}`}
                    >
                      <option value="saved">Saved</option>
                      <option value="applied">Applied</option>
                      <option value="interview">Interview</option>
                      <option value="offer">Offer</option>
                      <option value="rejected">Rejected</option>
                      <option value="withdrawn">Withdrawn</option>
                    </select>
                    <button
                      onClick={() => removeApplication(app.id)}
                      className="text-xs text-zinc-400 hover:text-red-600"
                    >
                      Remove
                    </button>
                  </div>
                </div>

                <div className="mt-3">
                  <label className="text-xs font-medium text-zinc-500">
                    Notes
                  </label>
                  <textarea
                    value={app.notes ?? ""}
                    onChange={(e) => updateNotes(app.id, e.target.value)}
                    rows={2}
                    placeholder="Interview dates, contacts, reminders..."
                    className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                {(app.coverLetter || app.tailoredResume) && (
                  <div className="mt-3 space-y-2">
                    {app.coverLetter && (
                      <details>
                        <summary className="text-sm font-medium text-indigo-600 cursor-pointer">
                          Cover letter saved with this application
                        </summary>
                        <pre className="mt-2 max-h-64 overflow-auto rounded-lg bg-zinc-50 p-3 text-xs text-zinc-700 whitespace-pre-wrap">
                          {app.coverLetter}
                        </pre>
                      </details>
                    )}
                    {app.tailoredResume && (
                      <details>
                        <summary className="text-sm font-medium text-indigo-600 cursor-pointer">
                          Tailored resume saved with this application
                        </summary>
                        <pre className="mt-2 max-h-64 overflow-auto rounded-lg bg-zinc-50 p-3 text-xs text-zinc-700 whitespace-pre-wrap">
                          {app.tailoredResume}
                        </pre>
                      </details>
                    )}
                  </div>
                )}

                {internship && (
                  <div className="mt-3 flex gap-3 text-sm">
                    <a
                      href={internship.applicationUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-indigo-600 hover:text-indigo-800 font-medium"
                    >
                      Open application page →
                    </a>
                    <Link
                      href={`/internships/${internship.id}`}
                      className="text-zinc-500 hover:text-zinc-700"
                    >
                      View details
                    </Link>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
