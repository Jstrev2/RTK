"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import s from "../fuel.module.css";

export type PickerGroup = { label: string; options: { key: string; display: string }[] };

/** Two selects and a button: any two products, side by side. */
export default function ComparePicker({ groups }: { groups: PickerGroup[] }) {
  const router = useRouter();
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const ready = Boolean(first && second && first !== second);

  const select = (label: string, value: string, set: (key: string) => void, other: string) => (
    <label className={s.pickerField}>
      <span className={s.numLabel}>{label}</span>
      <select className="select" value={value} onChange={(event) => set(event.target.value)}>
        <option value="">Choose a product</option>
        {groups.map((group) => (
          <optgroup key={group.label} label={group.label}>
            {group.options.map((option) => (
              <option key={option.key} value={option.key} disabled={option.key === other}>
                {option.display}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );

  return (
    <form
      className={`panel-dark ${s.comparePicker}`}
      onSubmit={(event) => {
        event.preventDefault();
        // Same order as pairSlug() on the server, so there is no redirect.
        if (ready) router.push(`/fuel/compare/${[first, second].sort().join("-vs-")}`);
      }}
    >
      {select("First", first, setFirst, second)}
      {select("Second", second, setSecond, first)}
      <button type="submit" className="btn btn-volt" disabled={!ready}>
        Compare
      </button>
    </form>
  );
}
