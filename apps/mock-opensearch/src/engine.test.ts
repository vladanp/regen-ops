import { describe, expect, it } from "vitest";
import { InMemoryOpenSearchEngine } from "./engine.js";

describe("InMemoryOpenSearchEngine", () => {
  it("scores exact ID and BM25 multi_match queries with highlights and aggregations", () => {
    const engine = new InMemoryOpenSearchEngine();
    const res = engine.search<{ id: string; title: string; severity: string }>("incidents", {
      query: {
        bool: {
          must: [
            {
              multi_match: {
                query: "checkout timeout",
                fields: ["id^4", "title^3", "summary^2", "tags^2"]
              }
            }
          ]
        }
      },
      aggs: {
        by_severity: { terms: { field: "severity" } },
        by_status: { terms: { field: "status" } }
      },
      highlight: { fields: { title: {}, summary: {} } }
    });

    expect(res.hits.total.value).toBeGreaterThan(0);
    expect(res.hits.hits[0]?._source.id).toBe("INC-1001");
    expect(res.hits.hits[0]?.highlight?.title?.[0]).toContain("<em>");
    expect(res.aggregations?.by_severity?.buckets.length).toBeGreaterThan(0);
  });

  it("computes date_histogram aggregations chronologically", () => {
    const engine = new InMemoryOpenSearchEngine();
    const res = engine.search("incidents", {
      size: 0,
      aggs: {
        by_day: { date_histogram: { field: "createdAt", calendar_interval: "day" } }
      }
    });
    const buckets = res.aggregations?.by_day?.buckets ?? [];
    expect(buckets.length).toBeGreaterThanOrEqual(4);
    const keys = buckets.map((b) => String(b.key_as_string));
    expect(keys).toEqual([...keys].sort());
  });
});
