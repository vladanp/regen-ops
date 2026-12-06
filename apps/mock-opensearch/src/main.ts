import { createMockOpenSearchServer } from "./server.js";

const port = Number(process.env.OPENSEARCH_PORT ?? 9200);
const host = process.env.HOST ?? "127.0.0.1";

const { server, engine } = createMockOpenSearchServer();
server.listen(port, host, () => {
  const health = engine.health();
  console.log(
    `[mock-opensearch] listening on http://${host}:${port} (indices: ${JSON.stringify(health.indices)})`
  );
});
