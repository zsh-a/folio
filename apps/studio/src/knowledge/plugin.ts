import type { WorkspacePlugin } from "@folio/shell-contract";
import { createKnowledgePublisher } from "@folio/knowledge-core/search";
import { workspaceServices } from "../workspace";

export const knowledgePlugin: WorkspacePlugin = {
  id: "knowledge",
  activate({ runtime, reportError }) {
    const { search } = runtime;
    const store = workspaceServices(runtime).knowledge;
    let disposed = false;
    const publisher = search ? createKnowledgePublisher(search) : undefined;
    const publish = () => {
      void Promise.all([store.ready, search?.ready]).then(
        () => {
          if (!disposed) {
            publisher?.publish(store.getSnapshot());
            reportError(undefined);
          }
        },
        (error: unknown) => {
          if (!disposed) reportError(error);
        },
      );
    };
    const unsubscribe = store.subscribe(publish);
    publish();
    return () => {
      if (disposed) return;
      disposed = true;
      unsubscribe();
    };
  },
};
