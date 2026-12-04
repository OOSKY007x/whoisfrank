// Tiny event bus between the HTML (React) and the 3D world.
// The world is loaded lazily, so plain window events keep the two decoupled.

export type WorldEvents = {
  /** The typewriter finished the report and tore it off: show the contact note. */
  "world:report-torn": Record<string, never>;
  /** How many exhibits the visitor has examined so far. */
  "world:evidence": { count: number };
  /** A project in the list was hovered, focused or clicked. */
  "world:project": { index: number };
  /** A skill row was hovered or focused. */
  "world:skill": { name: string };
  /** The contact shell changed: recent lines plus the line being typed. */
  "world:shell": { lines: string[]; input: string };
};

export function emit<K extends keyof WorldEvents>(name: K, detail: WorldEvents[K]) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(name, { detail }));
}

export function on<K extends keyof WorldEvents>(
  name: K,
  fn: (detail: WorldEvents[K]) => void,
): () => void {
  const handler = (e: Event) => fn((e as CustomEvent<WorldEvents[K]>).detail);
  window.addEventListener(name, handler);
  return () => window.removeEventListener(name, handler);
}
