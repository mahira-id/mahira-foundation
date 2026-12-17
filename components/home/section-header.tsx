import type { ReactNode } from "react";

type SectionHeaderProps = {
  index?: string;
  label: string;
  title: string;
  description?: string;
  id: string;
  action?: ReactNode;
};

/**
 * Section header of the homepage. The eyebrow sits above the headline, like
 * "Mulai dari sini" (Owner 2026-12-17, request 2).
 */
export function SectionHeader({
  index,
  label,
  title,
  description,
  id,
  action,
}: SectionHeaderProps) {
  return (
    <div className="flex flex-col gap-5 border-b border-line pb-8 md:flex-row md:items-end md:justify-between">
      <div className="max-w-3xl">
        <p className="eyebrow text-brand-700">
          {index ? `${index} / ` : ""}
          {label}
        </p>
        <h2
          className="mt-4 text-[clamp(2rem,4vw,3.5rem)] font-bold leading-[1.02] tracking-[-0.035em] text-ink"
          id={id}
        >
          {title}
        </h2>
        {description ? (
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted">
            {description}
          </p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
