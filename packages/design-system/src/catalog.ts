export interface DesignSystemComponentDoc {
  readonly name: string;
  readonly category: "Inputs" | "Feedback" | "Layout" | "Data Display" | "Navigation";
  readonly summary: string;
  readonly propsSignature: string;
}

export const DESIGN_SYSTEM_TOKENS = [
  { token: "surface-canvas", hex: "#f6f5f1", usage: "Primary page canvas" },
  { token: "surface-panel", hex: "#ffffff", usage: "Elevated cards, tables, modals" },
  { token: "surface-subtle", hex: "#efede7", usage: "Muted panels, table headers, subtle pills" },
  { token: "ink-primary", hex: "#14161a", usage: "Primary copy and headings" },
  { token: "ink-secondary", hex: "#434954", usage: "Labels and supporting metadata" },
  { token: "ink-muted", hex: "#5d6470", usage: "Timestamps, hints, captions" },
  { token: "accent-primary", hex: "#164e4d", usage: "Primary action buttons, focus rings" },
  { token: "status-danger-ink", hex: "#991b1b", usage: "SEV1, SLA breached, domain error alerts" },
  { token: "status-warning-ink", hex: "#8a3d0a", usage: "SEV2, INVESTIGATING state" },
  { token: "status-info-ink", hex: "#1d428a", usage: "SEV3, MITIGATED state" },
  { token: "status-success-ink", hex: "#145c32", usage: "RESOLVED, Within SLA, passing checks" }
] as const;

export const DESIGN_SYSTEM_CATALOG: readonly DesignSystemComponentDoc[] = [
  {
    name: "Button",
    category: "Inputs",
    summary: "Semantic action trigger supporting primary, secondary, ghost, danger variants and Radix Slot asChild.",
    propsSignature: "{ variant?: 'primary'|'secondary'|'ghost'|'danger'; size?: 'sm'|'md'|'lg'; asChild?: boolean; type?: 'button'|'submit'|'reset' }"
  },
  {
    name: "Input",
    category: "Inputs",
    summary: "Accessible text input with automatic label, hint, and alert error wiring.",
    propsSignature: "{ label?: string; hideLabel?: boolean; hint?: string; error?: string; name?: string; defaultValue?: string; value?: string }"
  },
  {
    name: "Textarea",
    category: "Inputs",
    summary: "Multi-line form input for summaries, postmortems, and timeline notes.",
    propsSignature: "{ label?: string; hint?: string; error?: string; rows?: number; name?: string }"
  },
  {
    name: "Select",
    category: "Inputs",
    summary: "SSR- and form-compatible select control with semantic styling and label association.",
    propsSignature: "{ label?: string; hideLabel?: boolean; options: Array<{ value: string; label: string }>; name?: string }"
  },
  {
    name: "HiddenField",
    category: "Inputs",
    summary: "Wraps <input type='hidden'> so disposable grains submit form intents without raw HTML input elements.",
    propsSignature: "{ name: string; value: string }"
  },
  {
    name: "Badge",
    category: "Data Display",
    summary: "Monospace status/severity pill with severityTone() and statusTone() mappers.",
    propsSignature: "{ tone?: 'danger'|'warning'|'info'|'success'|'neutral' }"
  },
  {
    name: "Alert",
    category: "Feedback",
    summary: "Accessible inline status/error banner emitting role='alert' for warnings/errors and role='status' for info/success.",
    propsSignature: "{ variant?: 'info'|'success'|'warning'|'danger'; title?: string; children: ReactNode }"
  },
  {
    name: "Card",
    category: "Layout",
    summary: "Structured panel family: Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter.",
    propsSignature: "HTMLDivElement props"
  },
  {
    name: "StatTile",
    category: "Data Display",
    summary: "Compact operational KPI tile with semantic tone.",
    propsSignature: "{ label: string; value: string | number; detail?: string; tone?: SemanticTone }"
  },
  {
    name: "FacetGroup",
    category: "Inputs",
    summary: "Sidebar faceted filter list with counts and aria-pressed toggle buttons.",
    propsSignature: "{ title: string; options: FacetOption[]; onToggle: (value: string) => void; testId?: string }"
  },
  {
    name: "DataTable",
    category: "Data Display",
    summary: "Typed responsive operational table with semantic headers and empty state.",
    propsSignature: "{ columns: DataTableColumn<T>[]; rows: T[]; rowKey: (row: T) => string; caption?: string }"
  },
  {
    name: "Dialog",
    category: "Layout",
    summary: "Radix UI accessible modal dialog with focus trap and ESC dismissal.",
    propsSignature: "{ open?: boolean; onOpenChange?: (open: boolean) => void; trigger: ReactNode; title: string; description?: string; children: ReactNode }"
  },
  {
    name: "Tabs",
    category: "Navigation",
    summary: "Radix UI accessible tab bar and panel group.",
    propsSignature: "{ defaultValue: string; value?: string; onValueChange?: (v: string) => void; items: TabItem[] }"
  },
  {
    name: "EmptyState",
    category: "Feedback",
    summary: "Dashed empty/not-found container with call-to-action slot.",
    propsSignature: "{ title: string; description: string; action?: ReactNode; icon?: ReactNode }"
  },
  {
    name: "HighlightedText",
    category: "Data Display",
    summary: "Safely renders OpenSearch <em>...</em> highlights using <mark> without dangerouslySetInnerHTML.",
    propsSignature: "{ snippet: string; className?: string }"
  },
  {
    name: "ProgressBar",
    category: "Data Display",
    summary: "Accessible horizontal bar indicator with role='progressbar' and semantic tone.",
    propsSignature: "{ label: string; value: number; max: number; tone?: SemanticTone; valueLabel?: string }"
  }
];
