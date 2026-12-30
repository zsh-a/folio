import { createAnalyzer } from "./incrementalMarkdown";

const analyze = createAnalyzer();

self.addEventListener(
  "message",
  (event: MessageEvent<{ id: number; source: string; background?: boolean }>) => {
    const { id, source } = event.data;
    try {
      if (typeof source !== "string" || source.length > 500_100)
        throw new Error("笔记分析输入无效");
      self.postMessage({ id, facts: analyze(source, event.data.background) });
    } catch (reason) {
      self.postMessage({ id, error: String(reason) });
    }
  },
);
