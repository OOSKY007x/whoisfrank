"use client";

import { useEffect, useRef, useState } from "react";
import type { WorldContent } from "@/world/engine";

type Status = "loading" | "ready" | "failed";

const BAR = 24;

/**
 * Mounts the fixed 3D desk behind the page. While it loads, a terminal pulls
 * up the case file; once it's ready the ACCESS GRANTED stamp comes down and the
 * loader lifts. Without WebGPU/WebGL the loader steps aside and the HTML stays.
 */
export default function World({ content }: { content: WorldContent }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [step, setStep] = useState("connecting to records");
  const [value, setValue] = useState(0);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    let dispose = () => {};
    const root = document.documentElement;
    root.dataset.world = "loading";
    const giveUp = window.setTimeout(() => setGone(true), 10000);

    (async () => {
      try {
        const { createWorld } = await import("@/world/engine");
        const handle = await createWorld(
          host,
          content,
          (s, v) => {
            if (cancelled) return;
            setStep(s);
            setValue(v);
          },
          () => cancelled,
        );
        if (!handle || cancelled) return;
        dispose = () => handle.dispose();
        root.dataset.world = "ready";
        setStatus("ready");
      } catch (err) {
        console.error("[world] 3D failed, showing the plain page", err);
        if (cancelled) return;
        root.dataset.world = "failed";
        setStatus("failed");
        setGone(true);
      }
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(giveUp);
      dispose();
    };
  }, [content]);

  // hold the stamp on screen for a beat, then lift the loader
  useEffect(() => {
    if (status !== "ready") return;
    const t = window.setTimeout(() => setGone(true), 1100);
    return () => window.clearTimeout(t);
  }, [status]);

  const filled = Math.round(value * BAR);
  return (
    <>
      <div ref={hostRef} className="world" aria-hidden="true" />
      <div className="loader" data-gone={gone} data-status={status} role="status" aria-live="polite">
        <div className="loader-inner">
          <p>Opening case file {content.caseNo}</p>
          <p className="loader-bar" aria-hidden="true">
            [{"#".repeat(filled)}
            <span className="loader-rest">{".".repeat(BAR - filled)}</span>] {Math.round(value * 100)}%
          </p>
          <p className="loader-step">{step}</p>
          <p className="loader-stamp" aria-hidden={status !== "ready"}>
            Access granted
          </p>
        </div>
      </div>
    </>
  );
}
