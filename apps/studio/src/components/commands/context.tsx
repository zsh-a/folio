import {
  createContext,
  useContext,
  useLayoutEffect,
  useState,
  type ReactNode,
  type Dispatch,
  type SetStateAction,
} from "react";

interface Action {
  readonly id: string;
  readonly label: string;
  readonly hint?: string;
  readonly disabled?: boolean;
  readonly run: () => void | Promise<void>;
}
interface Source {
  readonly app: string;
  readonly actions: readonly Action[];
  readonly onError: (message: string) => void;
}

const Publish = createContext<Dispatch<SetStateAction<Source | null>> | null>(null);
const Current = createContext<Source | null>(null);

export function CommandProvider({ children }: { children: ReactNode }) {
  const [source, publish] = useState<Source | null>(null);
  return (
    <Publish.Provider value={publish}>
      <Current.Provider value={source}>{children}</Current.Provider>
    </Publish.Provider>
  );
}

/** Keep live view actions in the current shell, never in a process-wide command registry. */
export function useCommandSource(
  app: string,
  active: boolean,
  actions: readonly Action[],
  onError: Source["onError"],
) {
  const publish = useContext(Publish);
  useLayoutEffect(() => {
    if (!publish || !active) return;
    const source = { app, actions, onError };
    publish(source);
    return () => publish((current) => (current === source ? null : current));
  }, [active, app, actions, onError, publish]);
}

export function useHasCommandCenter() {
  return !!useContext(Publish);
}

export function useActiveCommands(app: string) {
  const source = useContext(Current);
  return source?.app === app ? source : null;
}
