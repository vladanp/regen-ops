import type { ReactNode } from "react";
import { cn } from "../cn.js";

export interface DataTableColumn<TRow> {
  readonly id: string;
  readonly header: string;
  readonly align?: "left" | "right";
  readonly cell: (row: TRow) => ReactNode;
}

export interface DataTableProps<TRow> {
  readonly columns: readonly DataTableColumn<TRow>[];
  readonly rows: readonly TRow[];
  readonly rowKey: (row: TRow) => string;
  readonly emptyMessage?: string;
  readonly caption?: string;
}

export function DataTable<TRow>({
  columns,
  rows,
  rowKey,
  emptyMessage = "No records found.",
  caption
}: DataTableProps<TRow>) {
  return (
    <div className="overflow-x-auto rounded-lg border border-line-subtle bg-surface-panel shadow-panel">
      <table className="w-full border-collapse text-left text-sm">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead>
          <tr className="border-b border-line-subtle bg-surface-subtle/60">
            {columns.map((col) => (
              <th
                key={col.id}
                scope="col"
                className={cn(
                  "px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-ink-muted",
                  col.align === "right" && "text-right"
                )}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line-subtle">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-4 py-8 text-center text-sm text-ink-muted">
                {emptyMessage}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={rowKey(row)} className="hover:bg-surface-subtle/40 transition-colors">
                {columns.map((col) => (
                  <td
                    key={col.id}
                    className={cn(
                      "px-4 py-3 align-middle text-ink-primary",
                      col.align === "right" && "text-right"
                    )}
                  >
                    {col.cell(row)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
