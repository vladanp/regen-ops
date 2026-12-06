import {
  createSeedIncidents,
  incidentToSearchDocument,
  OPENSEARCH_INDICES,
  runbookToSearchDocument,
  SEED_REFERENCE_TIME,
  SEED_RESPONDERS,
  SEED_RUNBOOKS,
  SEED_SERVICES,
  type OpenSearchAggBucket,
  type OpenSearchAggResult,
  type OpenSearchAggregationSpec,
  type OpenSearchHit,
  type OpenSearchQueryClause,
  type OpenSearchSearchRequest,
  type OpenSearchSearchResponse
} from "@regen-ops/contracts";

type GenericDoc = Record<string, unknown> & { id: string };

function tokenize(input: string): string[] {
  return input
    .toLowerCase()
    .split(/[^a-z0-9-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0);
}

function fieldToStrings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (typeof value === "number" || typeof value === "boolean") return [String(value)];
  if (Array.isArray(value)) return value.flatMap((v) => fieldToStrings(v));
  return [];
}

function parseFieldBoost(fieldSpec: string): { field: string; boost: number } {
  const [field, boostStr] = fieldSpec.split("^");
  const boost = boostStr ? Number.parseFloat(boostStr) : 1;
  return { field: field ?? fieldSpec, boost: Number.isFinite(boost) ? boost : 1 };
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function extractQueryTerms(clause: OpenSearchQueryClause | undefined): string[] {
  if (!clause) return [];
  const terms: string[] = [];
  if (clause.multi_match) {
    terms.push(...tokenize(clause.multi_match.query));
  }
  if (clause.bool) {
    for (const sub of clause.bool.must ?? []) terms.push(...extractQueryTerms(sub));
    for (const sub of clause.bool.should ?? []) terms.push(...extractQueryTerms(sub));
  }
  return Array.from(new Set(terms));
}

export class InMemoryOpenSearchEngine {
  private readonly indices = new Map<string, Map<string, GenericDoc>>();

  constructor() {
    this.reset();
  }

  reset(referenceNowIso = SEED_REFERENCE_TIME): void {
    const incidentDocs = new Map<string, GenericDoc>();
    for (const inc of createSeedIncidents(referenceNowIso)) {
      const doc = incidentToSearchDocument(inc, SEED_SERVICES, SEED_RESPONDERS);
      incidentDocs.set(doc.id, { ...doc } as GenericDoc);
    }

    const runbookDocs = new Map<string, GenericDoc>();
    for (const rb of SEED_RUNBOOKS) {
      const doc = runbookToSearchDocument(rb);
      runbookDocs.set(doc.id, { ...doc } as GenericDoc);
    }

    this.indices.set(OPENSEARCH_INDICES.incidents, incidentDocs);
    this.indices.set(OPENSEARCH_INDICES.runbooks, runbookDocs);
  }

  private getOrCreateIndex(index: string): Map<string, GenericDoc> {
    let store = this.indices.get(index);
    if (!store) {
      store = new Map();
      this.indices.set(index, store);
    }
    return store;
  }

  health(): { status: "green"; indices: Record<string, number> } {
    const counts: Record<string, number> = {};
    for (const [name, store] of this.indices.entries()) {
      counts[name] = store.size;
    }
    return { status: "green", indices: counts };
  }

  indexDoc(index: string, id: string, doc: Record<string, unknown>): { result: "created" | "updated"; _id: string } {
    const store = this.getOrCreateIndex(index);
    const existed = store.has(id);
    store.set(id, { ...doc, id });
    return { result: existed ? "updated" : "created", _id: id };
  }

  getDoc(index: string, id: string): GenericDoc | null {
    return this.indices.get(index)?.get(id) ?? null;
  }

  deleteDoc(index: string, id: string): boolean {
    return this.indices.get(index)?.delete(id) ?? false;
  }

  search<TDoc = GenericDoc>(index: string, request: OpenSearchSearchRequest): OpenSearchSearchResponse<TDoc> {
    const start = performance.now();
    const store = this.indices.get(index);
    const docs = store ? Array.from(store.values()) : [];

    // Compute corpus-level document frequency statistics for BM25
    const corpusStats = this.computeCorpusStats(docs);

    const scored: Array<{ doc: GenericDoc; score: number }> = [];
    for (const doc of docs) {
      const res = this.evaluateClause(doc, request.query, corpusStats, docs.length);
      if (res.matched) {
        scored.push({ doc, score: res.score });
      }
    }

    // Aggregations run over ALL matched documents (before pagination)
    const aggregations = request.aggs
      ? this.computeAggregations(
          scored.map((s) => s.doc),
          request.aggs
        )
      : undefined;

    // Sort matched results
    this.sortScored(scored, request.sort);

    const maxScore = scored.length > 0 ? Math.max(...scored.map((s) => s.score)) : null;
    const from = Math.max(0, request.from ?? 0);
    const size = Math.max(0, request.size ?? 10);
    const pageSlice = scored.slice(from, from + size);

    const queryTerms = extractQueryTerms(request.query);
    const preTag = request.highlight?.pre_tags?.[0] ?? "<em>";
    const postTag = request.highlight?.post_tags?.[0] ?? "</em>";

    const hits: OpenSearchHit<TDoc>[] = pageSlice.map(({ doc, score }) => {
      const highlight =
        request.highlight && queryTerms.length > 0
          ? this.computeHighlights(doc, Object.keys(request.highlight.fields), queryTerms, preTag, postTag)
          : undefined;

      return {
        _index: index,
        _id: doc.id,
        _score: Math.round(score * 1000) / 1000,
        _source: doc as unknown as TDoc,
        ...(highlight && Object.keys(highlight).length > 0 ? { highlight } : {})
      };
    });

    const took = Math.max(1, Math.round(performance.now() - start));
    return {
      took,
      timed_out: false,
      hits: {
        total: { value: scored.length, relation: "eq" },
        max_score: maxScore !== null ? Math.round(maxScore * 1000) / 1000 : null,
        hits
      },
      ...(aggregations ? { aggregations } : {})
    };
  }

  private computeCorpusStats(docs: readonly GenericDoc[]): {
    df: Map<string, number>;
    avgFieldLen: Map<string, number>;
  } {
    const df = new Map<string, number>();
    const fieldLenSums = new Map<string, number>();
    const fieldDocCounts = new Map<string, number>();

    for (const doc of docs) {
      const seenInDoc = new Set<string>();
      for (const [field, val] of Object.entries(doc)) {
        const text = fieldToStrings(val).join(" ");
        const tokens = tokenize(text);
        fieldLenSums.set(field, (fieldLenSums.get(field) ?? 0) + tokens.length);
        fieldDocCounts.set(field, (fieldDocCounts.get(field) ?? 0) + 1);
        for (const t of tokens) {
          seenInDoc.add(`${field}:${t}`);
        }
      }
      for (const key of seenInDoc) {
        df.set(key, (df.get(key) ?? 0) + 1);
      }
    }

    const avgFieldLen = new Map<string, number>();
    for (const [field, sum] of fieldLenSums.entries()) {
      const count = fieldDocCounts.get(field) ?? 1;
      avgFieldLen.set(field, Math.max(1, sum / count));
    }
    return { df, avgFieldLen };
  }

  private evaluateClause(
    doc: GenericDoc,
    clause: OpenSearchQueryClause | undefined,
    corpusStats: { df: Map<string, number>; avgFieldLen: Map<string, number> },
    totalDocs: number
  ): { matched: boolean; score: number } {
    if (!clause || clause.match_all) {
      return { matched: true, score: 1 };
    }

    if (clause.term) {
      for (const [field, expected] of Object.entries(clause.term)) {
        const val = doc[field];
        const ok = Array.isArray(val) ? val.includes(expected) : val === expected;
        if (!ok) return { matched: false, score: 0 };
      }
      return { matched: true, score: 1 };
    }

    if (clause.terms) {
      for (const [field, expectedList] of Object.entries(clause.terms)) {
        if (expectedList.length === 0) continue;
        const val = doc[field];
        const ok = Array.isArray(val)
          ? val.some((item) => expectedList.includes(item as string | number | boolean))
          : expectedList.includes(val as string | number | boolean);
        if (!ok) return { matched: false, score: 0 };
      }
      return { matched: true, score: 1 };
    }

    if (clause.range) {
      for (const [field, bounds] of Object.entries(clause.range)) {
        const val = doc[field];
        if (val === undefined || val === null) return { matched: false, score: 0 };
        if (bounds.gte !== undefined && (val as string | number) < bounds.gte) {
          return { matched: false, score: 0 };
        }
        if (bounds.lte !== undefined && (val as string | number) > bounds.lte) {
          return { matched: false, score: 0 };
        }
      }
      return { matched: true, score: 1 };
    }

    if (clause.multi_match) {
      const rawQuery = clause.multi_match.query.trim().toLowerCase();
      const qTokens = tokenize(rawQuery);
      if (qTokens.length === 0) return { matched: true, score: 1 };

      const k1 = 1.2;
      const b = 0.75;
      let totalScore = 0;

      for (const fieldSpec of clause.multi_match.fields) {
        const { field, boost } = parseFieldBoost(fieldSpec);
        const text = fieldToStrings(doc[field]).join(" ");
        const lowerText = text.toLowerCase();
        const docTokens = tokenize(text);
        if (docTokens.length === 0) continue;

        // Exact ID or exact phrase bonus
        if (lowerText === rawQuery) {
          totalScore += 8 * boost;
        } else if (lowerText.includes(rawQuery)) {
          totalScore += 2.5 * boost;
        }

        const avgdl = corpusStats.avgFieldLen.get(field) ?? 1;
        const dl = docTokens.length;

        const tfMap = new Map<string, number>();
        for (const dt of docTokens) {
          tfMap.set(dt, (tfMap.get(dt) ?? 0) + 1);
        }

        for (const qt of qTokens) {
          let tf = tfMap.get(qt) ?? 0;
          // Allow prefix matching for partial operational queries (e.g. "pay" -> "payments")
          if (tf === 0 && qt.length >= 3) {
            for (const [dt, count] of tfMap.entries()) {
              if (dt.startsWith(qt)) tf += count * 0.65;
            }
          }
          if (tf > 0) {
            const df = corpusStats.df.get(`${field}:${qt}`) ?? 1;
            const idf = Math.log(1 + (totalDocs - df + 0.5) / (df + 0.5));
            const bm25 = idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (dl / avgdl))));
            totalScore += Math.max(0.1, bm25) * boost;
          }
        }
      }

      return { matched: totalScore > 0, score: totalScore };
    }

    if (clause.bool) {
      let score = 0;

      for (const filterClause of clause.bool.filter ?? []) {
        const res = this.evaluateClause(doc, filterClause, corpusStats, totalDocs);
        if (!res.matched) return { matched: false, score: 0 };
      }

      for (const mustClause of clause.bool.must ?? []) {
        const res = this.evaluateClause(doc, mustClause, corpusStats, totalDocs);
        if (!res.matched) return { matched: false, score: 0 };
        score += res.score;
      }

      const shouldClauses = clause.bool.should ?? [];
      if (shouldClauses.length > 0) {
        let shouldMatches = 0;
        for (const shouldClause of shouldClauses) {
          const res = this.evaluateClause(doc, shouldClause, corpusStats, totalDocs);
          if (res.matched) {
            shouldMatches += 1;
            score += res.score;
          }
        }
        const minShould =
          clause.bool.minimum_should_match ?? ((clause.bool.must?.length ?? 0) === 0 ? 1 : 0);
        if (shouldMatches < minShould) {
          return { matched: false, score: 0 };
        }
      }

      return { matched: true, score: score > 0 ? score : 1 };
    }

    return { matched: true, score: 1 };
  }

  private sortScored(
    scored: Array<{ doc: GenericDoc; score: number }>,
    sortSpec: OpenSearchSearchRequest["sort"]
  ): void {
    const specs = sortSpec && sortSpec.length > 0 ? sortSpec : [{ _score: "desc" as const }];

    scored.sort((a, b) => {
      for (const spec of specs) {
        let field: string;
        let order: "asc" | "desc";

        if (typeof spec === "string") {
          field = spec;
          order = spec === "_score" ? "desc" : "asc";
        } else {
          const entries = Object.entries(spec);
          const first = entries[0];
          if (!first) continue;
          field = first[0];
          order = typeof first[1] === "string" ? first[1] : first[1].order;
        }

        const av = field === "_score" ? a.score : a.doc[field];
        const bv = field === "_score" ? b.score : b.doc[field];
        if (av === bv) continue;
        if (av === undefined || av === null) return 1;
        if (bv === undefined || bv === null) return -1;

        const cmp =
          typeof av === "number" && typeof bv === "number"
            ? av - bv
            : String(av).localeCompare(String(bv));
        if (cmp !== 0) {
          return order === "desc" ? -cmp : cmp;
        }
      }
      return a.doc.id.localeCompare(b.doc.id);
    });
  }

  private computeAggregations(
    docs: readonly GenericDoc[],
    aggSpecs: Record<string, OpenSearchAggregationSpec>
  ): Record<string, OpenSearchAggResult> {
    const output: Record<string, OpenSearchAggResult> = {};

    for (const [aggName, spec] of Object.entries(aggSpecs)) {
      if (spec.terms) {
        const counts = new Map<string | number | boolean, number>();
        for (const doc of docs) {
          const val = doc[spec.terms.field];
          if (val === undefined || val === null) continue;
          const values = Array.isArray(val) ? val : [val];
          for (const item of values) {
            if (typeof item === "string" || typeof item === "number" || typeof item === "boolean") {
              counts.set(item, (counts.get(item) ?? 0) + 1);
            }
          }
        }
        const limit = spec.terms.size ?? 20;
        const buckets: OpenSearchAggBucket[] = Array.from(counts.entries())
          .sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))
          .slice(0, limit)
          .map(([key, doc_count]) => ({ key, doc_count }));
        output[aggName] = { buckets };
      } else if (spec.date_histogram) {
        const counts = new Map<string, number>();
        for (const doc of docs) {
          const raw = doc[spec.date_histogram.field];
          if (typeof raw !== "string") continue;
          const dayKey = raw.slice(0, 10);
          counts.set(dayKey, (counts.get(dayKey) ?? 0) + 1);
        }
        const buckets: OpenSearchAggBucket[] = Array.from(counts.entries())
          .sort((a, b) => a[0].localeCompare(b[0]))
          .map(([day, doc_count]) => ({
            key: Date.parse(`${day}T00:00:00.000Z`),
            key_as_string: day,
            doc_count
          }));
        output[aggName] = { buckets };
      } else if (spec.range) {
        const buckets: OpenSearchAggBucket[] = spec.range.ranges.map((r) => {
          let count = 0;
          for (const doc of docs) {
            const val = Number(doc[spec.range!.field]);
            if (!Number.isFinite(val)) continue;
            if (r.from !== undefined && val < r.from) continue;
            if (r.to !== undefined && val >= r.to) continue;
            count += 1;
          }
          return {
            key: r.key ?? `${r.from ?? "*"}-${r.to ?? "*"}`,
            doc_count: count
          };
        });
        output[aggName] = { buckets };
      }
    }

    return output;
  }

  private computeHighlights(
    doc: GenericDoc,
    fields: readonly string[],
    queryTerms: readonly string[],
    preTag: string,
    postTag: string
  ): Record<string, string[]> {
    const result: Record<string, string[]> = {};
    const escaped = queryTerms
      .filter((t) => t.length >= 2)
      .sort((a, b) => b.length - a.length)
      .map(escapeRegExp);
    if (escaped.length === 0) return result;
    const regex = new RegExp(`(${escaped.join("|")})`, "gi");

    for (const field of fields) {
      const text = fieldToStrings(doc[field]).join(" ");
      if (!text) continue;
      if (regex.test(text)) {
        regex.lastIndex = 0;
        const highlighted = text.replace(regex, `${preTag}$1${postTag}`);
        result[field] = [highlighted];
      }
      regex.lastIndex = 0;
    }

    return result;
  }
}
