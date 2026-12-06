import type { ComponentType } from "react";
import type { Responder } from "./domain.js";
import type { GraphQLClient } from "./graphql-schema.js";
import type { OpenSearchClient } from "./opensearch-schema.js";

export interface BoundaryTelemetryEvent {
  readonly backend: "graphql" | "opensearch";
  readonly operation: string;
  readonly durationMs: number;
  readonly status: number;
}

export interface GrainContext {
  readonly graphqlClient: GraphQLClient;
  readonly opensearchClient: OpenSearchClient;
  readonly actor: Responder;
  readonly responders: readonly Responder[];
  readonly referenceNowIso: string;
}

export interface GrainLoadArgs {
  readonly request: Request;
  readonly params: Readonly<Record<string, string | undefined>>;
  readonly ctx: GrainContext;
}

export interface GrainActionArgs {
  readonly request: Request;
  readonly params: Readonly<Record<string, string | undefined>>;
  readonly ctx: GrainContext;
}

export interface GrainViewProps<TLoaderData, TActionData = undefined> {
  readonly loaderData: TLoaderData;
  readonly actionData: TActionData | undefined;
}

export interface FeatureGrainModule<TLoaderData = unknown, TActionData = undefined> {
  readonly id: "incident-search" | "incident-workbench" | "ops-insights";
  readonly title: string;
  readonly load: (args: GrainLoadArgs) => Promise<TLoaderData>;
  readonly act?: (args: GrainActionArgs) => Promise<TActionData | Response>;
  readonly View: ComponentType<GrainViewProps<TLoaderData, TActionData>>;
}

export type IncidentSearchGrain<TLoaderData = unknown, TActionData = undefined> = FeatureGrainModule<
  TLoaderData,
  TActionData
> & { readonly id: "incident-search" };

export type IncidentWorkbenchGrain<TLoaderData = unknown, TActionData = undefined> =
  FeatureGrainModule<TLoaderData, TActionData> & { readonly id: "incident-workbench" };

export type OpsInsightsGrain<TLoaderData = unknown, TActionData = undefined> = FeatureGrainModule<
  TLoaderData,
  TActionData
> & { readonly id: "ops-insights" };
