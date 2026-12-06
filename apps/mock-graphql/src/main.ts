import { createMockGraphQLServer } from "./server.js";

const port = Number(process.env.GRAPHQL_PORT ?? 4001);
const host = process.env.HOST ?? "127.0.0.1";
const opensearchUrl = process.env.OPENSEARCH_URL ?? "http://127.0.0.1:9200";

const { server } = createMockGraphQLServer({ opensearchUrl });
server.listen(port, host, () => {
  console.log(
    `[mock-graphql] listening on http://${host}:${port}/graphql (sync -> ${opensearchUrl})`
  );
});
