import { MessageSquarePlus } from "lucide-react";
import { Form } from "react-router";
import type { TimelineEvent, TimelineEventType } from "@regen-ops/contracts";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  HiddenField,
  Textarea,
  type SemanticTone
} from "@regen-ops/design-system";

interface TimelinePanelProps {
  readonly incidentId: string;
  readonly timeline: readonly TimelineEvent[];
  readonly isSubmitting: boolean;
}

const EVENT_TONES: Record<TimelineEventType, SemanticTone> = {
  CREATED: "info",
  STATUS_CHANGED: "warning",
  SEVERITY_CHANGED: "danger",
  COMMANDER_ASSIGNED: "info",
  RUNBOOK_LINKED: "success",
  DETAILS_UPDATED: "neutral",
  NOTE: "neutral"
};

const UTC_TIME_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  year: "numeric",
  month: "short",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false
});

function formatUtcTimestamp(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return iso;
  return `${UTC_TIME_FORMATTER.format(new Date(parsed))} UTC`;
}

function sortEventsNewestFirst(events: readonly TimelineEvent[]): TimelineEvent[] {
  return events
    .map((event, order) => ({ event, order, ms: Date.parse(event.timestamp) }))
    .sort((a, b) => (b.ms !== a.ms ? b.ms - a.ms : b.order - a.order))
    .map((item) => item.event);
}

export function TimelinePanel({ incidentId, timeline, isSubmitting }: TimelinePanelProps) {
  const orderedEvents = sortEventsNewestFirst(timeline);

  return (
    <Card data-testid="timeline-section">
      <CardHeader>
        <CardTitle>Timeline</CardTitle>
        <CardDescription>{timeline.length} recorded operational events</CardDescription>
      </CardHeader>

      <CardContent className="space-y-5">
        <Form method="post" className="space-y-3">
          <HiddenField name="intent" value="add-note" />
          <Textarea
            key={`note-${incidentId}-${timeline.length}`}
            label="Timeline note"
            name="message"
            rows={2}
            placeholder="Record investigation findings, mitigation updates, or handoff notes..."
          />
          <Button type="submit" variant="primary" size="sm" disabled={isSubmitting}>
            <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
            Post Note
          </Button>
        </Form>

        <ol className="space-y-3 border-t border-line-subtle pt-4">
          {orderedEvents.map((event) => (
            <li
              key={event.id}
              className="space-y-1.5 rounded-md border border-line-subtle bg-surface-subtle/30 p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={EVENT_TONES[event.type]}>{event.type}</Badge>
                  <span className="font-medium text-ink-primary">{event.actorName}</span>
                </div>
                <time dateTime={event.timestamp} className="font-mono text-ink-muted">
                  {formatUtcTimestamp(event.timestamp)}
                </time>
              </div>
              <p className="text-sm leading-relaxed text-ink-secondary">{event.message}</p>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
