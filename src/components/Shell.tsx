"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { contact, profile } from "@/content";
import { emit } from "@/world/bus";

type Result = { text: string; href?: string };
type Line = { id: number; input?: string; output?: Result };

const prompt = `${profile.handle}@${profile.host}:~$`;
const COMMANDS = ["help", "whoami", "email", "github", "linkedin", "about", "skills", "projects", "education", "clear"];
const SECTIONS: Record<string, string> = {
  about: "exhibit-a",
  profile: "exhibit-a",
  skills: "exhibit-b",
  projects: "exhibit-c",
  cases: "exhibit-c",
  education: "exhibit-d",
};

function run(cmd: string): Result | "clear" | null {
  const c = cmd.trim().toLowerCase();
  const target = c.replace(/^cd\s+/, "").replace(/\/$/, "");
  if (c === "") return null;
  if (c === "clear") return "clear";
  if (c === "help") return { text: `Commands: ${COMMANDS.join(", ")}` };
  if (c === "whoami") return { text: `${profile.displayName.toLowerCase()}, ${profile.role.toLowerCase()}` };
  if (c === "email")
    return contact.email ? { text: contact.email, href: `mailto:${contact.email}` } : { text: "No email listed." };
  if (c === "github") return contact.github ? { text: contact.github, href: contact.github } : { text: "No GitHub listed." };
  if (c === "linkedin")
    return contact.linkedin ? { text: contact.linkedin, href: contact.linkedin } : { text: "No LinkedIn listed." };
  if (SECTIONS[target]) {
    document.getElementById(SECTIONS[target])?.scrollIntoView({ behavior: "smooth", block: "start" });
    return { text: `Opening ${target}/` };
  }
  if (c === "sudo" || c.startsWith("sudo ")) return { text: "Nice try. This incident will be reported." };
  return { text: `${c.split(" ")[0]}: command not found. Type help to see what works.` };
}

/** Plain-text lines for the 3D monitor. */
const toScreen = (lines: Line[]) =>
  lines.flatMap((l) => [
    ...(l.input !== undefined ? [`${prompt} ${l.input}`] : []),
    ...(l.output ? [l.output.text] : []),
  ]);

export default function Shell() {
  const [lines, setLines] = useState<Line[]>([{ id: 0, output: { text: "Type help and press Enter." } }]);
  const [value, setValue] = useState("");
  const history = useRef<string[]>([]);
  const historyAt = useRef(-1);
  const nextId = useRef(1);
  const inputRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);

  // mirror the shell onto the 3D monitor
  useEffect(() => {
    emit("world:shell", { lines: toScreen(lines), input: value });
  }, [lines, value]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (value.trim()) history.current.push(value);
    historyAt.current = -1;
    const out = run(value);
    if (out === "clear") setLines([]);
    else setLines((prev) => [...prev, { id: nextId.current++, input: value, output: out ?? undefined }]);
    setValue("");
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const h = history.current;
    if (e.key === "ArrowUp" && h.length) {
      e.preventDefault();
      historyAt.current = historyAt.current < 0 ? h.length - 1 : Math.max(0, historyAt.current - 1);
      setValue(h[historyAt.current]);
    } else if (e.key === "ArrowDown" && historyAt.current >= 0) {
      e.preventDefault();
      historyAt.current = historyAt.current + 1 >= h.length ? -1 : historyAt.current + 1;
      setValue(historyAt.current < 0 ? "" : h[historyAt.current]);
    } else if (e.key === "Tab" && value.trim()) {
      const match = COMMANDS.filter((c) => c.startsWith(value.trim().toLowerCase()));
      if (match.length === 1) {
        e.preventDefault();
        setValue(match[0]);
      }
    }
  };

  // the typewriter on the desk is the visible shell: clicking it starts typing here
  useEffect(() => {
    const stage = document.querySelector<HTMLElement>('[data-stage="typewriter"]');
    if (!stage) return;
    const focus = () => inputRef.current?.focus();
    stage.addEventListener("click", focus);
    stage.style.cursor = "text";
    return () => stage.removeEventListener("click", focus);
  }, []);

  return (
    <div className="shell">
      <p className="caption-hint shell-hint" aria-hidden="true">
        {focused ? "Typing on the report. Press Enter to run it, Esc to stop." : "Click the typewriter and type. Try help."}
      </p>
      <div className="shell-log sr-only" aria-live="polite">
        {lines.map((l) => (
          <div key={l.id}>
            {l.input !== undefined && (
              <p>
                {prompt} {l.input}
              </p>
            )}
            {l.output && <p>{l.output.href ? <a href={l.output.href}>{l.output.text}</a> : l.output.text}</p>}
          </div>
        ))}
      </div>
      <form onSubmit={submit} className="shell-input">
        <label htmlFor="shell-cmd" className="sr-only">
          Type a command for the report, for example help
        </label>
        <input
          id="shell-cmd"
          ref={inputRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") inputRef.current?.blur();
            onKeyDown(e);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
        />
      </form>
    </div>
  );
}
