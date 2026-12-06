import { cn } from "../cn.js";

export interface FacetOption {
  readonly value: string;
  readonly label: string;
  readonly count: number;
  readonly active: boolean;
}

export interface FacetGroupProps {
  readonly title: string;
  readonly options: readonly FacetOption[];
  readonly onToggle: (value: string) => void;
  readonly testId?: string;
}

export function FacetGroup({ title, options, onToggle, testId }: FacetGroupProps) {
  return (
    <fieldset className="space-y-2" data-testid={testId}>
      <legend className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
        {title}
      </legend>
      <div className="space-y-1">
        {options.map((opt) => (
          <button
            key={opt.value}
            type="button"
            aria-pressed={opt.active}
            onClick={() => onToggle(opt.value)}
            className={cn(
              "flex w-full items-center justify-between rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer",
              opt.active
                ? "border-accent-border bg-accent-soft font-medium text-accent-primary"
                : "border-transparent bg-transparent text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary"
            )}
          >
            <span className="truncate">{opt.label}</span>
            <span
              className={cn(
                "ml-2 rounded-sm px-1.5 py-0.5 font-mono text-[11px]",
                opt.active ? "bg-surface-panel text-accent-primary" : "bg-surface-subtle text-ink-muted"
              )}
            >
              {opt.count}
            </span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}
