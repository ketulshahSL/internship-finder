"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";

const links = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/internships", label: "Find Internships" },
  { href: "/practice", label: "Practice" },
  { href: "/applications", label: "My Applications" },
  { href: "/profile", label: "Profile" },
];

export default function Navbar() {
  const pathname = usePathname();
  const { user, loading, configured, signOut } = useAuth();

  return (
    <nav className="border-b border-zinc-200 bg-white sticky top-0 z-50">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex h-14 items-center justify-between">
          <Link href="/dashboard" className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-indigo-600 flex items-center justify-center">
              <span className="text-white font-bold text-sm">IF</span>
            </div>
            <span className="font-semibold text-zinc-900 hidden sm:block">
              Internship Finder
            </span>
          </Link>

          <div className="flex items-center gap-1 sm:gap-3">
            {links.map((link) => {
              const isActive = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-indigo-50 text-indigo-700"
                      : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
            {!loading && (
              <>
                {user ? (
                  <button
                    onClick={() => signOut()}
                    className="ml-1 px-3 py-1.5 rounded-md text-sm font-medium text-zinc-600 hover:bg-zinc-50"
                    title={user.email || ""}
                  >
                    Sign out
                  </button>
                ) : (
                  <Link
                    href="/auth"
                    className="ml-1 px-3 py-1.5 rounded-md text-sm font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100"
                  >
                    {configured ? "Sign in" : "Sign in"}
                  </Link>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}
