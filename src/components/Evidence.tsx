"use client";

import { useEffect, useRef, useState } from "react";
import { emit } from "@/world/bus";

const LETTERS = ["A", "B", "C", "D", "E"];

// Which part of the photo each exhibit's torn piece shows (x, y, w, h as fractions of the photo).
const CROPS = [
  [0, 0, 0.5, 0.56],
  [0.5, 0, 0.5, 0.56],
  [0, 0.5, 0.42, 0.5],
  [0.38, 0.5, 0.24, 0.5],
  [0.58, 0.5, 0.42, 0.5],
];
// A rough torn outline for the flying piece.
const TORN =
  "polygon(3% 6%, 22% 0%, 41% 5%, 63% 1%, 86% 6%, 100% 2%, 96% 28%, 100% 52%, 94% 76%, 98% 100%, 72% 95%, 49% 100%, 27% 94%, 6% 99%, 0% 73%, 5% 49%, 0% 26%)";

/**
 * Fixed tally in the corner. An exhibit counts as examined when the camera
 * arrives at it (its centre marker crosses the middle of the screen). Then a
 * camera flash goes off and that exhibit's torn photo piece flies into its slot.
 */
export function EvidenceHud({ photo }: { photo: string }) {
  const [seen, setSeen] = useState<boolean[]>(() => LETTERS.map(() => false));
  const [flash, setFlash] = useState(0);
  const slots = useRef<(HTMLAnchorElement | null)[]>([]);
  const layer = useRef<HTMLDivElement>(null);
  const seenRef = useRef(seen);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let pending = 0;
    const collect = (i: number) => {
      if (seenRef.current[i]) return;
      seenRef.current = seenRef.current.map((v, k) => v || k === i);
      setSeen(seenRef.current);
      if (reduce || !layer.current) return;
      const queued = pending++;
      window.setTimeout(() => {
        setFlash((f) => f + 1);
        fly(i);
        pending = Math.max(0, pending - 1);
      }, queued * 450);
    };
    const fly = (i: number) => {
      const slot = slots.current[i];
      if (!slot || !layer.current) return;
      const [cx, cy, cw, ch] = CROPS[i];
      const piece = document.createElement("div");
      piece.className = "fly-piece";
      piece.style.backgroundImage = `url(${photo})`;
      piece.style.backgroundSize = `${100 / cw}% ${100 / ch}%`;
      piece.style.backgroundPosition = `${(cx / (1 - cw || 1)) * 100}% ${(cy / (1 - ch || 1)) * 100}%`;
      piece.style.clipPath = TORN;
      layer.current.appendChild(piece);
      const s = slot.getBoundingClientRect();
      const startX = window.innerWidth / 2 - 70;
      const startY = window.innerHeight / 2 - 85;
      const endX = s.left + s.width / 2 - 70;
      const endY = s.top + s.height / 2 - 85;
      const anim = piece.animate(
        [
          { transform: `translate(${startX}px, ${startY + 60}px) scale(1.6) rotate(-14deg)`, opacity: 0 },
          { transform: `translate(${startX}px, ${startY}px) scale(1.25) rotate(-6deg)`, opacity: 1, offset: 0.25 },
          { transform: `translate(${startX}px, ${startY}px) scale(1.2) rotate(-4deg)`, opacity: 1, offset: 0.45 },
          { transform: `translate(${endX}px, ${endY}px) scale(0.16) rotate(8deg)`, opacity: 1 },
        ],
        { duration: 1300, easing: "cubic-bezier(0.6, 0, 0.3, 1)", fill: "forwards" },
      );
      anim.onfinish = () => {
        piece.remove();
        slot.animate(
          [{ transform: "scale(1.6)", background: "#f3ead9" }, { transform: "scale(1)" }],
          { duration: 380, easing: "cubic-bezier(0.2, 0, 0.3, 1.4)" },
        );
      };
    };

    // an exhibit is examined once its marker has passed the middle of the screen;
    // checking on scroll (not only on crossing) also catches fast scrolls and jumps
    const markers = [...document.querySelectorAll<HTMLElement>("[data-exhibit]")];
    let raf = 0;
    const check = () => {
      raf = 0;
      const mid = window.innerHeight / 2;
      markers.forEach((m) => {
        const i = Number(m.dataset.exhibit);
        if (!seenRef.current[i] && m.getBoundingClientRect().top < mid) {
          collect(i);
        }
      });
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(check);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    check();
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [photo]);

  const count = seen.filter(Boolean).length;
  useEffect(() => {
    emit("world:evidence", { count });
  }, [count]);

  return (
    <>
      <div className="collect-layer" ref={layer} aria-hidden="true">
        {flash > 0 && <div key={flash} className="camera-flash" />}
      </div>
      <aside className="hud" aria-label="Investigation progress">
        <p className="hud-count">
          Evidence <strong>{count}</strong>/5
        </p>
        <ol className="hud-slots">
          {LETTERS.map((l, i) => (
            <li key={l} data-seen={seen[i]}>
              <a
                ref={(el) => {
                  slots.current[i] = el;
                }}
                href={`#exhibit-${l.toLowerCase()}`}
                aria-label={`Exhibit ${l}${seen[i] ? ", examined" : ""}`}
              >
                {l}
              </a>
            </li>
          ))}
        </ol>
        <a className="hud-skip" href="#exhibit-e">
          Skip to case summary
        </a>
      </aside>
    </>
  );
}

/** A paragraph with [[redacted]] words: blacked out until hovered, focused or tapped. */
export function Redacted({ text }: { text: string }) {
  const parts = text.split(/(\[\[.+?\]\])/g);
  return (
    <p className="dossier-text">
      {parts.map((p, i) =>
        p.startsWith("[[") ? (
          <mark key={i} className="redacted" tabIndex={0}>
            {p.slice(2, -2)}
          </mark>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </p>
  );
}
