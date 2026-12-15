"use client";

import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";

/**
 * Tabs of the homepage publication section, one per Publication Type
 * (M8-01, DECISIONS §2.27 answer 7). The only client code of the section:
 * it switches the visible panel; the panels are server-rendered and all of
 * them are in the HTML, the inactive ones `hidden`. WAI-ARIA tabs pattern
 * with automatic activation: `tablist` / `tab` / `tabpanel`, roving
 * `tabIndex`, ArrowLeft / ArrowRight (wrapping), Home and End move focus
 * and selection together. The first tab is active in the server render.
 */
export function PublicationTabs({
  label,
  tabs,
  panels,
}: {
  /** Accessible name of the tablist. */
  label: string;
  tabs: { key: string; label: string }[];
  /** One server-rendered panel per tab, in tab order. */
  panels: ReactNode[];
}) {
  const [active, setActive] = useState(0);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  function select(index: number) {
    setActive(index);
    tabRefs.current[index]?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = tabs.length - 1;
    let next: number | null = null;
    if (event.key === "ArrowRight") next = index === last ? 0 : index + 1;
    else if (event.key === "ArrowLeft") next = index === 0 ? last : index - 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    if (next === null) return;
    event.preventDefault();
    select(next);
  }

  return (
    <div data-home-tabs>
      <div aria-label={label} className="mt-10 flex flex-wrap gap-2" role="tablist">
        {tabs.map((tab, index) => {
          const selected = index === active;
          return (
            <button
              aria-controls={`home-pub-panel-${tab.key}`}
              aria-selected={selected}
              className={`inline-flex min-h-11 items-center rounded-sm border px-4 text-sm font-semibold transition-colors ${
                selected
                  ? "border-ink bg-ink text-white"
                  : "border-line bg-white text-ink hover:border-brand-500 hover:text-brand-700"
              }`}
              data-home-tab={tab.key}
              id={`home-pub-tab-${tab.key}`}
              key={tab.key}
              onClick={() => setActive(index)}
              onKeyDown={(event) => onKeyDown(event, index)}
              ref={(node) => {
                tabRefs.current[index] = node;
              }}
              role="tab"
              tabIndex={selected ? 0 : -1}
              type="button"
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      {tabs.map((tab, index) => (
        <div
          aria-labelledby={`home-pub-tab-${tab.key}`}
          data-home-tab-panel={tab.key}
          hidden={index !== active}
          id={`home-pub-panel-${tab.key}`}
          key={tab.key}
          role="tabpanel"
        >
          {panels[index]}
        </div>
      ))}
    </div>
  );
}
