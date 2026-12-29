"use client";

import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import { createPortal } from "react-dom";
import { trackEvent } from "@/lib/analytics";
import type { Paint } from "@/lib/shoe-shape";
import type { XrayPage } from "@/lib/shoe-xray";
import type { StageProps } from "@/components/shoe-xray/stage";

/*
 * The way into the 3D viewer. This file is all a shoe page loads up front: the
 * buttons, an empty full-screen dialog, and the flat drawing to show in it
 * until the 3D is ready or when it can't run. three.js, the viewer and this
 * shoe's colors arrive with the first tap.
 */

type Why = "webgl" | "load" | "lost";
const OPEN = "xray:open";
const WHY: Record<Why, string> = {
  webgl: "This browser can’t draw 3D, so here is the flat version.",
  load: "The 3D view didn’t load, so here is the flat version.",
  lost: "The 3D view stopped, so here is the flat version."
};

// Once per shoe until the site is loaded afresh: a re-render, a second opening or a trip to another page and back is not a new runner.
const told = new Set<string>();
const tell = (name: string, shoe: string, params?: Record<string, string>) => {
  const key = [name, shoe, ...Object.values(params ?? {})].join("|");
  if (told.has(key)) return;
  told.add(key);
  trackEvent(name, params);
};

/** Closing takes a step back in the browser's history, which arrives a moment later and would close a viewer opened in between. */
let leaving = false;

/** Opens the viewer. Until the page is ready, and without JavaScript, the one on the photo is a link to the flat drawing. The one beside the drawing only keeps its place. */
export function XrayButton({ where }: { where: "photo" | "section" }) {
  const [ready, setReady] = useState(false);
  // A browser too old for a full-screen dialog keeps the link.
  useEffect(() => setReady("showModal" in document.createElement("dialog")), []);
  const className = "btn btn-sm btn-volt xray-open";
  const text = (
    <>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round">
        <path d="M12 2 2.8 7.2v9.6L12 22l9.2-5.2V7.2L12 2ZM3 7.3l9 5 9-5M12 12.3V22"/>
      </svg>
      {where === "photo" ? "View in 3D" : "Open in 3D"}
    </>
  );
  if (!ready) return where === "photo" ? <a className={className} href="#xray">{text}</a> : <span className={className} style={{ visibility: "hidden" }}>{text}</span>;
  return (
    <button type="button" className={className} aria-haspopup="dialog" onClick={(event) => document.dispatchEvent(new CustomEvent(OPEN, { detail: event.currentTarget }))}>
      {text}
    </button>
  );
}

export default function XrayLauncher({ model }: { model: XrayPage }) {
  const [open, setOpen] = useState(false);
  const holder = useRef<HTMLSpanElement>(null);
  const trigger = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const show = (event: Event) => {
      if (leaving) return;
      trigger.current = (event as CustomEvent<HTMLElement>).detail;
      setOpen(true);
    };
    document.addEventListener(OPEN, show);
    return () => document.removeEventListener(OPEN, show);
  }, []);

  // The button came on screen: this visitor could have opened it.
  useEffect(() => {
    if (!holder.current || !("IntersectionObserver" in window)) return;
    const watch = new IntersectionObserver((seen) => {
      if (!seen.some((entry) => entry.isIntersecting)) return;
      watch.disconnect();
      tell("xray_shown", model.id);
    });
    watch.observe(holder.current);
    return () => watch.disconnect();
  }, [model.id]);

  const closed = useCallback(() => {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }, []);

  return (
    <span ref={holder} className="xray-on-photo">
      <XrayButton where="photo" />
      {open ? createPortal(<Viewer model={model} onClosed={closed} />, document.body) : null}
    </span>
  );
}

async function colorsOf(id: string): Promise<Paint[]> {
  const answer = await fetch(`/api/xray/${id}`);
  if (!answer.ok) throw new Error(`No colors: ${answer.status}`);
  return answer.json();
}

function Viewer({ model, onClosed }: { model: XrayPage; onClosed: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const flat = useRef<HTMLDivElement>(null);
  const closer = useRef<HTMLButtonElement>(null);
  const [stage, setStage] = useState<{ Stage: ComponentType<StageProps>; paint: Paint[] } | null>(null);
  const [state, setState] = useState<"loading" | "ready" | Why>("loading");
  const [attempt, setAttempt] = useState(0);

  // Full screen, with the phone's Back button closing it instead of leaving the shoe page.
  useEffect(() => {
    const box = dialog.current!;
    const page = document.documentElement;
    const before = page.style.overflow;
    const top = window.scrollY;
    let mine = true;
    page.style.overflow = "hidden";
    box.showModal();
    // React's development double run lands here twice; one extra history entry is enough.
    if (!window.history.state?.xray) window.history.pushState({ ...window.history.state, xray: true }, "");
    const onBack = () => {
      mine = false;
      box.close();
    };
    window.addEventListener("popstate", onBack);
    const onClose = () => {
      window.removeEventListener("popstate", onBack);
      page.style.overflow = before;
      onClosed();
      // Going back makes the browser look for the address's #part again, and the page jumps there. Stay where the runner was.
      const stay = () => requestAnimationFrame(() => {
        leaving = false;
        window.scrollTo({ top, behavior: "instant" });
        onClosed();
      });
      if (mine && window.history.state?.xray) {
        leaving = true;
        // Should that step never arrive, the button still works.
        window.setTimeout(() => (leaving = false), 800);
        window.addEventListener("popstate", stay, { once: true });
        window.history.back();
      } else stay();
    };
    box.addEventListener("close", onClose);
    return () => {
      box.removeEventListener("close", onClose);
      window.removeEventListener("popstate", onBack);
      page.style.overflow = before;
    };
  }, [onClosed]);

  // The page's own flat drawing, copied in: nothing extra to load, so it is there even when the network isn't.
  useEffect(() => {
    const art = document.querySelector("[data-xray-art]")?.closest("figure")?.cloneNode(true) as HTMLElement | undefined;
    if (!art) return;
    // Ids must stay unique, and the copy uses its own clips and fades.
    art.querySelectorAll("[id]").forEach((node) => (node.id = `v-${node.id}`));
    for (const name of ["clip-path", "fill", "stroke"])
      art.querySelectorAll(`[${name}^="url(#"]`).forEach((node) => node.setAttribute(name, node.getAttribute(name)!.replace("#", "#v-")));
    flat.current?.replaceChildren(art);
  }, []);

  useEffect(() => {
    let live = true;
    setState("loading");
    Promise.all([import("@/components/shoe-xray/stage"), colorsOf(model.id)]).then(
      ([loaded, paint]) => live && setStage({ Stage: loaded.default, paint }),
      () => live && setState("load")
    );
    return () => {
      live = false;
    };
  }, [attempt, model.id]);

  const failed = state !== "loading" && state !== "ready";
  useEffect(() => {
    // The 3D view, or the button that asked for it again, had the keyboard and is gone.
    if (!dialog.current!.contains(document.activeElement)) closer.current?.focus({ preventScroll: true });
    if (state === "ready") tell("xray_open", model.id);
    else if (state !== "loading") tell("xray_fallback", model.id, { reason: state });
  }, [state, model.id]);

  const onReady = useCallback(() => setState("ready"), []);
  const onFail = useCallback((why: Why) => {
    setStage(null);
    setState(why);
  }, []);
  const onMode = useCallback((mode: string) => tell("xray_mode", model.id, { mode }), [model.id]);

  const said = state === "ready" ? "The 3D view is ready." : failed ? WHY[state as Why] : "Loading the 3D view";

  return (
    <dialog ref={dialog} className="xray" aria-labelledby="xray-title" data-state={state}>
      <header className="xray-bar">
        <h2 id="xray-title">{model.name}</h2>
        <button ref={closer} type="button" className="xray-close" aria-label="Close X-ray" onClick={() => dialog.current?.close()}>
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M2 2l14 14M16 2L2 16" /></svg>
        </button>
      </header>
      <p className="sr-only" role="status">{said}</p>
      <div className="xray-flat" hidden={state === "ready"}>
        <p aria-hidden="true">{said}</p>
        <div ref={flat} />
        {failed && state !== "webgl" ? <button type="button" className="btn btn-sm btn-volt" onClick={() => setAttempt((n) => n + 1)}>Try 3D again</button> : null}
      </div>
      {stage && !failed ? <stage.Stage key={attempt} model={model} paint={stage.paint} onReady={onReady} onFail={onFail} onMode={onMode} /> : null}
    </dialog>
  );
}
