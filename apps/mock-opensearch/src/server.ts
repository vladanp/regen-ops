import http, { type IncomingMessage, type ServerResponse } from "node:http";
import type { OpenSearchSearchRequest } from "@regen-ops/contracts";
import { InMemoryOpenSearchEngine } from "./engine.js";

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET, POST, PUT, DELETE, OPTIONS",
    "access-control-allow-headers": "content-type, accept"
  });
  res.end(JSON.stringify(payload));
}

export function createMockOpenSearchServer(engine = new InMemoryOpenSearchEngine()) {
  const server = http.createServer(async (req, res) => {
    try {
      if (req.method === "OPTIONS") {
        res.writeHead(204, {
          "access-control-allow-origin": "*",
          "access-control-allow-methods": "GET, POST, PUT, DELETE, OPTIONS",
          "access-control-allow-headers": "content-type, accept"
        });
        res.end();
        return;
      }

      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      const pathname = url.pathname;

      if (req.method === "GET" && (pathname === "/_cluster/health" || pathname === "/health")) {
        sendJson(res, 200, engine.health());
        return;
      }

      if (req.method === "POST" && pathname === "/__test/reset") {
        engine.reset();
        sendJson(res, 200, { ok: true, health: engine.health() });
        return;
      }

      // POST /:index/_search
      const searchMatch = /^\/([^/]+)\/_search$/.exec(pathname);
      if (req.method === "POST" && searchMatch) {
        const index = decodeURIComponent(searchMatch[1]!);
        const raw = await readBody(req);
        const body = raw.trim() ? (JSON.parse(raw) as OpenSearchSearchRequest) : {};
        sendJson(res, 200, engine.search(index, body));
        return;
      }

      // POST /_msearch (NDJSON pairs)
      if (req.method === "POST" && pathname === "/_msearch") {
        const raw = await readBody(req);
        const lines = raw
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        const responses = [];
        for (let i = 0; i < lines.length; i += 2) {
          const header = JSON.parse(lines[i]!) as { index?: string };
          const body = JSON.parse(lines[i + 1] ?? "{}") as OpenSearchSearchRequest;
          responses.push(engine.search(header.index ?? "incidents", body));
        }
        sendJson(res, 200, { responses });
        return;
      }

      // POST /_bulk (NDJSON pairs)
      if (req.method === "POST" && pathname === "/_bulk") {
        const raw = await readBody(req);
        const lines = raw
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        const items = [];
        for (let i = 0; i < lines.length; i += 2) {
          const action = JSON.parse(lines[i]!) as {
            index?: { _index: string; _id: string };
            delete?: { _index: string; _id: string };
          };
          if (action.index) {
            const doc = JSON.parse(lines[i + 1] ?? "{}") as Record<string, unknown>;
            const r = engine.indexDoc(action.index._index, action.index._id, doc);
            items.push({ index: { _index: action.index._index, _id: r._id, result: r.result, status: 200 } });
          } else if (action.delete) {
            const deleted = engine.deleteDoc(action.delete._index, action.delete._id);
            items.push({ delete: { _index: action.delete._index, _id: action.delete._id, result: deleted ? "deleted" : "not_found", status: 200 } });
            i -= 1;
          }
        }
        sendJson(res, 200, { errors: false, items });
        return;
      }

      // PUT / GET / DELETE /:index/_doc/:id
      const docMatch = /^\/([^/]+)\/_doc\/([^/]+)$/.exec(pathname);
      if (docMatch) {
        const index = decodeURIComponent(docMatch[1]!);
        const id = decodeURIComponent(docMatch[2]!);

        if (req.method === "PUT" || req.method === "POST") {
          const raw = await readBody(req);
          const doc = JSON.parse(raw) as Record<string, unknown>;
          const outcome = engine.indexDoc(index, id, doc);
          sendJson(res, outcome.result === "created" ? 201 : 200, {
            _index: index,
            _id: outcome._id,
            result: outcome.result
          });
          return;
        }

        if (req.method === "GET") {
          const found = engine.getDoc(index, id);
          if (!found) {
            sendJson(res, 404, { _index: index, _id: id, found: false });
            return;
          }
          sendJson(res, 200, { _index: index, _id: id, found: true, _source: found });
          return;
        }

        if (req.method === "DELETE") {
          const removed = engine.deleteDoc(index, id);
          sendJson(res, removed ? 200 : 404, {
            _index: index,
            _id: id,
            result: removed ? "deleted" : "not_found"
          });
          return;
        }
      }

      sendJson(res, 404, { error: `Unknown OpenSearch mock route: ${req.method} ${pathname}` });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      sendJson(res, 400, { error: message });
    }
  });

  return { server, engine };
}
