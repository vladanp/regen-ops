import { ArrowLeft, Clock, Server, UserCheck } from "lucide-react";
import { Link } from "react-router";
import { formatDurationMinutes } from "@regen-ops/contracts";
import {
  Badge,
  Button,
  Card,
  CardContent,
  ProgressBar,
  severityTone,
  statusTone
} from "@regen-ops/design-system";
import type { WorkbenchIncident } from "../types.js";

interface WorkbenchHeaderProps {
  readonly incident: WorkbenchIncident;
  readonly elapsedMinutes: number;
}

export function WorkbenchHeader({ incident, elapsedMinutes }: WorkbenchHeaderProps) {
  const slaTone = incident.slaBreached ? "danger" : "success";
  const slaLabel = incident.slaBreached ? "SLA Breached" : "Within SLA";
  const targetDuration = formatDurationMinutes(incident.slaTargetMinutes);
  const elapsedDuration = formatDurationMinutes(elapsedMinutes);

  return (
    <header className="space-y-4">
      <nav aria-label="Breadcrumb">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Directory
          </Link>
        </Button>
      </nav>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-ink-muted">{incident.id}</span>
              <Badge tone={severityTone(incident.severity)} data-testid="workbench-severity-badge">
                {incident.severity}
              </Badge>
              <Badge tone={statusTone(incident.status)} data-testid="workbench-status-badge">
                {incident.status}
              </Badge>
            </div>

            <h1 className="text-xl font-semibold tracking-tight text-ink-primary">
              {incident.title}
            </h1>

            <p className="text-sm leading-relaxed text-ink-secondary">{incident.summary}</p>

            <div className="flex flex-wrap items-center gap-4 border-t border-line-subtle pt-3 text-xs text-ink-secondary">
              <span className="inline-flex items-center gap-1.5">
                <Server className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                <span className="font-medium text-ink-primary">{incident.service.name}</span>
                <span className="text-ink-muted">
                  ({incident.service.tier} · {incident.service.ownerTeam})
                </span>
              </span>

              <span className="inline-flex items-center gap-1.5">
                <UserCheck className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                <span>Commander:</span>
                <span className="font-medium text-ink-primary">{incident.commander.name}</span>
              </span>
            </div>

            {incident.tags.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {incident.tags.map((tag) => (
                  <Badge key={tag} tone="neutral">
                    #{tag}
                  </Badge>
                ))}
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card data-testid="workbench-sla-status">
          <CardContent className="flex h-full flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-0.5">
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary">
                  <Clock className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                  SLA Compliance
                </p>
                <p className="font-mono text-sm font-semibold text-ink-primary">
                  Target: {targetDuration}
                </p>
              </div>
              <Badge tone={slaTone}>{slaLabel}</Badge>
            </div>

            <ProgressBar
              label="Elapsed vs SLA Target"
              value={elapsedMinutes}
              max={incident.slaTargetMinutes}
              tone={slaTone}
              valueLabel={`${elapsedDuration} / ${targetDuration}`}
            />
          </CardContent>
        </Card>
      </div>
    </header>
  );
}
