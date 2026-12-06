import { AlertTriangle, ArrowLeft } from "lucide-react";
import { Link, useNavigation } from "react-router";
import type { GrainViewProps } from "@regen-ops/contracts";
import { Alert, Button, EmptyState } from "@regen-ops/design-system";
import type { WorkbenchActionData, WorkbenchLoaderData } from "../types.js";
import { CommandControlsPanel } from "./CommandControlsPanel.js";
import { LifecyclePanel } from "./LifecyclePanel.js";
import { RunbooksPanel } from "./RunbooksPanel.js";
import { TimelinePanel } from "./TimelinePanel.js";
import { WorkbenchHeader } from "./WorkbenchHeader.js";

function FeedbackBanner({ actionData }: { readonly actionData: WorkbenchActionData | undefined }) {
  if (!actionData) return null;

  if (!actionData.ok) {
    return (
      <Alert
        variant="danger"
        title={actionData.error.code}
        data-testid="workbench-error-alert"
      >
        {actionData.error.message}
      </Alert>
    );
  }

  return (
    <Alert variant="success" data-testid="workbench-success-alert">
      {actionData.message}
    </Alert>
  );
}

function IncidentNotFoundView({ incidentId }: { readonly incidentId: string }) {
  return (
    <div className="space-y-4">
      <nav aria-label="Breadcrumb">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Directory
          </Link>
        </Button>
      </nav>

      <h1 className="text-xl font-semibold tracking-tight text-ink-primary">Incident Not Found</h1>

      <EmptyState
        icon={<AlertTriangle className="h-5 w-5" />}
        title={`Incident "${incidentId || "unknown"}" could not be found`}
        description="The requested incident record does not exist or may have been removed. Return to the incident directory to browse active incidents."
        action={
          <Button variant="primary" size="sm" asChild>
            <Link to="/">Back to Directory</Link>
          </Button>
        }
      />
    </div>
  );
}

export function WorkbenchView({
  loaderData,
  actionData
}: GrainViewProps<WorkbenchLoaderData, WorkbenchActionData>) {
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";
  const isIdle = navigation.state === "idle";

  if (!loaderData.incident) {
    return <IncidentNotFoundView incidentId={loaderData.incidentId} />;
  }

  const { incident, responders, recommendedRunbooks, catalogRunbookCount, elapsedMinutes, actor } =
    loaderData;

  return (
    <div className="space-y-6">
      <WorkbenchHeader incident={incident} elapsedMinutes={elapsedMinutes} />

      {isIdle ? <FeedbackBanner actionData={actionData} /> : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <LifecyclePanel incident={incident} actor={actor} isSubmitting={isSubmitting} />
          <RunbooksPanel
            linkedRunbooks={incident.linkedRunbooks}
            recommendedRunbooks={recommendedRunbooks}
            catalogRunbookCount={catalogRunbookCount}
            isSubmitting={isSubmitting}
          />
          <TimelinePanel
            incidentId={incident.id}
            timeline={incident.timeline}
            isSubmitting={isSubmitting}
          />
        </div>

        <div>
          <CommandControlsPanel
            incident={incident}
            responders={responders}
            isSubmitting={isSubmitting}
          />
        </div>
      </div>
    </div>
  );
}
