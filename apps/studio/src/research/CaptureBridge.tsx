import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  ResearchCaptureProvider,
  useRuntime,
  useNavigation,
  useUpdateParticipant,
  type ResearchCaptureService,
} from "@folio/react";
import { recordCapture, destinations, readerClips } from "./noteCapture";

import { saveResearchCapture } from "./capture";
import { workspaceServices } from "../workspace";

/** The service arrives beside its consumers, so opening the workspace never remounts them. */
export function ResearchCaptureBridge(props: { children: ReactNode; enabled: boolean }) {
  const [service, setService] = useState<ResearchCaptureService | null>(null);
  return (
    <ResearchCaptureProvider service={service}>
      {props.enabled && <CaptureService onChange={setService} />}
      {props.children}
    </ResearchCaptureProvider>
  );
}
function CaptureService({
  onChange,
}: {
  onChange: (service: ResearchCaptureService | null) => void;
}) {
  const runtime = useRuntime();
  const navigation = useNavigation();
  const store = useMemo(() => workspaceServices(runtime).research, [runtime]);
  const library = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const [state, setState] = useState({ ready: false, error: null as string | null });
  useUpdateParticipant({
    blocked: () =>
      !state.ready
        ? "资料库尚未就绪，请稍后更新。"
        : workspaceServices(runtime).knowledge.syncing
          ? "笔记正在同步，请完成后再更新。"
          : null,
    save: async () => {
      await workspaceServices(runtime).knowledge.flush();
      await store.flush();
    },
  });
  useEffect(() => {
    let active = true;
    setState({ ready: false, error: null });
    void store.ready.then(
      () => {
        if (active) setState({ ready: true, error: null });
      },
      (error: unknown) => {
        if (active) setState({ ready: false, error: String(error) });
      },
    );
    return () => {
      active = false;
    };
  }, [store]);
  const clips = useMemo(
    () => readerClips(workspaceServices(runtime).knowledge, navigation.navigate),
    [runtime, navigation],
  );
  const service = useMemo<ResearchCaptureService>(
    () => ({
      ...state,
      readerClips: clips,
      collections: library.collections,
      destinations: (bookId) => destinations(workspaceServices(runtime).knowledge, bookId),
      record: (capture, targetId) =>
        recordCapture(workspaceServices(runtime).knowledge, navigation.navigate, capture, targetId),
      async createNote(capture) {
        const receipt = await recordCapture(
          workspaceServices(runtime).knowledge,
          navigation.navigate,
          capture,
        );
        receipt.open();
      },
      save: (collection, capture) => saveResearchCapture(store, collection, capture),
    }),
    [state, library, store, runtime, navigation, clips],
  );
  useLayoutEffect(() => {
    onChange(service);
    return () => onChange(null);
  }, [service, onChange]);
  return null;
}
