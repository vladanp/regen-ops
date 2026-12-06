import { BookOpen, Link2 } from "lucide-react";
import { Form } from "react-router";
import type { Runbook, RunbookSearchDocument } from "@regen-ops/contracts";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  HiddenField
} from "@regen-ops/design-system";

interface RunbooksPanelProps {
  readonly linkedRunbooks: readonly Runbook[];
  readonly recommendedRunbooks: readonly RunbookSearchDocument[];
  readonly catalogRunbookCount: number;
  readonly isSubmitting: boolean;
}

function LinkedRunbookItem({ runbook }: { readonly runbook: Runbook }) {
  return (
    <li className="space-y-2 rounded-md border border-line-subtle bg-surface-subtle/40 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <BookOpen className="h-4 w-4 text-accent-primary" aria-hidden="true" />
          <span className="font-mono text-xs text-ink-muted">{runbook.id}</span>
          <p className="text-sm font-semibold text-ink-primary">{runbook.title}</p>
        </div>
        <Badge tone="success">Linked</Badge>
      </div>
      <p className="text-xs leading-relaxed text-ink-secondary">{runbook.summary}</p>
      <ol className="list-decimal space-y-1 pl-5 text-xs text-ink-primary">
        {runbook.steps.map((step) => (
          <li key={`${runbook.id}-${step}`}>{step}</li>
        ))}
      </ol>
    </li>
  );
}

function RecommendedRunbookItem({
  runbook,
  isSubmitting
}: {
  readonly runbook: RunbookSearchDocument;
  readonly isSubmitting: boolean;
}) {
  return (
    <li className="flex flex-col justify-between gap-3 rounded-md border border-line-subtle bg-surface-panel p-3.5 sm:flex-row sm:items-start">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-ink-muted">{runbook.id}</span>
          <p className="text-sm font-semibold text-ink-primary">{runbook.title}</p>
        </div>
        <p className="text-xs leading-relaxed text-ink-secondary">{runbook.summary}</p>
        {runbook.tags.length > 0 ? (
          <div className="flex flex-wrap gap-1 pt-1">
            {runbook.tags.map((tag) => (
              <Badge key={`${runbook.id}-tag-${tag}`} tone="neutral">
                #{tag}
              </Badge>
            ))}
          </div>
        ) : null}
      </div>

      <Form method="post" className="shrink-0">
        <HiddenField name="intent" value="link-runbook" />
        <HiddenField name="runbookId" value={runbook.id} />
        <Button type="submit" variant="secondary" size="sm" disabled={isSubmitting}>
          <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
          Link Runbook
        </Button>
      </Form>
    </li>
  );
}

export function RunbooksPanel({
  linkedRunbooks,
  recommendedRunbooks,
  catalogRunbookCount,
  isSubmitting
}: RunbooksPanelProps) {
  return (
    <Card data-testid="runbooks-section">
      <CardHeader>
        <CardTitle>Runbooks</CardTitle>
        <CardDescription>
          {linkedRunbooks.length} linked · {recommendedRunbooks.length} recommended (
          {catalogRunbookCount} in catalog)
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5">
        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
            Linked Runbooks
          </h3>
          {linkedRunbooks.length === 0 ? (
            <p className="text-xs text-ink-muted">No runbooks linked to this incident yet.</p>
          ) : (
            <ul className="space-y-3">
              {linkedRunbooks.map((runbook) => (
                <LinkedRunbookItem key={runbook.id} runbook={runbook} />
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-2.5 border-t border-line-subtle pt-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
            Recommended Runbooks
          </h3>
          {recommendedRunbooks.length === 0 ? (
            <p className="text-xs text-ink-muted">
              No additional recommended runbooks for this incident.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {recommendedRunbooks.map((runbook) => (
                <RecommendedRunbookItem
                  key={runbook.id}
                  runbook={runbook}
                  isSubmitting={isSubmitting}
                />
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
