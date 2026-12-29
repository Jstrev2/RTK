"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { SignupCard } from "@/components/account-gate";
import Announce from "@/components/announce";
import { useAuth } from "@/components/auth-provider";
import { trackEvent } from "@/lib/analytics";
import { useToolResult } from "@/lib/use-tool-result";
import { lazySupabase } from "@/lib/lazy-supabase";
import {
  RACE_DEFS,
  caffeinatedPartner,
  exceedsCaffeineLimit,
  clock,
  finishLabel,
  isPlannable,
  paceLabel,
  pickCount,
  picksFor,
  packingCost,
  planFuel,
  plausibleFinish,
  rangeForMiles,
  rateText,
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
  // Set once the runner swaps something from the kit, which sits far below the plan.
  const [swapped, setSwapped] = useState(false);
  const planRef = useRef<HTMLDivElement>(null);
  const kitRef = useRef<HTMLElement>(null);
  const [ready, setReady] = useState(false);
  const [linkedTime, setLinkedTime] = useState<number | null>(null);
  /** Minutes a mile, held while a custom distance is typed so 5, 50 and 50.5 all keep the runner's pace. */
  const heldPace = useRef<number | null>(null);

  // Links from plan and product pages arrive with ?race=&t=&p=. A shared link
  // also carries the stomach setting and the late caffeine swap.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("unit") === "km") setUnit("km");
    const r = params.get("race");
    const seconds = Number(params.get("sec"));
    const t = seconds > 0 ? Math.round(seconds) / 60 : Number(params.get("t"));
    const p = params.get("p");
    // 15K and 10 miles have no button here, so they open as a custom distance.
    const other = races.find((x) => x.id === r && x.miles && !RACE_DEFS.some((d) => d.slug === r));
    const mi = other ? other.miles : Number(params.get("mi"));
    let raceMiles = RACE_DEFS.find((d) => d.slug === "marathon")!.miles;
    const def = RACE_DEFS.find((d) => d.slug === r);
    if ((r === "custom" || other) && mi > 0 && mi <= 200) {
      raceMiles = mi;
      setRace("custom");
      setMinutes(rangeForMiles(mi).start);
      const metric = params.get("distanceUnit") === "km" || Boolean(other?.id.endsWith("k"));
      setCustomUnit(metric ? "km" : "mi");
      setCustomDistance(metric ? String(Number((mi * KM_PER_MILE).toFixed(6))) : String(mi));
    } else if (def) {
      raceMiles = def.miles;
      setRace(def.slug);
      setMinutes(def.start);
    }
    // A 5 minute marathon in the address is a typo: keep the usual start time.
    const usual = def ?? rangeForMiles(raceMiles);
    if ((t >= usual.min && t <= usual.max) || (t > 0 && plausibleFinish(t, raceMiles))) {
      setMinutes(t);
      setLinkedTime(t);
    }
    if (p && fuel.some((x) => x.key === p)) setProductKey(p);
    const stomach = GUTS.find(({ id }) => id === params.get("gut"));
    if (stomach) setGut(stomach.id);
    if (params.get("caf") === "late") setCaffeineLate(true);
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
    heldPace.current = null;
    setRace(slug);
    const def = RACE_DEFS.find((d) => d.slug === slug);
    const typed = customMiles >= 0.01 && customMiles <= 200 ? customMiles : 1;
    setMinutes(def ? def.start : rangeForMiles(typed).start);
  };

  const chooseDistance = (value: string, unitNow: SplitUnit) => {
    setCustomDistance(value);
    setCustomUnit(unitNow);
    const next = Number(value) / (unitNow === "km" ? KM_PER_MILE : 1);
    if (!invalidDistance) heldPace.current ??= time / miles;
    if (!(next >= 0.01 && next <= 200) || !heldPace.current) return;
    setLinkedTime(null);
    setMinutes(Math.max(1, Math.round(next * heldPace.current)));
  };

  const product = fuel.find((p) => p.key === productKey) ?? caffeineFree;
  const partner = product && !product.caffeineMg ? caffeinatedPartner(product, fuel) : undefined;
  const latePlan = useMemo(
    () => (product && partner && !invalidDistance ? planFuel({ minutes: time, miles, product, gut, late: partner }) : null),
    [product, time, miles, gut, partner, invalidDistance]
  );
  const lateOn = caffeineLate && Boolean(latePlan?.late);
  const plan = useMemo(
    () => (lateOn ? latePlan : product && !invalidDistance ? planFuel({ minutes: time, miles, product, gut }) : null),
    [product, time, miles, gut, lateOn, latePlan, invalidDistance]
  );
  useToolResult("fuel_plan_built", ready, Boolean(plan), [race, time, miles, product?.key, gut, lateOn].join("|"));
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
    if (gut !== "standard") params.set("gut", gut);
    if (caffeineLate && partner) params.set("caf", "late");
    window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`);
  }, [ready, race, time, miles, product, fallbackKey, unit, customUnit, gut, caffeineLate, partner, invalidDistance]);

  const choose = (next: FuelProduct) => {
    setProductKey(next.key);
    setCaffeineLate(false);
    setCopied("");
    setSwapped(true);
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
        ...plan.packs.map(({ product: item, count }) => `${count} x ${item.display}`),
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
          <p className="page-hero-sub">Pick a race, drag to your time. Done.</p>
        </div>
      </section>

      <section className="container">
        <div className={`panel-dark ${s.controls}`}>
          <div className={`chips ${s.raceChips}`} role="group" aria-label="Race">
            {RACE_DEFS.map((def) => (
              <button key={def.slug} type="button" className={`chip ${s.darkChip} ${race === def.slug ? "is-on" : ""}`} aria-pressed={race === def.slug} onClick={() => chooseRace(def.slug)}>
                {def.short}
              </button>
            ))}
            <button type="button" className={`chip ${s.darkChip} ${race === "custom" ? "is-on" : ""}`} aria-pressed={race === "custom"} onClick={() => chooseRace("custom")}>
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
                onChange={(event) => chooseDistance(event.target.value, customUnit)}
                aria-label="Distance"
              />
              <div className="chips">
                {(["mi", "km"] as const).map((unit) => (
                  <button key={unit} type="button" className={`chip ${s.darkChip} ${customUnit === unit ? "is-on" : ""}`} aria-pressed={customUnit === unit} onClick={() => { chooseDistance(customDistance, unit); setUnit(unit); }}>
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
              onChange={(event) => { heldPace.current = null; setMinutes(Math.max(1, Math.round(Number(event.target.value)))); }}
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
                <button key={option.id} type="button" title={option.hint} className={`chip ${s.darkChip} ${gut === option.id ? "is-on" : ""}`} aria-pressed={gut === option.id} onClick={() => setGut(option.id)}>
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {plan && product ? (
          <div className={`panel ${s.resultPanel}`} ref={planRef} tabIndex={-1}>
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
                  onClick={() => scrollToBlock(kitRef.current)}
                >
                  Change
                </button>
              </div>
            ) : null}
            <PlanResult plan={plan} />
            <Announce text={`${finishLabel(time)}: ${plan.need === "none" ? "no fuel needed" : blocked ? "too much caffeine for one plan" : `pack ${plan.packs.map(({ product: item, count }) => `${count} ${item.display}`).join(" and ")}, first at ${clock(plan.servings[0]?.at ?? 0)}`}`} />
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
          </section>
          <RaceSheet unit={unit} splits={printRows} plan={plan} finish={clockTime(printSeconds)}
            pace={clockTime(printSeconds / (printMiles * (unit === "km" ? KM_PER_MILE : 1)))}
            raceName={preset?.miles ? preset.label : `${Number(customDistance)} ${customUnit}`} />
        </>
      )}

      {plan && plan.need !== "none" ? (
        <section className={`container ${s.kit}`} ref={kitRef} id="kit">
          <div className="section-head">
            <h2>Your kit</h2>
            {partner && latePlan?.late ? (
              <button type="button" className={`chip ${lateOn ? "is-on" : ""}`} aria-pressed={lateOn} onClick={() => { setCaffeineLate(!caffeineLate); setSwapped(true); }}>
                Caffeine late: {partner.display}, {latePlan.totalCaffeine}mg in all
              </button>
            ) : null}
          </div>

          {picks.length ? (
            <div className={s.picks}>
              {picks.map((pick) => {
                const shownProduct = pick.plan.late ?? pick.plan.product;
                return (
                  <ProductBib
                    key={pick.id}
                    product={shownProduct}
                    badge={pick.label}
                    selected={product?.key === pick.plan.product.key && (pick.id === "caffeine") === lateOn}
                    onSelect={() => {
                      choose(pick.plan.product);
                      setCaffeineLate(pick.id === "caffeine");
                    }}
                    countLine={pickCount(pick)}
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

              <div role="status" className={s.updated}>
                {swapped ? (
                  <span>
                    {blocked ? `Too much caffeine: ${plan.totalCaffeine}mg.` : `Plan updated: ${plan.used} ${unitFor(plan.product.type, plan.used)}.`}{" "}
                    <button
                      type="button"
                      onClick={() => {
                        setSwapped(false);
                        scrollToBlock(planRef.current);
                        planRef.current?.focus({ preventScroll: true });
                      }}
                    >
                      See plan
                    </button>
                  </span>
                ) : null}
              </div>

              <PracticeLog productName={product?.display ?? ""} race={race} minutes={time} />
            </>
        </section>
      ) : null}

      <section className="container">
        <details className="fineprint">
          <summary>How this works</summary>
          {plan && plan.need !== "none" && !blocked ? <p>{rateText(plan)}</p> : null}
          <p>
            Under an hour you don&apos;t need fuel. From 60 to 75 minutes a small amount is optional. Longer races get carbs at a
            steady rhythm. We aim for about 45g an hour up to two hours, 55g around 2:15 and 65g from 2:30. A sensitive stomach
            gets 20g less and a trained one 25g more, up to 90g. Slower than 12:00 a mile the aim eases down, to 45g at 15:00,
            because easier running burns fewer carbs. The slope is our own.
          </p>
          <p>
            The first serving comes at 20 to 30 minutes, and nothing in the last 15, since it won&apos;t reach your legs before
            the line. Anything over 30g of carbs is split into parts. A drink mix is held to 0.8 L an hour. When a brand
            doesn&apos;t say how much water to use, we count a 500 ml bottle.
          </p>
          <p>
            A late caffeine swap is optional and people react to it differently. Count every source, including drinks before the
            race. Carb ranges are based on the ACSM and IOC consensus. Nutrition comes from each brand&apos;s own product page.
            Practise any plan on long runs first. <Link href="/fuel">Browse every product</Link>.
          </p>
        </details>
      </section>
    </div>
  );
}

const scrollToBlock = (element: HTMLElement | null) =>
  element?.scrollIntoView({
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    block: "start"
  });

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
    if (!user) return;
    let active = true;
    void (async () => {
      const supabase = await lazySupabase();
      if (!supabase || !active) return;
      setStatus("loading");
      const { data, error } = await supabase
        .from("fueling_logs")
        .select("id, run_date, run_type, distance, duration, rating, notes")
        .eq("user_id", user.id)
        .order("run_date", { ascending: false })
        .limit(20);
      if (!active) return;
      setStatus(error ? "error" : "idle");
      if (!error) setLogs((data as LogRow[]) ?? []);
    })();
    return () => {
      active = false;
    };
  }, [user]);

  const add = async (event: React.FormEvent) => {
    event.preventDefault();
    const supabase = await lazySupabase();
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
