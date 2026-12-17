"use client";

import Link from "next/link";
import { useAuth } from "@/components/auth-provider";
import { SignupCard } from "@/components/account-gate";

const KEEPS = [
  "Race plans from the pace calculator, splits and fuel included",
  "Running mixes from the Music Finder, matched to your stride",
  "The shoes you're deciding between",
  "A fuel practice log that shows what your stomach handles"
];

/** Homepage pitch for the free account: what it keeps, and the form. */
export default function AccountPitch() {
  const { user, loading, supabaseAvailable } = useAuth();
  if (!supabaseAvailable) return null;

  return (
    <section className="container home-block">
      <div className="panel-dark home-news">
        <div>
          <span className="eyebrow" style={{ color: "var(--volt)" }}>Free account</span>
          <h2>Plan it once. Pick it up anywhere.</h2>
          <ul className="account-pitch-list">
            {KEEPS.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </div>
        {loading ? (
          <div className="account-pitch-card" aria-busy="true" />
        ) : user ? (
          <div className="account-pitch-card">
            <strong>You&apos;re signed in.</strong>
            <p>Everything you save in the tools lands on your account page, on any device.</p>
            <Link className="btn btn-primary" href="/account">Open my account</Link>
          </div>
        ) : (
          <SignupCard tool="home" unlocks="keep your plans" compact />
        )}
      </div>
    </section>
  );
}
