import { useEffect, useState, type RefObject } from "react";

export const PDF_PREFETCH = 600;
type Quality = "off" | "preview" | "sharp";

/** Render nearby pages once as previews. Promote only after a visible page
 * settles; never discard a sharp bitmap just because a gesture has started. */
export function usePdfQuality(ref: RefObject<HTMLElement | null>, active: boolean) {
  const [quality, setQuality] = useState<Quality>(active ? "sharp" : "off");
  useEffect(() => {
    const page = ref.current;
    if (!page) return;
    if (typeof IntersectionObserver === "undefined") {
      setQuality("sharp");
      return;
    }
    const root = page.closest<HTMLElement>(".reader-reading-scroll");
    let timer = 0;
    let sharp = active;
    const cancel = () => {
      window.clearTimeout(timer);
      root?.removeEventListener("scroll", settle);
    };
    const settle = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        cancel();
        sharp = true;
        setQuality("sharp");
      }, 120);
    };
    const near = new IntersectionObserver(
      (entries) => {
        if (entries.at(-1)?.isIntersecting) {
          if (!sharp) setQuality("preview");
        } else {
          cancel();
          sharp = false;
          setQuality("off");
        }
      },
      { root, rootMargin: `${PDF_PREFETCH}px 0px` },
    );
    const visible = new IntersectionObserver(
      (entries) => {
        cancel();
        if (!sharp && entries.at(-1)?.isIntersecting) {
          root?.addEventListener("scroll", settle, { passive: true });
          settle();
        }
      },
      { root },
    );
    near.observe(page);
    visible.observe(page);
    return () => {
      near.disconnect();
      visible.disconnect();
      cancel();
    };
  }, [ref]);
  return quality;
}
