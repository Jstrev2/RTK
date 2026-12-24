"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { trackEvent } from "@/lib/analytics";
import { findByName, plainName } from "@/lib/shoe-names";
import styles from "./compare.module.css";

export type PickerShoe = { id: string; name: string; old?: boolean };

type FieldProps = {
  label: string;
  shoes: PickerShoe[];
  picked: PickerShoe | null;
  other: PickerShoe | null;
  onPick: (shoe: PickerShoe | null) => void;
  inputRef?: React.Ref<HTMLInputElement>;
};

function ShoeField({ label, shoes, picked, other, onPick, inputRef }: FieldProps) {
  const id = useId();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const value = picked ? picked.name : text;
  const hits = useMemo(() => (open ? findByName(shoes, picked ? "" : text, other?.id) : []), [open, shoes, picked, text, other]);

  const pick = (shoe: PickerShoe) => {
    onPick(shoe);
    setText("");
    setOpen(false);
  };

  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        ref={inputRef}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open && hits[active] ? `${id}-${active}` : undefined}
        autoComplete="off"
        spellCheck={false}
        placeholder="Type a name, like Ghost 18"
        value={value}
        onFocus={(event) => {
          event.target.select();
          setActive(0);
          setOpen(true);
        }}
        // A click on a box that still has focus opens the list again.
        onClick={() => setOpen(true)}
        onBlur={() => {
          setOpen(false);
          // A name typed in full counts as picked.
          const typed = !picked && shoes.find((shoe) => shoe.id !== other?.id && plainName(shoe.name) === plainName(text));
          if (typed) pick(typed);
        }}
        onChange={(event) => {
          onPick(null);
          setText(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            if (!open) setOpen(true);
            else if (hits.length) setActive((active + (event.key === "ArrowDown" ? 1 : hits.length - 1)) % hits.length);
          } else if (event.key === "Enter" && open && hits[active]) {
            event.preventDefault();
            pick(hits[active]);
          } else if (event.key === "Escape") {
            setOpen(false);
          }
        }}
      />
      {open ? (
        <ul id={`${id}-list`} role="listbox" aria-label={label} className={styles.list}>
          {hits.map((shoe, i) => (
            <li
              key={shoe.id}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              className={i === active ? styles.active : undefined}
              // Before blur closes the list.
              onMouseDown={(event) => {
                event.preventDefault();
                pick(shoe);
              }}
            >
              {shoe.name}
              {shoe.old ? <small>Older version</small> : null}
            </li>
          ))}
          {!hits.length ? (
            <li role="option" aria-disabled="true" aria-selected="false" className={styles.none}>
              No road shoe by that name in our list.
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}

export default function ComparePicker({ shoes }: { shoes: PickerShoe[] }) {
  const router = useRouter();
  const [a, setA] = useState<PickerShoe | null>(null);
  const [b, setB] = useState<PickerShoe | null>(null);
  const [hint, setHint] = useState("");
  const second = useRef<HTMLInputElement>(null);

  // ?a=<shoe> comes from "Pick any shoe" on shoe and comparison pages.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("a");
    const shoe = shoes.find((item) => item.id === id);
    if (!shoe) return;
    setA(shoe);
    second.current?.focus();
  }, [shoes]);

  return (
    <form
      className={styles.picker}
      onSubmit={(event) => {
        event.preventDefault();
        if (!a || !b) {
          setHint("Pick a shoe from each list first.");
          return;
        }
        trackEvent("shoe_compare_pick");
        const [x, y] = a.id < b.id ? [a, b] : [b, a];
        router.push(`/shoes/compare/${x.id}-vs-${y.id}`);
      }}
    >
      <ShoeField label="First shoe" shoes={shoes} picked={a} other={b} onPick={(shoe) => { setA(shoe); setHint(""); }} />
      <ShoeField label="Second shoe" shoes={shoes} picked={b} other={a} onPick={(shoe) => { setB(shoe); setHint(""); }} inputRef={second} />
      <button type="submit" className="btn btn-primary">
        Compare
      </button>
      <p role="status" className={styles.hint}>
        {hint}
      </p>
    </form>
  );
}
