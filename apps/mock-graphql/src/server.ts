import http from "node:http";
import { createSchema, createYoga } from "graphql-yoga";
import {
  createHttpOpenSearchClient,
  GRAPHQL_SDL,
  type Incident,
  type IncidentStatus,
  type Responder,
  type Service,
  type ServiceTier,
  type Severity
} from "@regen-ops/contracts";
import { IncidentDomainStore } from "./store.js";

export interface MockGraphQLServerOptions {
  readonly opensearchUrl?: string;
}

interface YogaRequestContext {
  readonly actor: Responder;
}

export function createMockGraphQLServer(options: MockGraphQLServerOptions = {}) {
  const opensearchUrl = options.opensearchUrl?.replace(/\/$/, "");
  const opensearchClient = opensearchUrl
    ? createHttpOpenSearchClient({ endpoint: opensearchUrl })
    : undefined;
  const store = new IncidentDomainStore(opensearchClient);

  const schema = createSchema<YogaRequestContext>({
    typeDefs: GRAPHQL_SDL,
    resolvers: {
      Query: {
        incident: (_root, args: { id: string }) => store.getIncident(args.id),
        incidents: (_root, args: { limit?: number | null }) => store.listIncidents(args.limit),
        services: (_root, args: { tier?: ServiceTier | null }) => store.listServices(args.tier),
        responders: () => store.listResponders(),
        runbooks: (_root, args: { serviceId?: string | null }) => store.listRunbooks(args.serviceId)
      },
      Mutation: {
        createIncident: (
          _root,
          args: {
            input: {
              title: string;
              summary: string;
              severity: Severity;
              serviceId: string;
              commanderId?: string | null;
              tags?: string[] | null;
            };
          },
          ctx
        ) => store.createIncident(args.input, ctx.actor),
        transitionIncidentStatus: (
          _root,
          args: {
            input: {
              incidentId: string;
              targetStatus: IncidentStatus;
              reason?: string | null;
              postmortemSummary?: string | null;
            };
          },
          ctx
        ) => store.transitionIncidentStatus(args.input, ctx.actor),
        escalateIncidentSeverity: (
          _root,
          args: { input: { incidentId: string; severity: Severity; reason?: string | null } },
          ctx
        ) => store.escalateIncidentSeverity(args.input, ctx.actor),
        assignIncidentCommander: (
          _root,
          args: { incidentId: string; commanderId: string },
          ctx
        ) => store.assignIncidentCommander(args.incidentId, args.commanderId, ctx.actor),
        updateIncidentDetails: (
          _root,
          args: {
            input: { incidentId: string; tags: string[]; postmortemSummary?: string | null };
          },
          ctx
        ) => store.updateIncidentDetails(args.input, ctx.actor),
        linkRunbook: (_root, args: { incidentId: string; runbookId: string }, ctx) =>
          store.linkRunbook(args.incidentId, args.runbookId, ctx.actor),
        addTimelineNote: (_root, args: { incidentId: string; message: string }, ctx) =>
          store.addTimelineNote(args.incidentId, args.message, ctx.actor)
      },
      Service: {
        oncallResponder: (service: Service) => store.getResponder(service.oncallResponderId)
      },
      Incident: {
        service: (incident: Incident) => store.getService(incident.serviceId),
        commander: (incident: Incident) => store.getResponder(incident.commanderId),
        linkedRunbooks: (incident: Incident) =>
          incident.runbookIds
            .map((id) => {
              try {
                return store.getRunbook(id);
              } catch {
                return null;
              }
            })
            .filter((r): r is NonNullable<typeof r> => r !== null)
      }
    }
  });

  const yoga = createYoga<object, YogaRequestContext>({
    schema,
    graphqlEndpoint: "/graphql",
    maskedErrors: false,
    logging: false,
    context: ({ request }) => ({
      actor: store.resolveActor(request.headers.get("x-regen-actor-id"))
    })
  });

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");

    if (req.method === "GET" && url.pathname === "/health") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          status: "ok",
          incidents: store.listIncidents().length,
          opensearchUrl: opensearchUrl ?? null
        })
      );
      return;
    }

    if (req.method === "POST" && url.pathname === "/__test/reset") {
      store.reset();
      if (opensearchUrl) {
        await fetch(`${opensearchUrl}/__test/reset`, { method: "POST" });
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true, incidents: store.listIncidents().length }));
      return;
    }

    yoga(req, res);
  });

  return { server, store, yoga };
}
