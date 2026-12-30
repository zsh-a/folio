import { useEffect, useState } from "react";
import { cachedMarkdownFacts, emptyMarkdownFacts } from "@folio/knowledge-core/markdownAnalysis";
import { analyzeMarkdownAsync } from "../notes/markdownAnalysisClient";

export function useMarkdownFacts(source: string, reading: boolean) {
  const [snapshot, setSnapshot] = useState(() => ({
    source: "",
    facts: emptyMarkdownFacts,
  }));
  useEffect(() => {
    if (snapshot.source === source) return;
    const controller = new AbortController();
    const timer = setTimeout(
      () => {
        void analyzeMarkdownAsync(source, controller.signal).then(
          (facts) => {
            if (!controller.signal.aborted) setSnapshot({ source, facts });
          },
          () => {
            // Let the complete renderer handle a document the index couldn't parse.
            if (!controller.signal.aborted) setSnapshot({ source, facts: emptyMarkdownFacts });
          },
        );
      },
      reading ? 0 : 90,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [source, reading, snapshot.source]);
  const cached = cachedMarkdownFacts(source);
  return cached ? { source, facts: cached } : snapshot;
}
