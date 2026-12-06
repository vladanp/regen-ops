import type { HTMLAttributes } from "react";
import { cn } from "../cn.js";
import type { SemanticTone } from "./Badge.js";

export interface StatTileProps extends HTMLAttributes<HTMLDivElement> {
  readonly label: string;
  readonly value: string | number;
  readonly detail?: string;
  readonly tone?: SemanticTone;
}

const VALUE_TONE_CLASSES: Record<SemanticTone, string> = {
  danger: "text-status-danger-ink",
  warning: "text-status-warning-ink",
  info: "text-status-info-ink",
  success: "text-status-success-ink",
  neutral: "text-ink-primary"
};

export function StatTile({ label, value, detail, tone = "neutral", className, ...props }: StatTileProps) {
  return (
    <div
      className={cn(
        "rounded-lg border border-line-subtle bg-surface-panel px-4 py-3.5 shadow-panel",
        className
      )}
      {...props}
    >
      <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">{label}</p>
      <p className={cn("mt-1.5 font-mono text-2xl font-semibold tracking-tight", VALUE_TONE_CLASSES[tone])}>
        {value}
      </p>
      {detail ? <p className="mt-1 text-xs text-ink-secondary">{detail}</p> : null}
    </div>
  );
}
