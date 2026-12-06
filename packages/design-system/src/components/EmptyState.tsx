import type { ReactNode } from "react";
import { Inbox } from "lucide-react";
import { cn } from "../cn.js";

export interface EmptyStateProps {
  readonly title: string;
  readonly description: string;
  readonly action?: ReactNode;
  readonly icon?: ReactNode;
  readonly className?: string;
}

export function EmptyState({ title, description, action, icon, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-lg border border-dashed border-line-strong bg-surface-panel px-6 py-12 text-center",
        className
      )}
    >
      <div className="mb-3 rounded-full bg-surface-subtle p-3 text-ink-muted" aria-hidden="true">
        {icon ?? <Inbox className="h-5 w-5" />}
      </div>
      <h2 className="text-sm font-semibold text-ink-primary">{title}</h2>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-ink-muted">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
