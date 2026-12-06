import type { ReactNode } from "react";
import { ShieldCheck } from "lucide-react";
import { cn } from "../cn.js";

export interface AppShellNavItem {
  readonly to: string;
  readonly label: string;
  readonly active?: boolean;
  readonly badge?: string;
}

export interface AppShellProps {
  readonly brandName: string;
  readonly navItems: readonly AppShellNavItem[];
  readonly renderLink: (item: AppShellNavItem, className: string) => ReactNode;
  readonly rightSlot?: ReactNode;
  readonly children: ReactNode;
}

export function AppShell({
  brandName,
  navItems,
  renderLink,
  rightSlot,
  children
}: AppShellProps) {
  return (
    <div className="min-h-screen bg-surface-canvas text-ink-primary flex flex-col">
      <header className="sticky top-0 z-30 border-b border-line-subtle bg-surface-panel/95 backdrop-blur-xs">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-accent-primary text-accent-ink">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="font-mono text-sm font-semibold tracking-tight text-ink-primary">
                {brandName}
              </span>
            </div>

            <nav aria-label="Primary navigation" className="flex items-center gap-1">
              {navItems.map((item) => {
                const linkClass = cn(
                  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                  item.active
                    ? "bg-accent-soft text-accent-primary"
                    : "text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary"
                );
                return <div key={item.to}>{renderLink(item, linkClass)}</div>;
              })}
            </nav>
          </div>

          {rightSlot ? <div className="flex items-center gap-3">{rightSlot}</div> : null}
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">{children}</main>

      <footer className="border-t border-line-subtle bg-surface-panel py-3">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 text-xs text-ink-muted sm:px-6">
          <span>regen-ops · Incident &amp; Runbook Ops Hub</span>
          <span className="font-mono">UI Conservation Layer · @regen-ops/design-system</span>
        </div>
      </footer>
    </div>
  );
}
