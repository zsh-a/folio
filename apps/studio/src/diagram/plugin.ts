import type { WorkspacePlugin } from "@folio/shell-contract";
import { workspaceServices } from "../workspace";

export const diagramPlugin: WorkspacePlugin = {
  id: "diagram",
  activate({ runtime, reportError }) {
    const store = workspaceServices(runtime).diagrams;
    let disposed = false,
      ready = false;
    const publish = () => {
      if (disposed || !ready || !runtime.search) return;
      runtime.search.replaceSource(
        "diagram",
        store.getSnapshot().map((item) => ({
          id: `diagram:${item.id}`,
          source: "diagram",
          kind: "diagram",
          title: item.title,
          body: item.title,
          subtitle: "绘图",
          route: `/diagram?diagram=${encodeURIComponent(item.id)}`,
          updatedAt: item.updatedAt,
        })),
      );
    };
    const unsubscribe = store.subscribe(publish);
    void Promise.all([store.ready, runtime.search?.ready]).then(
      () => {
        ready = true;
        publish();
      },
      (error) => {
        if (!disposed) reportError(error);
      },
    );
    return () => {
      disposed = true;
      unsubscribe();
    };
  },
};
