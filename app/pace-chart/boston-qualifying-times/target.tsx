"use client";

import { useState } from "react";
import Link from "next/link";
import { trackEvent } from "@/lib/analytics";
import { bostonTarget, standards, downhill, type Division } from "@/lib/boston";
import { clockTime, raceMiles } from "@/lib/pace-band";
import s from "../pace-chart.module.css";
import styles from "./target.module.css";

export default function Target() {
  const [age, setAge] = useState(0);
  const [division, setDivision] = useState<Division>("men");
  const [course, setCourse] = useState(0);
  const [buffer, setBuffer] = useState("");
  const result = bostonTarget(age, division, course, buffer);
  const excluded = downhill[course]?.seconds === null;

  return (
    <section className={`container ${styles.panel}`} aria-labelledby="target-title">
      <h2 id="target-title">Find your qualifying pace</h2>
      <div className={styles.inputs}>
        <label>Age on Boston race day
          <select className="select" value={age} onChange={(e) => setAge(Number(e.target.value))}>
            {standards.map((row, i) => <option key={row.age} value={i}>{row.age}</option>)}
          </select>
        </label>
        <label>Division
          <select className="select" value={division} onChange={(e) => setDivision(e.target.value as Division)}>
            <option value="men">Men</option>
            <option value="women">Women</option>
            <option value="nonbinary">Non-binary</option>
          </select>
        </label>
        <label>Net downhill of your qualifier
          <select className="select" value={course} onChange={(e) => setCourse(Number(e.target.value))}>
            {downhill.map((row, i) => <option key={row.label} value={i}>{row.label}</option>)}
          </select>
        </label>
        <label>Optional buffer (min or m:ss)
          <input className="input" value={buffer} placeholder="0:00" maxLength={5} aria-invalid={!excluded && !result}
            onChange={(e) => setBuffer(e.target.value)} />
        </label>
      </div>
      <div role="status" aria-atomic="true">
        {result ? (
          <>
            <p>Standard {clockTime(result.standard)} − course adjustment {clockTime(result.adjustment)} − buffer {clockTime(result.margin)}</p>
            <dl className={s.facts}>
              <div><dt>Chip target</dt><dd>{clockTime(result.target)}</dd></div>
              <div><dt>Per mile</dt><dd>{clockTime(result.target / raceMiles.marathon)}</dd></div>
              <div><dt>Per km</dt><dd>{clockTime(result.target / 42.195)}</dd></div>
              <div><dt>Halfway</dt><dd>{clockTime(result.target / 2)}</dd></div>
            </dl>
          </>
        ) : (
          <p>{excluded
            ? "A course with at least 6,000 ft of net descent is ineligible. Choose another qualifying marathon."
            : "Enter 0 to 30 minutes. For five minutes and seventeen seconds, use 5:17."}</p>
        )}
      </div>
      {result && (
        <>
          <Link className="btn btn-flare" prefetch={false}
            onClick={() => trackEvent("boston_plan_open")}
            href={`/tools/pace-calculator?race=marathon&sec=${result.target}#plan`}>
            Get splits &amp; a printable band
          </Link>
          <p>Paces round to the nearest second. Use the cumulative splits on the band to stay on the exact time.</p>
        </>
      )}
    </section>
  );
}
