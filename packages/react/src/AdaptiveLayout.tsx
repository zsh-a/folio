import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

export type AdaptiveLayout = "compact" | "medium" | "expanded";
const Layout = createContext<AdaptiveLayout | null>(null);

function layoutOf(width: number): AdaptiveLayout {
  return width <= 720 ? "compact" : width < 1100 ? "medium" : "expanded";
}

function subscribe(listener: () => void) {
  window.addEventListener("resize", listener);
  return () => window.removeEventListener("resize", listener);
}

const viewport = () => layoutOf(window.innerWidth);
const fallback = (): AdaptiveLayout => "expanded";
const noop = () => () => {};

/** Standalone apps without a workspace use their viewport. */
export function useAdaptiveLayout(): AdaptiveLayout {
  const region = useContext(Layout);
  const size = useSyncExternalStore(
    region ? noop : subscribe,
    region ? fallback : viewport,
    fallback,
  );
  return region ?? size;
}

/** ResizeObserver updates only when a width crosses a layout boundary. */
export function AdaptiveRegion({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  const [layout, setLayout] = useState<AdaptiveLayout>(
    typeof window === "undefined" ? fallback : viewport,
  );
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = ref.current!;
    const measure = (width: number) => {
      if (width > 0) setLayout(layoutOf(width));
    };
    measure(element.clientWidth);
    const observer = new ResizeObserver(([entry]) => {
      if (entry) measure(entry.contentRect.width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <Layout.Provider value={layout}>
      <div ref={ref} className={className} data-layout={layout}>
        {children}
      </div>
    </Layout.Provider>
  );
}
