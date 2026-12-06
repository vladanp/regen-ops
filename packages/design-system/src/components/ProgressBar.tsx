import { cn } from "../cn.js";
import type { SemanticTone } from "./Badge.js";

export interface ProgressBarProps {
  readonly label: string;
  readonly value: number;
  readonly max: number;
  readonly tone?: SemanticTone;
  readonly valueLabel?: string;
}

const FILL_TONES: Record<SemanticTone, string> = {
  danger: "bg-status-danger-solid",
  warning: "bg-status-warning-solid",
  info: "bg-status-info-solid",
  success: "bg-status-success-solid",
  neutral: "bg-status-neutral-solid"
};

export function ProgressBar({
  label,
  value,
  max,
  tone = "neutral",
  valueLabel
}: ProgressBarProps) {
  const safeMax = Math.max(1, max);
  const clamped = Math.max(0, Math.min(value, safeMax));
  const pct = Math.round((clamped / safeMax) * 100);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-ink-secondary">{label}</span>
        <span className="font-mono text-ink-primary">{valueLabel ?? `${value}`}</span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        className="h-2 w-full overflow-hidden rounded-full bg-surface-subtle"
      >
        <div
          className={cn("h-full rounded-full transition-all", FILL_TONES[tone])}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
