"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { SignupCard } from "@/components/account-gate";
import { useAuth } from "@/components/auth-provider";
import { trackEvent } from "@/lib/analytics";
import { getSupabaseClient } from "@/lib/supabase-client";
import {
  RACE_DEFS,
  caffeinatedPartner,
  exceedsCaffeineLimit,
  clock,
  finishLabel,
  isPlannable,
  paceLabel,
  picksFor,
  packingCost,
  planFuel,
  rangeForMiles,
  unitFor,
  type FuelProduct,
  type Gut
} from "@/lib/fueling";
import RaceSheet from "@/app/tools/pace-calculator/race-sheet";
import { clockTime, KM_PER_MILE, races, raceSplits, type SplitUnit } from "@/lib/pace-band";
import print from "@/app/tools/pace-calculator/race-plan.module.css";
import FuelPhoto from "./fuel-photo";
import PlanResult from "./plan-result";
import ProductGrid, { ProductBib } from "./product-grid";
import s from "../fuel.module.css";

const GUTS: { id: Gut; label: string; hint: string }[] = [
  { id: "light", label: "Sensitive", hint: "Less carbs an hour, easier on the stomach" },
  { id: "standard", label: "Normal", hint: "The usual guidance for your race length" },
  { id: "trained", label: "Trained", hint: "You've practised big carb intakes in training" }
];

type LogRow = { id: string; run_date: string; run_type: string; distance: string | null; duration: string | null; rating: number | null; notes: string | null };

export default function FuelFinder({ products, defaultKey }: { products: FuelProduct[]; defaultKey: string }) {
  const fuel = useMemo(() => products.filter(isPlannable), [products]);
  const caffeineFree = fuel.find((p) => p.key === defaultKey && !p.caffeineMg) ?? fuel.find((p) => !p.caffeineMg);
  const fallbackKey = caffeineFree?.key ?? "";

  const [unit, setUnit] = useState<SplitUnit>("mi");
  const [race, setRace] = useState("marathon");
  const [customDistance, setCustomDistance] = useState("20");
  const [customUnit, setCustomUnit] = useState<"mi" | "km">("mi");
  const [minutes, setMinutes] = useState(240);
  const [gut, setGut] = useState<Gut>("standard");
  const [productKey, setProductKey] = useState(fallbackKey);
  const [caffeineLate, setCaffeineLate] = useState(false);
  const [copied, setCopied] = useState("");
  const kitRef = useRef<HTMLElement>(null);
  const [ready, setReady] = useState(false);
  const [linkedTime, setLinkedTime] = useState<number | null>(null);

  // Links from plan and product pages arrive with ?race=&t=&p=.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("unit") === "km") setUnit("km");
    const r = params.get("race");
    const seconds = Number(params.get("sec"));
    const t = seconds > 0 ? Math.round(seconds) / 60 : Number(params.get("t"));
    const p = params.get("p");
    const mi = Number(params.get("mi"));
    if (r === "custom" && mi > 0 && mi <= 200) {
      setRace("custom");
      const metric = params.get("distanceUnit") === "km";
      setCustomUnit(metric ? "km" : "mi");
      setCustomDistance(metric ? String(Number((mi * KM_PER_MILE).toFixed(6))) : String(mi));
    } else if (r && RACE_DEFS.some((d) => d.slug === r)) setRace(r);
    if (t >= 1 / 60 && t <= 72 * 60) {
      setMinutes(t);
      setLinkedTime(t);
    }
    if (p && fuel.some((x) => x.key === p)) setProductKey(p);
    setReady(true);
  }, [fuel]);

  const customMiles = Number(customDistance) / (customUnit === "km" ? KM_PER_MILE : 1);
  const invalidDistance = race === "custom" && !(customMiles >= 0.01 && customMiles <= 200);
  // The slider needs a finite range while the runner is editing. Never show
  // or export a plan calculated from a substitute distance.
  const miles = race === "custom"
    ? (invalidDistance ? 1 : customMiles)
    : RACE_DEFS.find((d) => d.slug === race)?.miles ?? 26.219;

  const range = useMemo(() => {
    const def = RACE_DEFS.find((d) => d.slug === race);
    const base = def ?? rangeForMiles(miles);
    if (linkedTime === null) return base;
    // A linked goal can fall outside the usual elite-to-walking slider.
    return { min: Math.min(base.min, Math.floor(linkedTime)), max: Math.max(base.max, Math.ceil(linkedTime)) };
  }, [race, miles, linkedTime]);

  const time = Math.min(range.max, Math.max(range.min, minutes));

  const chooseRace = (slug: string) => {
    setLinkedTime(null);
    setRace(slug);
    const def = RACE_DEFS.find((d) => d.slug === slug);
    setMinutes(def ? def.start : rangeForMiles(miles).start);
  };

  const product = fuel.find((p) => p.key === productKey) ?? caffeineFree;
  const partner = product ? caffeinatedPartner(product, fuel) : undefined;
  const plan = useMemo(
    () =>
      product && !invalidDistance
        ? planFuel({ minutes: time, miles, product, gut, late: caffeineLate && product.caffeineMg === 0 ? partner : undefined })
        : null,
    [product, time, miles, gut, caffeineLate, partner, invalidDistance]
  );
  const picks = useMemo(
    () => picksFor({ minutes: time, miles, products: fuel, defaultKey: fallbackKey, gut }),
    [time, miles, fuel, fallbackKey, gut]
  );

  useEffect(() => {
    if (!ready || invalidDistance) return;
    const params = new URLSearchParams();
    params.set("race", race);
    params.set("t", String(Math.round(time)));
    if (!Number.isInteger(time)) params.set("sec", String(Math.round(time * 60)));
    if (race === "custom") {
      params.set("mi", String(miles));
      if (customUnit === "km") params.set("distanceUnit", "km");
    }
    if (unit === "km") params.set("unit", unit);
    if (product && product.key !== fallbackKey) params.set("p", product.key);
    window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`);
  }, [ready, race, time, miles, product, fallbackKey, unit, customUnit, invalidDistance]);

  const choose = (next: FuelProduct) => {
    setProductKey(next.key);
    setCaffeineLate(false);
    setCopied("");
    trackEvent("fuel_product_select", { product: next.key });
  };

  const blocked = plan && exceedsCaffeineLimit(plan);
  const cost = plan && !blocked ? packingCost(plan) : null;
  const preset = races.find(d => d.id === race);
  const printMiles = preset?.miles || miles;
  const printSeconds = Math.round(time * 60);
  const printRows = raceSplits(printMiles, printSeconds, unit);
  const packingText = plan && !blocked
    ? [
        `Fuel for ${race === "custom" ? `${Number(customDistance)} ${customUnit}` : RACE_DEFS.find((d) => d.slug === race)?.label} in ${finishLabel(time)}`,
        ...(() => {
          const counts = new Map<string, number>();
          plan.servings.forEach((sv) => counts.set(sv.product.display, (counts.get(sv.product.display) ?? 0) + 1));
          if (plan.spare) counts.set(plan.product.display, (counts.get(plan.product.display) ?? 0) + plan.spare);
          return Array.from(counts.entries()).map(([name, count]) => `${count} x ${name}`);
        })(),
        plan.servings.map((sv) => `${clock(sv.at)} ${sv.product.display}`).join(" · ") +
          (plan.totalCaffeine ? ` · Scheduled caffeine ${plan.totalCaffeine} mg. Check labels and other sources.` : "")
      ].join("\n")
    : "";

  return (
    <div className={`${s.finder} ${print.fuelPage}`}>
      <section className={`page-hero ${s.finderHero}`}>
        <div className="container">
          <span className="eyebrow">Fuel Finder</span>
          <h1>When to fuel, and with what.</h1>
          <p className="page-hero-sub">Pick the race, drag to your finish time. Done.</p>
        </div>
      </section>

      <section className="container">
        <div className={`panel-dark ${s.controls}`}>
          <div className={`chips ${s.raceChips}`} role="group" aria-label="Race">
            {RACE_DEFS.map((def) => (
              <button key={def.slug} type="button" className={`chip ${s.darkChip} ${race === def.slug ? "is-on" : ""}`} onClick={() => chooseRace(def.slug)}>
                {def.short}
              </button>
            ))}
            <button type="button" className={`chip ${s.darkChip} ${race === "custom" ? "is-on" : ""}`} onClick={() => chooseRace("custom")}>
              Custom
            </button>
          </div>
          {race === "custom" ? (
            <div className={s.customRow}>
              <input
                className={`input ${s.customInput}`}
                type="number"
                min={customUnit === "km" ? 0.01609344 : 0.01}
                max={customUnit === "km" ? 321.8688 : 200}
                aria-invalid={invalidDistance}
                step="any"
                inputMode="decimal"
                value={customDistance}
                onChange={(event) => { setLinkedTime(null); setCustomDistance(event.target.value); }}
                aria-label="Distance"
              />
              <div className="chips">
                {(["mi", "km"] as const).map((unit) => (
                  <button key={unit} type="button" className={`chip ${s.darkChip} ${customUnit === unit ? "is-on" : ""}`} onClick={() => { setLinkedTime(null); setCustomUnit(unit); setUnit(unit); }}>
                    {unit}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          {invalidDistance && <p role="status">Enter a distance between 0.01 and 200 miles or the equivalent in km.</p>}
          <div className={s.timeRow}>
            <div className={s.timeRead}>
              <span className={s.numLabel}>Finish time</span>
              <b className={`clock ${s.bigClock}`}>{finishLabel(time)}</b>
              <span className="split on-dark">
                <b>{invalidDistance ? "—" : unit === "km" ? `${clockTime(time * 60 / (miles * KM_PER_MILE))}/km` : paceLabel(time, miles)}</b>
              </span>
            </div>
            <input
              className={s.slider}
              type="range"
              min={range.min}
              max={range.max}
              step={Number.isInteger(time) ? 1 : "any"}
              value={time}
              onChange={(event) => setMinutes(Math.max(1, Math.round(Number(event.target.value))))}
              aria-label="Finish time"
              aria-valuetext={finishLabel(time)}
              style={{ ["--fill" as string]: `${((time - range.min) / (range.max - range.min)) * 100}%` }}
            />
            <div className={s.sliderEnds}>
              <span>{finishLabel(range.min)}</span>
              <span>{finishLabel(range.max)}</span>
            </div>
          </div>
          <div className={s.gutRow}>
            <span className={s.numLabel}>Your stomach</span>
            <div className="chips">
              {GUTS.map((option) => (
                <button key={option.id} type="button" title={option.hint} className={`chip ${s.darkChip} ${gut === option.id ? "is-on" : ""}`} onClick={() => setGut(option.id)}>
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {plan && product ? (
          <div className={`panel ${s.resultPanel}`}>
            {plan.need !== "none" ? (
              <div className={s.usingRow}>
                <span className={s.usingPhoto}>
                  <FuelPhoto product={product} eager />
                </span>
                <span className={s.usingText}>
                  <span className="bib-meta">Using</span>
                  <b>{product.display}</b>
                  <span className={s.usingStats}>
                    {product.carbs}g carbs · {product.sodiumMg}mg sodium{product.caffeineMg ? ` · ${product.caffeineMg}mg caffeine` : ""}
                  </span>
                </span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => kitRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
                >
                  Change
                </button>
              </div>
            ) : null}
            <PlanResult plan={plan} />
            {blocked && caffeineFree && (
              <button type="button" className="btn btn-flare" onClick={() => choose(caffeineFree)}>
                Use {caffeineFree.display} without caffeine
              </button>
            )}
          </div>
        ) : null}
      </section>

      {plan && !blocked && printRows.length > 0 && (
        <>
          <section className={`container ${print.fuelPrint}`}>
            <div className="chips" role="group" aria-label="Printed split units">
              {(["mi", "km"] as const).map(u => (
                <button className="chip" key={u} aria-pressed={u === unit} onClick={() => setUnit(u)}>
                  {u === "mi" ? "Miles" : "Kilometers"}
                </button>
              ))}
              <button className="btn btn-flare" type="button" onClick={() => { trackEvent("pace_band_print", { source: "fuel" }); window.print(); }}>Print pace band &amp; fuel plan</button>
            </div>
            {(gut !== "standard" || caffeineLate) && (
              <p>The printout includes your adjustments. The page link leaves out your stomach and late caffeine settings.</p>
            )}
          </section>
          <RaceSheet unit={unit} splits={printRows} plan={plan} finish={clockTime(printSeconds)}
            pace={clockTime(printSeconds / printMiles)}
            raceName={preset?.miles ? preset.label : `${Number(customDistance)} ${customUnit}`} />
        </>
      )}

      {plan && plan.need !== "none" ? (
        <section className={`container ${s.kit}`} ref={kitRef} id="kit">
          <div className="section-head">
            <h2>Your kit</h2>
            {partner && product?.caffeineMg === 0 ? (
              <button type="button" className={`chip ${caffeineLate ? "is-on" : ""}`} onClick={() => setCaffeineLate(!caffeineLate)}>
                Caffeine late: {partner.display}
              </button>
            ) : null}
          </div>

          {picks.length ? (
            <div className={s.picks}>
              {picks.map((pick) => {
                const shownProduct = pick.plan.late ?? pick.plan.product;
                const count = pick.plan.servings.length;
                return (
                  <ProductBib
                    key={pick.id}
                    product={shownProduct}
                    badge={pick.label}
                    selected={product?.key === pick.plan.product.key && (pick.id === "caffeine") === caffeineLate}
                    onSelect={() => {
                      choose(pick.plan.product);
                      setCaffeineLate(pick.id === "caffeine");
                    }}
                    countLine={
                      pick.id === "caffeine"
                        ? `Last ${pick.plan.servings.filter((sv) => sv.product.caffeineMg > 0).length} of ${count}`
                        : `${count} ${unitFor(pick.plan.product.type, count)}`
                    }
                  />
                );
              })}
            </div>
          ) : null}

          <>
              {!blocked && <div className={s.packing}>
                <div>
                  <h3>Packing list</h3>
                  <ul className={s.packList}>
                    {packingText
                      .split("\n")
                      .slice(1, -1)
                      .map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                  </ul>
                  {product && product.flavors.length ? (
                    <div className={`chips ${s.flavors}`}>
                      {product.flavors.slice(0, 12).map((flavor) => (
                        <span key={flavor} className="tag">
                          {flavor}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
                <div className={s.packStats}>
                  <span className="split">
                    <b>{plan.totalCarbs}</b>g carbs
                  </span>
                  <span className="split">
                    <b>{plan.sodiumPerHour}</b>mg sodium/hr
                  </span>
                  <span className="split">
                    <b>{plan.totalCaffeine}</b>mg caffeine
                  </span>
                  {cost != null ? (
                    <span className="split">
                      <b>${cost.toFixed(2)}</b>
                    </span>
                  ) : null}
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      const show = (label: string) => {
                        setCopied(label);
                        setTimeout(() => setCopied(""), 2400);
                      };
                      const copiedOk = () => {
                        trackEvent("fuel_list_copy");
                        show("Copied");
                      };
                      // Older browsers and non-secure pages have no clipboard API.
                      const fallback = () => (copyWithSelection(packingText) ? copiedOk() : show("Couldn't copy"));
                      if (navigator.clipboard) navigator.clipboard.writeText(packingText).then(copiedOk, fallback);
                      else fallback();
                    }}
                  >
                    {copied || "Copy list"}
                  </button>
                </div>
              </div>}

              <h3 className={s.kitHead}>Swap the product</h3>
              <ProductGrid products={fuel} onSelect={choose} selectedKey={product?.key} pageSize={12} plannableOnly />

              <PracticeLog productName={product?.display ?? ""} race={race} minutes={time} />
            </>
        </section>
      ) : null}

      <section className="container">
        <details className="fineprint">
          <summary>How this works</summary>
          <p>
            Under an hour you don&apos;t need fuel. From 60 to 75 minutes one serving is optional. Longer races get carbs at a
            steady rhythm: about 45g an hour up to two hours, 55g to 2:30 and 65g past that (20g less for a sensitive stomach,
            25g more for a trained one, up to 90g; at most 45g at walk-run pace, which is our own rule). The first serving comes at about 20 minutes or later and nothing in the last
            15 minutes, since it won&apos;t reach your legs before the line. A late caffeine swap is optional. Individual sensitivity varies. Check all sources of caffeine, including pre-race drinks.
          </p>
          <p>
            Based on the ACSM and IOC consensus on carbohydrate during exercise. Nutrition comes from each brand&apos;s own
            product page. Practise any plan on long runs first. <Link href="/fuel">Browse every product</Link>.
          </p>
        </details>
      </section>
    </div>
  );
}

/** Copies text through a hidden text box; true when the browser says it worked. */
function copyWithSelection(text: string): boolean {
  const box = document.createElement("textarea");
  box.value = text;
  box.setAttribute("readonly", "");
  box.style.position = "fixed";
  box.style.opacity = "0";
  document.body.appendChild(box);
  box.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  box.remove();
  return ok;
}

function PracticeLog({ productName, race, minutes }: { productName: string; race: string; minutes: number }) {
  const { user, supabaseAvailable } = useAuth();
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [form, setForm] = useState({ date: "", distance: "", duration: "", rating: "4", notes: "" });

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;
    let active = true;
    setStatus("loading");
    supabase
      .from("fueling_logs")
      .select("id, run_date, run_type, distance, duration, rating, notes")
      .eq("user_id", user.id)
      .order("run_date", { ascending: false })
      .limit(20)
      .then(({ data, error }) => {
        if (!active) return;
        setStatus(error ? "error" : "idle");
        if (!error) setLogs((data as LogRow[]) ?? []);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const add = async (event: React.FormEvent) => {
    event.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase || !user || !form.date) return;
    setStatus("loading");
    const { data, error } = await supabase
      .from("fueling_logs")
      .insert({
        user_id: user.id,
        run_date: form.date,
        run_type: race === "custom" ? "long_run" : race,
        distance: form.distance || null,
        duration: form.duration || finishLabel(minutes),
        rating: Number(form.rating),
        notes: [productName, form.notes].filter(Boolean).join(": ")
      })
      .select("id, run_date, run_type, distance, duration, rating, notes")
      .single();
    if (error || !data) {
      setStatus("error");
      return;
    }
    setLogs((current) => [data as LogRow, ...current]);
    setStatus("idle");
    setForm({ date: "", distance: "", duration: "", rating: "4", notes: "" });
  };

  if (!user && supabaseAvailable) {
    return (
      <div className={s.log}>
        <h3>Practice log</h3>
        <p className={s.muted}>Log each long run you fuel on. After a few, you&apos;ll know what your stomach handles.</p>
        <SignupCard unlocks="keep a practice log" tool="fuel" />
      </div>
    );
  }

  return (
    <div className={s.log}>
      <h3>Practice log</h3>
      <form className={s.logForm} onSubmit={add}>
        <input className="input" type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} aria-label="Date" />
        <input className="input" placeholder="Distance" value={form.distance} onChange={(e) => setForm({ ...form, distance: e.target.value })} aria-label="Distance" />
        <input className="input" placeholder={finishLabel(minutes)} value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })} aria-label="Time" />
        <select className="select" value={form.rating} onChange={(e) => setForm({ ...form, rating: e.target.value })} aria-label="How did your stomach feel">
          <option value="5">Stomach: great</option>
          <option value="4">Stomach: fine</option>
          <option value="3">Stomach: so-so</option>
          <option value="2">Stomach: rough</option>
          <option value="1">Stomach: bad</option>
        </select>
        <input className={`input ${s.logNotes}`} placeholder={`Notes (logged with ${productName || "your product"})`} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} aria-label="Notes" />
        <button className="btn btn-flare" type="submit" disabled={status === "loading"}>
          Log it
        </button>
      </form>
      {status === "error" ? <p className="form-message">Couldn&apos;t reach your log. Try again.</p> : null}
      {logs.length ? (
        <ul className={s.logList}>
          {logs.map((row) => (
            <li key={row.id}>
              <span className="split">
                <b>{row.run_date}</b>
              </span>
              <span>{[row.distance, row.duration].filter(Boolean).join(" · ")}</span>
              <span className={s.logNote}>{row.notes}</span>
              <span className="split">
                <b>{row.rating ?? "-"}</b>/5
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className={s.muted}>Log each long run you fuel on. After a few, you&apos;ll know what your stomach handles.</p>
      )}
    </div>
  );
}
