"use client";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
export function Specs({
  initial,
}: {
  initial: Record<string, string | number>;
}) {
  const [rows, set] = useState(() =>
    Object.entries(initial).map(([name, value], id) => ({
      id: String(id),
      name,
      value: String(value),
    })),
  );
  return (
    <fieldset className="specs">
      <legend>Technical details</legend>
      <p>Add one feature per row, such as Display and 6.1 inches.</p>
      {rows.map((r) => (
        <div className="specrow" key={r.id}>
          <input
            name="specKey"
            aria-label="Feature"
            placeholder="Feature"
            defaultValue={r.name}
            maxLength={80}
            required
          />
          <input
            name="specValue"
            aria-label="Value"
            placeholder="Value"
            defaultValue={r.value}
            maxLength={500}
            required
          />
          <button
            type="button"
            className="plain"
            aria-label="Remove feature"
            onClick={() => set(rows.filter((x) => x.id !== r.id))}
          >
            <Trash2 />
          </button>
        </div>
      ))}
      <button
        type="button"
        className="outline"
        onClick={() =>
          set([...rows, { id: crypto.randomUUID(), name: "", value: "" }])
        }
      >
        <Plus />
        Add feature
      </button>
    </fieldset>
  );
}
