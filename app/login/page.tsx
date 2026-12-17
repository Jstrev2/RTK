"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/components/auth-provider";
import { SignupCard } from "@/components/account-gate";

function LoginInner() {
  const { user } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const asked = params.get("redirect") ?? "";

  useEffect(() => {
    if (!user) return;
    // Only a path on this site. The browser decides where a value really
    // points (it drops tabs and newlines, so "/<tab>/host" is another site),
    // so resolve it the way the browser would and compare origins.
    let next = "/account";
    try {
      const url = new URL(asked, window.location.origin);
      if (asked.startsWith("/") && url.origin === window.location.origin) next = url.pathname + url.search + url.hash;
    } catch {
      /* not a URL: keep /account */
    }
    router.push(next);
  }, [user, asked, router]);

  return (
    <section className="section container" style={{ maxWidth: 960 }}>
      <SignupCard tool="shoes" initialMode="sign-in" unlocks="get to what you've saved" />
    </section>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginInner />
    </Suspense>
  );
}
