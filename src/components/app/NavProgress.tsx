"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/* A thin bar across the top of the screen that starts the moment a link
   is clicked and finishes when the new page has arrived, so a click never
   feels like it did nothing. Mounted once in the root layout. */
export default function NavProgress() {
  const pathname = usePathname();
  const search = useSearchParams();
  const [state, setState] = useState<"idle" | "loading" | "done">("idle");
  const timer = useRef<number | undefined>(undefined);
  const current = useRef("");

  /* Route changed: the page is here. */
  useEffect(() => {
    current.current = pathname + "?" + search.toString();
    setState((s) => (s === "loading" ? "done" : s));
  }, [pathname, search]);

  useEffect(() => {
    if (state !== "done") return;
    timer.current = window.setTimeout(() => setState("idle"), 350);
    return () => window.clearTimeout(timer.current);
  }, [state]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || !a.href || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      /* Same page (or only a #hash): nothing to load. */
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      window.clearTimeout(timer.current);
      setState("loading");
    };
    const onPop = () => {
      /* Back/forward to a #hash on the same page loads nothing. */
      const here = window.location.pathname + "?" + new URLSearchParams(window.location.search).toString();
      if (here !== current.current) setState("loading");
    };
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPop);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPop);
    };
  }, []);

  /* A navigation that never completes (e.g. it errored) shouldn't leave
     the bar stuck forever. */
  useEffect(() => {
    if (state !== "loading") return;
    const t = window.setTimeout(() => setState("done"), 15000);
    return () => window.clearTimeout(t);
  }, [state]);

  if (state === "idle") return null;
  return <div className="nq-navbar" data-state={state} role="progressbar" aria-label="Loading page" />;
}
