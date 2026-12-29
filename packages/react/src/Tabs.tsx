import { TabsList as CossTabsList, TabsPanel, type TabsPrimitive } from "./coss/tabs";
import { animate } from "motion/mini";
import { useLayoutEffect, useRef } from "react";
import { useMediaQuery } from "./useMediaQuery";

export { Tabs, TabsTrigger } from "./coss/tabs";

export function TabsList(props: TabsPrimitive.List.Props) {
  return <CossTabsList activateOnFocus {...props} />;
}

/** A keyed active panel replaces its predecessor without shifting the reading column. */
export function TabsContent({ value, ...props }: TabsPrimitive.Panel.Props) {
  const panel = useRef<HTMLDivElement>(null);
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  useLayoutEffect(() => {
    const node = panel.current;
    if (!node || reduced || node.dataset.activationDirection === "none") return;
    const duration =
      Number.parseFloat(getComputedStyle(node).getPropertyValue("--duration-fast")) / 1000;
    const animation = animate(node, { opacity: [0.6, 1] }, { duration, ease: "easeOut" });
    return () => animation.cancel();
  }, [value, reduced]);
  return <TabsPanel {...props} ref={panel} value={value} />;
}
