"use client";

import { ReactNode, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "./AuthProvider";

// An account is required for the app itself: profiles, saved jobs,
// tailored materials, and practice all live on the account. The
// public landing page (/) and the auth routes stay open so a new
// visitor can see what the product is and sign in or create an
// account; every other route sends a signed-out visitor to /auth.
const PUBLIC_PATHS = ["/"];

function isPublicPath(pathname: string | null): boolean {
  if (!pathname) return false;
  if (pathname.startsWith("/auth")) return true;
  return PUBLIC_PATHS.includes(pathname);
}

export default function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const isPublic = isPublicPath(pathname);

  useEffect(() => {
    if (!loading && !user && !isPublic) {
      router.replace("/auth");
    }
  }, [loading, user, isPublic, router]);

  if (!isPublic && (loading || !user)) {
    return null;
  }
  return <>{children}</>;
}
