"use client";

import { useLayoutEffect } from "react";
import { usePathname } from "@/i18n/navigation";

/**
 * Picks the blocks of each page that move in 3D while scrolling (the styles are in globals.css,
 * "3D scroll"): page titles, headings, cards, figures and tables, every paragraph of an article,
 * and anything marked data-depth="<kind>" (fan, flip, pop, …). Only the outermost block of a
 * nest moves, so a card and the heading inside it don't both tilt.
 *
 * Blocks already on screen when the site opens stay still (no flash before the script runs);
 * after moving to another page they fly in one after another instead. Blocks too near the end of
 * the page to come all the way in, or too near the top to ever leave, skip that half.
 */
const PICK: [string, string][] = [
  ["[data-depth]", ""],
  ["#article-body > *", "text"],
  ["h1", "title"],
  ["h2", "head"],
  [".card", ""],
  ["figure, table", ""],
];

let firstPage = true;
let ready = false; // the first marking has run (before that, React may still be taking over the page)

/**
 * Marks the page's moving blocks. intro: what is on screen flies in (after moving to another page).
 * onlyNew: leave blocks marked earlier alone (content that streamed in later).
 */
function mark(intro: boolean, onlyNew = false) {
  const page = document.getElementById("page");
  if (!page) return;
  ready = true;
  const H = innerHeight, W = innerWidth;
  const enter = Math.min(300, H * 0.38), leave = Math.min(240, H * 0.3);
  const maxScroll = document.documentElement.scrollHeight - H;
  const pinned = (el: HTMLElement) => {
    for (let p: HTMLElement | null = el; p && p !== page; p = p.parentElement) {
      const pos = getComputedStyle(p).position;
      if (pos === "sticky" || pos === "fixed") return true;
    }
    return false;
  };

  const kinds = new Map<HTMLElement, string>();
  for (const [sel, kind] of PICK) {
    page.querySelectorAll<HTMLElement>(sel).forEach((el) => {
      if (kinds.has(el) || el.id === "article-body" || el.closest("[data-depth-skip]")) return;
      if (onlyNew && el.closest("[data-depth-on]")) return;
      const inArticle = !!el.closest("#article-body");
      kinds.set(el, el.dataset.depth ?? (el.tagName === "H1" ? "title" : inArticle ? "text" : el.tagName === "H2" ? "head" : kind));
    });
  }
  // only the outermost block of a nest moves; nothing inside sticky or fixed parts
  const blocks = [...kinds.keys()].filter((el) => {
    for (let p = el.parentElement; p && p !== page; p = p.parentElement) if (kinds.has(p)) return false;
    return !pinned(el);
  });

  let n = 0;
  for (const el of blocks) {
    const r = el.getBoundingClientRect(), top = r.top + scrollY, bottom = r.bottom + scrollY;
    el.dataset.depthOn = kinds.get(el) || "rise";
    if (el.dataset.depthOn === "fan") el.style.setProperty("--side", (((r.left + r.width / 2) / W - 0.5) * 2).toFixed(2));
    const onScreen = r.top < H && r.bottom > 0;
    // an article title arriving from a list already flies over in the page transition
    const morphs = el.tagName === "H1" && !!el.closest("#article-body");
    if (onScreen && intro && !morphs) {
      el.dataset.depthStatic = "intro";
      el.style.setProperty("--delay", `${Math.min(n++ * 70, 560) + 120}ms`);
    } else if (onScreen || top + enter > maxScroll + H) el.dataset.depthStatic = "";
    else delete el.dataset.depthStatic;
    if (bottom < leave + 100) el.dataset.depthNoexit = "";
    else delete el.dataset.depthNoexit;
  }
}

export default function Depth() {
  const pathname = usePathname();

  // content that arrives after the page has opened (streamed sections, lists loaded later)
  useLayoutEffect(() => {
    const page = document.getElementById("page");
    if (!page || !("MutationObserver" in window)) return;
    let timer = 0;
    const mo = new MutationObserver(() => {
      if (!ready) return;
      clearTimeout(timer); timer = window.setTimeout(() => mark(false, true), 250);
    });
    mo.observe(page, { childList: true, subtree: true });
    return () => { mo.disconnect(); clearTimeout(timer); };
  }, []);

  useLayoutEffect(() => {
    if (!firstPage) { mark(true); return; } // another page: mark before it is painted, then fly in
    firstPage = false;
    // first visit: wait until React has taken over the whole page, so the added attributes
    // don't disturb hydration; what is on screen by then simply stays still
    let idle = 0, cancelled = false;
    const go = () => {
      const ric = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 200));
      idle = ric(() => { if (!cancelled) requestAnimationFrame(() => !cancelled && mark(false)); }, { timeout: 1500 });
    };
    if (document.readyState === "complete") go(); else window.addEventListener("load", go, { once: true });
    return () => { cancelled = true; window.removeEventListener("load", go); window.cancelIdleCallback?.(idle); };
  }, [pathname]);

  return null;
}
