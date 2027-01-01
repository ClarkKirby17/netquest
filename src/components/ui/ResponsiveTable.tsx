"use client";

import { useEffect, useLayoutEffect, useRef } from "react";

/* useLayoutEffect warns on the server; there it has nothing to do anyway. */
const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

/* The table every list uses. While it fits it's a normal table. When it
   doesn't (usually on a phone) each row turns into a small card (CSS
   .nq-stack in globals.css), so nothing, least of all the action
   buttons, hides off to the side. The column names are copied onto the
   cells here because CSS can't read them from the header. */
export default function ResponsiveTable({ children }: { children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);

  useBeforePaint(() => {
    const wrap = box.current;
    const table = wrap?.querySelector("table");
    if (!wrap || !table) return;

    const label = () => {
      const heads = [...table.querySelectorAll("thead th")].map((th) => th.textContent?.trim() ?? "");
      /* When the first column is only a number or a code, the second one is the title. */
      const lead = /^(#|code|rank|when)$/i.test(heads[0] ?? "");
      for (const row of table.querySelectorAll<HTMLTableRowElement>("tbody tr")) {
        row.toggleAttribute("data-lead", lead && row.cells.length > 1);
        [...row.cells].forEach((cell, i) => {
          if (cell.colSpan > 1) cell.setAttribute("data-wide", "");
          else if (/^(actions?|open|password)$/i.test(heads[i] ?? "")) cell.setAttribute("data-actions", "");
          else if (heads[i]) cell.setAttribute("data-label", heads[i]);
        });
      }
    };
    const fit = () => {
      wrap.removeAttribute("data-stack"); // measure it as a real table
      wrap.toggleAttribute("data-stack", wrap.clientWidth < 720 && table.scrollWidth > wrap.clientWidth + 1);
    };
    label();
    fit();

    const rows = new MutationObserver(() => { label(); fit(); });
    rows.observe(table, { childList: true, subtree: true });
    let width = wrap.clientWidth;
    const size = new ResizeObserver(() => {
      if (wrap.clientWidth === width) return;
      width = wrap.clientWidth;
      fit();
    });
    size.observe(wrap);
    return () => { rows.disconnect(); size.disconnect(); };
  }, []);

  return (
    <div ref={box} className="nq-stack overflow-x-auto">
      <table className="w-full border-collapse text-sm">{children}</table>
    </div>
  );
}
