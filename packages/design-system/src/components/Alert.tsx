import type { HTMLAttributes, ReactNode } from "react";
import { AlertCircle, CheckCircle2, Info, AlertTriangle } from "lucide-react";
import { cn } from "../cn.js";

export type AlertVariant = "info" | "success" | "warning" | "danger";

export interface AlertProps extends HTMLAttributes<HTMLDivElement> {
  readonly variant?: AlertVariant;
  readonly title?: string;
  readonly children: ReactNode;
}

const VARIANT_STYLES: Record<AlertVariant, string> = {
  info: "bg-status-info-bg text-status-info-ink border-status-info-border",
  success: "bg-status-success-bg text-status-success-ink border-status-success-border",
  warning: "bg-status-warning-bg text-status-warning-ink border-status-warning-border",
  danger: "bg-status-danger-bg text-status-danger-ink border-status-danger-border"
};

const ICONS: Record<AlertVariant, typeof Info> = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: AlertCircle
};

export function Alert({ variant = "info", title, children, className, ...props }: AlertProps) {
  const Icon = ICONS[variant];
  const role = variant === "danger" || variant === "warning" ? "alert" : "status";

  return (
    <div
      role={role}
      className={cn(
        "flex items-start gap-3 rounded-md border px-4 py-3 text-sm",
        VARIANT_STYLES[variant],
        className
      )}
      {...props}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1 space-y-0.5">
        {title ? <p className="font-semibold leading-snug">{title}</p> : null}
        <div className="leading-relaxed">{children}</div>
      </div>
    </div>
  );
}
