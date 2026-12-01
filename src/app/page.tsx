import Link from "next/link";

export default function Home() {
  return (
    <div className="flex flex-col">
      {/* Hero */}
      <section className="bg-white border-b border-zinc-200">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-20 sm:py-28">
          <div className="max-w-2xl">
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-zinc-900">
              Find internships that actually match you
            </h1>
            <p className="mt-5 text-lg text-zinc-600 leading-relaxed">
              Stop scrolling endless job boards. Upload your profile once, get
              ranked matches, generate tailored cover letters, and track every
              application in one place.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/dashboard"
                className="inline-flex items-center rounded-lg bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700 transition-colors"
              >
                Open Dashboard
              </Link>
              <Link
                href="/internships"
                className="inline-flex items-center rounded-lg border border-zinc-300 bg-white px-5 py-3 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 transition-colors"
              >
                Browse Internships
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6 py-16">
        <h2 className="text-2xl font-bold text-zinc-900 mb-8">
          Phase 1 — What you get
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            {
              title: "Smart Profile",
              desc: "Build a rich profile with skills, preferences, and resume. We use it to rank every opportunity.",
            },
            {
              title: "AI Ranking",
              desc: "Internships sorted by real match score based on skills, location, industry, and major.",
            },
            {
              title: "Cover Letter Generator",
              desc: "One-click tailored cover letters that reference the specific role and your background.",
            },
            {
              title: "Application Tracker",
              desc: "Save roles, mark status (applied / interview / offer), and keep notes in one dashboard.",
            },
          ].map((f) => (
            <div
              key={f.title}
              className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm"
            >
              <h3 className="font-semibold text-zinc-900">{f.title}</h3>
              <p className="mt-2 text-sm text-zinc-600 leading-relaxed">
                {f.desc}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
