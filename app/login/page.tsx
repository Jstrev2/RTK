"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/components/auth-provider";
import { SignupCard } from "@/components/account-gate";

function LoginInner() {
  const { user } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  // Only a path on this site: "//host" and "/\host" would leave it.
  const asked = params.get("redirect") ?? "";
  const next = /^\/(?![/\\])/.test(asked) ? asked : "/account";

  useEffect(() => {
    if (user) router.push(next);
  }, [user, next, router]);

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
