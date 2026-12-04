"use client";

import { useEffect, useState, type ReactNode } from "react";
import { on } from "@/world/bus";

/**
 * The contact note under the typewriter. It stays hidden until the typewriter
 * has typed the report and torn it off; then it drops onto the desk.
 * If the 3D never starts (no WebGPU/WebGL), it is simply there.
 */
export default function ReportNote({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const off = on("world:report-torn", () => setShown(true));
    const check = window.setInterval(() => {
      const w = document.documentElement.dataset.world;
      if (w === "failed") setShown(true);
    }, 500);
    // never leave the contact details unreachable if something goes wrong
    const fallback = window.setTimeout(() => {
      if (document.documentElement.dataset.world !== "ready") setShown(true);
    }, 12000);
    return () => {
      off();
      window.clearInterval(check);
      window.clearTimeout(fallback);
    };
  }, []);

  return (
    <div className="note-wrap" data-shown={shown}>
      {children}
    </div>
  );
}
