import type { ReactNode } from "react";
import * as RadixTabs from "@radix-ui/react-tabs";
import { cn } from "../cn.js";

export interface TabItem {
  readonly value: string;
  readonly label: string;
  readonly content: ReactNode;
}

export interface TabsProps {
  readonly defaultValue: string;
  readonly value?: string;
  readonly onValueChange?: (value: string) => void;
  readonly items: readonly TabItem[];
  readonly className?: string;
}

export function Tabs({ defaultValue, value, onValueChange, items, className }: TabsProps) {
  return (
    <RadixTabs.Root
      defaultValue={defaultValue}
      value={value}
      onValueChange={onValueChange}
      className={cn("space-y-4", className)}
    >
      <RadixTabs.List className="inline-flex items-center gap-1 rounded-md border border-line-subtle bg-surface-subtle p-1">
        {items.map((item) => (
          <RadixTabs.Trigger
            key={item.value}
            value={item.value}
            className="rounded-sm px-3 py-1.5 text-xs font-medium text-ink-secondary transition-colors cursor-pointer data-[state=active]:bg-surface-panel data-[state=active]:text-ink-primary data-[state=active]:shadow-xs hover:text-ink-primary"
          >
            {item.label}
          </RadixTabs.Trigger>
        ))}
      </RadixTabs.List>
      {items.map((item) => (
        <RadixTabs.Content key={item.value} value={item.value}>
          {item.content}
        </RadixTabs.Content>
      ))}
    </RadixTabs.Root>
  );
}
