"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { fxOff } from "@/lib/fx";

/**
 * Drives the 3D book on the home page (IssueBook) from the scroll position. While its tall stage
 * passes, three numbers go from 0 to 1 on the stage element and the styles turn them into motion:
 *   --enter  the book comes forward from far away and turns toward the reader
 *   --open   the cover swings open onto the endpaper and the contents
 *   --flip   the page turns to the featured article and "in this issue"
 *   --pan    (phones, where one page shows at a time) back from the featured page to "in this issue"
 * plus --mx/--my, a gentle tilt toward the pointer. With motion off it stays open on the contents.
 */
export default function BookScroll({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stage = ref.current?.closest<HTMLElement>("[data-book-stage]");
    if (!stage) return;
    const clamp = (x: number) => Math.min(1, Math.max(0, x));
    const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
    const part = (p: number, a: number, b: number) => ease(clamp((p - a) / (b - a)));
    let raf = 0, mx = 0, my = 0, tx = 0, ty = 0;

    const update = () => {
      raf = 0;
      if (fxOff()) {
        stage.classList.add("book-still");
        ["--enter", "--open", "--flip", "--pan", "--mx", "--my"].forEach((v) => stage.style.removeProperty(v));
        return;
      }
      stage.classList.remove("book-still");
      const r = stage.getBoundingClientRect(), H = innerHeight;
      const p = -r.top / Math.max(r.height - H, 1); // 0 when the stage reaches the top, 1 when it is about to leave
      mx += (tx - mx) * 0.08; my += (ty - my) * 0.08;
      stage.style.setProperty("--enter", part(p, -0.32, 0.08).toFixed(4));
      stage.style.setProperty("--open", part(p, 0.12, 0.42).toFixed(4));
      stage.style.setProperty("--flip", part(p, 0.5, 0.78).toFixed(4));
      stage.style.setProperty("--pan", part(p, 0.84, 0.98).toFixed(4)); // phones: back from the featured page to "in this issue"
      stage.style.setProperty("--mx", mx.toFixed(4));
      stage.style.setProperty("--my", my.toFixed(4));
      if (Math.abs(tx - mx) > 0.002 || Math.abs(ty - my) > 0.002) raf = requestAnimationFrame(update); // the tilt eases in
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(update); };
    const onMove = (e: PointerEvent) => { tx = e.clientX / innerWidth - 0.5; ty = e.clientY / innerHeight - 0.5; kick(); };

    update();
    window.addEventListener("scroll", kick, { passive: true });
    window.addEventListener("resize", kick);
    window.addEventListener("pointermove", onMove, { passive: true });
    const mo = new MutationObserver(kick); // the effects switch
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", kick);
      window.removeEventListener("resize", kick);
      window.removeEventListener("pointermove", onMove);
      mo.disconnect();
    };
  }, []);

  // display: contents — the wrapper makes no box, so the sticky inside sticks to the whole tall stage
  return <div ref={ref} className="contents">{children}</div>;
}
