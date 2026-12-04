"use client";

import { useEffect, useState } from "react";
import type { Project, Skill } from "@/content";
import { emit, on } from "@/world/bus";

/** Skills as index-card style entries. Hovering one tugs its card on the 3D board. */
export function SkillList({ skills }: { skills: Skill[] }) {
  const ping = (name: string) => emit("world:skill", { name });
  return (
    <ul className="skill-list">
      {skills.map((s) => (
        <li key={s.name} data-level={s.level} onMouseEnter={() => ping(s.name)} onFocus={() => ping(s.name)} tabIndex={0}>
          <span className="skill-name">{s.name}</span>
          <span className="skill-area">{s.area}</span>
          <span className="skill-level">{s.level}</span>
        </li>
      ))}
    </ul>
  );
}

/** Case folders. The selected one is pulled out and opened on the desk. */
export function ProjectList({ projects }: { projects: Project[] }) {
  const [active, setActive] = useState(0);
  const select = (i: number) => {
    setActive(i);
    emit("world:project", { index: i });
  };
  return (
    <ol className="cases">
      {projects.map((p, i) => (
        <li key={p.name} data-active={i === active} onMouseEnter={() => select(i)}>
          <h3>
            <button type="button" onClick={() => select(i)} onFocus={() => select(i)} aria-pressed={i === active}>
              Case {String(i + 1).padStart(2, "0")}: {p.name}
            </button>
            {p.closed && <span className="case-closed">closed</span>}
          </h3>
          <p>{p.summary}</p>
          <p className="stack">{p.stack}</p>
          {(p.code || p.live) && (
            <p className="project-links">
              {p.code && <a href={p.code}>Source</a>}
              {p.live && <a href={p.live}>Live site</a>}
            </p>
          )}
        </li>
      ))}
    </ol>
  );
}

/** Links for the case that is open on the desk, shown under the exhibit caption. */
export function CaseLinks({ projects }: { projects: Project[] }) {
  const [active, setActive] = useState(0);
  useEffect(() => on("world:project", ({ index }) => setActive(index)), []);
  const p = projects[active];
  if (!p || (!p.code && !p.live)) return null;
  return (
    <p className="case-links">
      {p.code && (
        <a href={p.code} target="_blank" rel="noopener noreferrer">
          Source for {p.name}
        </a>
      )}
      {p.live && (
        <a href={p.live} target="_blank" rel="noopener noreferrer">
          Live site
        </a>
      )}
    </p>
  );
}
