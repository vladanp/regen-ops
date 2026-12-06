import type { HTMLAttributes } from "react";
import { cn } from "../cn.js";

export type SemanticTone = "danger" | "warning" | "info" | "success" | "neutral";

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  readonly tone?: SemanticTone;
}

const TONE_CLASSES: Record<SemanticTone, string> = {
  danger: "bg-status-danger-bg text-status-danger-ink border-status-danger-border",
  warning: "bg-status-warning-bg text-status-warning-ink border-status-warning-border",
  info: "bg-status-info-bg text-status-info-ink border-status-info-border",
  success: "bg-status-success-bg text-status-success-ink border-status-success-border",
  neutral: "bg-status-neutral-bg text-status-neutral-ink border-status-neutral-border"
};

export function severityTone(severity: string): SemanticTone {
  switch (severity) {
    case "SEV1":
      return "danger";
    case "SEV2":
      return "warning";
    case "SEV3":
      return "info";
    default:
      return "neutral";
  }
}

export function statusTone(status: string): SemanticTone {
  switch (status) {
    case "OPEN":
      return "danger";
    case "INVESTIGATING":
      return "warning";
    case "MITIGATED":
      return "info";
    case "RESOLVED":
      return "success";
    default:
      return "neutral";
  }
}

export function Badge({ tone = "neutral", className, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 font-mono text-xs font-medium tracking-tight",
        TONE_CLASSES[tone],
        className
      )}
      {...props}
    />
  );
}
