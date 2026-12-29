"use client";

import { useEffect, useRef, useState } from "react";
import type { Paint } from "@/lib/shoe-shape";
import type { XrayPage } from "@/lib/shoe-xray";
import { beside, createScene, No3D, twoColumns, type Mode, type Place, type Scene, type Tag } from "@/components/shoe-xray/scene";
import { CUE, drawnAs, TO_SCALE } from "@/components/shoe-xray/words";
import "@/components/shoe-xray/stage.css";

export type StageProps = {
  model: XrayPage;
  paint: Paint[];
  onReady: () => void;
  onFail: (why: "webgl" | "load" | "lost") => void;
  onMode: (mode: Mode) => void;
};

const MODES: { id: Mode; label: string }[] = [
  { id: "whole", label: "Whole" },
  { id: "explode", label: "Explode" },
  { id: "cut", label: "Cut open" }
];

const Icon = ({ d }: { d: string }) => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);

type Row = { h: number; y: number };
/** Moves labels up or down until none is on another. */
function stack<T extends Row>(rows: T[], top: number, bottom: number) {
  rows.sort((a, b) => a.y - b.y);
  const space = Math.min(8, Math.max(0, (bottom - top - rows.reduce((sum, row) => sum + row.h, 0)) / rows.length));
  let edge = top;
  for (const row of rows) edge = (row.y = Math.max(row.y, edge + row.h / 2)) + row.h / 2 + space;
  edge = bottom;
  for (const row of [...rows].reverse()) edge = (row.y = Math.min(row.y, edge - row.h / 2)) - row.h / 2 - space;
}
const move = (tag: HTMLElement, x: number, y: number) => (tag.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`);
/** A pointer from a label's edge to a ringed spot on the part. */
const lead = (x: number, y: number, to: Place) => `M${x.toFixed(1)} ${y.toFixed(1)}L${to.x.toFixed(1)} ${to.y.toFixed(1)}m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0`;

/** Puts the labels where they can be read: layer names in a column down the left, measurements by their lines. */
function place(places: Map<string, Place>, tags: Map<string, HTMLElement>, host: HTMLElement, leads: SVGSVGElement) {
  const width = host.clientWidth;
  const height = host.clientHeight;
  const layers: (Row & { tag: HTMLElement; to: Place; w: number })[] = [];
  const sizes = new Map<string, Row & { tag: HTMLElement; to: Place; w: number }>();
  let lines = "";
  for (const [key, tag] of tags) {
    const to = places.get(key);
    const layer = tag.classList.contains("is-layer");
    // A measurement whose line has been zoomed out of sight goes with it.
    const shown = to?.shown && (layer || (to.x > 0 && to.x < width && to.y > 0 && to.y < height + 6));
    tag.style.visibility = shown ? "visible" : "hidden";
    if (!to || !shown) continue;
    const row = { tag, to, y: to.y, w: tag.offsetWidth, h: tag.offsetHeight };
    if (layer) layers.push(row);
    else sizes.set(key, row);
  }
  // On a low screen the line about what is to scale stands in the top right corner.
  const corner = window.innerHeight <= 480 ? 36 : 4;

  const [heel, forefoot, drop] = ["heel", "forefoot", "drop"].map((key) => sizes.get(key));
  if (beside(width, height)) {
    // Past the ends of the shoe, which stand as far from the two lines as they do on every shoe.
    const [hx, fx] = [places.get("heel")?.x ?? 0, places.get("forefoot")?.x ?? 0];
    const long = (fx - hx) / 0.63;
    const right = [drop, forefoot].filter((row) => row !== undefined);
    if (heel) stack([heel], 4, height - 4);
    stack(right, corner, height - 4);
    if (heel) {
      const x = Math.max(6, hx - 0.12 * long - heel.w - 8);
      move(heel.tag, x, heel.y - heel.h / 2);
      lines += lead(x + heel.w, heel.y, heel.to);
    }
    const x = Math.min(width - 6 - Math.max(0, ...right.map((row) => row.w)), fx + 0.25 * long + 8);
    for (const row of right) {
      move(row.tag, x, row.y - row.h / 2);
      lines += lead(x, row.y, row.to);
    }
  } else {
    const across = (row: { to: Place; w: number }) => Math.min(width - row.w - 6, Math.max(6, row.to.x - row.w / 2));
    if (drop) move(drop.tag, across(drop), Math.max(4, drop.to.y - drop.h - 4));
    // Heel and forefoot side by side, however close together their lines are.
    const [a, b] = [heel, forefoot].map((row) => row && { ...row, x: across(row), y: Math.min(height - row.h - 4, row.to.y + 6) });
    const over = a && b ? a.x + a.w + 8 - b.x : 0;
    if (a && b && a.w + b.w + 20 > width) {
      // Very large text: one over the other.
      a.y = Math.min(a.y, height - a.h - b.h - 8);
      b.y = a.y + a.h + 4;
    } else if (a && b && over > 0) {
      a.x = Math.min(Math.max(6, a.x - over / 2), width - a.w - b.w - 14);
      b.x = a.x + a.w + 8;
    }
    for (const row of [a, b]) if (row) move(row.tag, row.x, row.y);
  }

  const left = width > 900 ? width * 0.06 : 10;
  const two = twoColumns(width, height, layers.length);
  layers.sort((a, b) => a.y - b.y);
  // On the right when it would cover the part it names, and every second one when there is no room for all of them on the left.
  const right = new Set(layers.filter(({ to, w }, i) => to.x < width - left - w - 6 && (two ? i % 2 : to.x < left + w + 6)));
  if (two) {
    stack(layers.filter((row) => !right.has(row)), 4, height - 4);
    stack([...right], corner, height - 4);
  } else stack(layers, 4, height - 4);
  for (const row of layers) {
    const x = right.has(row) ? width - left - row.w : left;
    move(row.tag, x, row.y - row.h / 2);
    if (right.has(row)) lines += lead(x, row.y, row.to);
    else if (row.to.x > left + row.w + 6) lines += lead(left + row.w, row.y, row.to);
  }
  for (const path of leads.children) path.setAttribute("d", lines);
}

/** The 3D view and its controls. Loaded with the first tap, never before. */
export default function Stage({ model, paint, onReady, onFail, onMode }: StageProps) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const scene = useRef<Scene | null>(null);
  const tags = useRef(new Map<string, HTMLElement>());
  const leads = useRef<SVGSVGElement>(null);
  const [mode, setMode] = useState<Mode>("whole");
  const [list, setList] = useState<Tag[]>([]);
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    let made: Scene;
    try {
      made = createScene(view.current!, model, paint, {
        reduced: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        onFirstFrame: onReady,
        onLost: () => onFail("lost"),
        onBroken: (error) => {
          console.warn("X-ray: the 3D view broke.", error);
          onFail("load");
        },
        onPick: (key) => setPicked((now) => (now === key ? null : key)),
        onMove: (places) => place(places, tags.current, host.current!, leads.current!)
      });
    } catch (error) {
      console.warn("X-ray: no 3D here.", error);
      onFail(error instanceof No3D ? "webgl" : "load");
      return;
    }
    scene.current = made;
    setList(made.tags("whole"));
    return () => {
      scene.current = null;
      made.dispose();
    };
  }, [model, paint, onReady, onFail]);

  const change = (next: Mode) => {
    setMode(next);
    setPicked(null);
    setList(scene.current?.tags(next) ?? []);
    scene.current?.mode(next);
    onMode(next);
  };
  useEffect(() => scene.current?.pick(picked), [picked]);
  // New labels are in the page now: put them in their places.
  useEffect(() => scene.current?.wake(), [list]);

  const layers = scene.current?.layers ?? [];
  const chosen = layers.find((layer) => layer.key === picked);
  const line = {
    whole: model.profile ? "Drag to turn it. Explode the shoe to see its layers." : "Drag to turn it. Cut it open to see the heights.",
    explode: chosen ? chosen.note : model.component ? `${model.component} included in midsole. Tap a layer for details.` : "Tap a layer to see what it is.",
    cut: model.drop > 0 ? "The orange part is the drop. All three are to scale." : "Zero drop: the sole is as thick at both. Both are to scale."
  }[mode];

  return (
    <>
      <div className="xray-stage" ref={host}>
        <div
          ref={view}
          className="xray-view"
          tabIndex={0}
          role="img"
          aria-label={`3D model of the ${model.name}. Arrow keys turn it, plus and minus zoom.`}
          onKeyDown={(event) => {
            const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key];
            if (step) scene.current?.turn(-step[0], step[1]);
            else if (event.key === "+" || event.key === "=") scene.current?.zoom(1);
            else if (event.key === "-") scene.current?.zoom(-1);
            else if (event.key === "0") scene.current?.reset();
            else return;
            event.preventDefault();
          }}
        />
        <div className="xray-tags">
          <svg ref={leads} className="xray-leads" aria-hidden="true"><path /><path /></svg>
          {list.map((tag) => {
            const ref = (node: HTMLElement | null) => {
              if (node) tags.current.set(tag.key, node);
              else tags.current.delete(tag.key);
            };
            return tag.layer ? (
              <button key={tag.key} ref={ref} type="button" className={`xray-tag is-layer${picked === tag.layer ? " is-on" : ""}`} aria-pressed={picked === tag.layer} onClick={() => setPicked(picked === tag.layer ? null : tag.layer!)}>
                <span>{tag.text}</span>
              </button>
            ) : (
              <span key={tag.key} ref={ref} className={`xray-tag is-${tag.look}`} aria-hidden="true">
                <span>{tag.value !== undefined ? <b>{tag.value}</b> : null}{tag.text}</span>
              </span>
            );
          })}
        </div>
      </div>
      <div className="xray-panel">
        <p className={`xray-line${mode === "explode" ? " is-note" : ""}`} aria-live="polite">
          {line}
          {mode === "cut" ? <span className="sr-only"> {model.shape.heel} mm heel, {model.shape.forefoot} mm forefoot, {model.drop} mm drop.</span> : null}
        </p>
        <div className="xray-controls">
          <div className="xray-modes" role="group" aria-label="View">
            {MODES.filter(({ id }) => !model.profile || id !== "cut").map(({ id, label }) => (
              <button key={id} type="button" aria-pressed={mode === id} onClick={() => mode !== id && change(id)}>{label}</button>
            ))}
          </div>
          <div className="xray-moves" role="group" aria-label="Turn and zoom">
            <button type="button" aria-label="Turn left" onClick={() => scene.current?.turn(2, 0)}><Icon d="M4 10a6.5 6.5 0 1 0 2.2-4.9M6.4 1.6v3.7h3.7" /></button>
            <button type="button" aria-label="Turn right" onClick={() => scene.current?.turn(-2, 0)}><Icon d="M16 10a6.5 6.5 0 1 1-2.2-4.9M13.6 1.6v3.7H9.9" /></button>
            <button type="button" aria-label="Zoom out" onClick={() => scene.current?.zoom(-1)}><Icon d="M4 10h12" /></button>
            <button type="button" aria-label="Zoom in" onClick={() => scene.current?.zoom(1)}><Icon d="M4 10h12M10 4v12" /></button>
            <button type="button" className="xray-reset" onClick={() => scene.current?.reset()}>Reset</button>
          </div>
        </div>
        <details className="xray-truth">
          <summary>{model.profile ? "Unscaled 3D profile" : CUE[0]} <br />{CUE[1]}</summary>
          <p>
            {model.profile ?? `${TO_SCALE} One floor square is 1 cm.`} The outline is traced from the product photo.
            {" "}{drawnAs(model)} Logos are left out.
          </p>
        </details>
      </div>
    </>
  );
}
