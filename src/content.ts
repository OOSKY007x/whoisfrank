// Everything personal on the site lives in this file.
// Edit the text here; the components and the 3D scenes read from it.

export const profile = {
  // Revealed at the very end, when the case is solved. Keep it short, A–Z only.
  displayName: "FRANK",
  // Used in the shell prompt, e.g. frank@bu:~$
  handle: "frank",
  host: "bu",
  role: "CSDS student on the red team path",
  // The case number on every page of the file.
  caseNo: "BU-2569",
  // Your photo. Replace public/evidence/photo.jpg with a portrait (4:5, at least 800 × 1000).
  photo: "/evidence/photo.jpg",
};

// Exhibit A. Words wrapped in [[double brackets]] are blacked out until the
// visitor looks closer (magnifying glass in 3D, hover in the text).
export const subjectProfile =
  "Subject started on the [[frontend]] with React and Next.js, then learned to lock down their own apps: " +
  "CSP, rate limiting, [[Zod validation]] and Firestore rules on TaskFlow. Now on the [[red team]] path. " +
  "Scans networks with [[Nmap]], reads packets in Wireshark, and works through [[TryHackMe]] and " +
  "HackTheBox rooms in a Kali lab.";

export type Skill = { name: string; area: string; level: "working" | "learning" };

// Exhibit B. Cards on the evidence board; cards in the same area are tied together with string.
export const skills: Skill[] = [
  { name: "react", area: "web", level: "working" },
  { name: "next.js", area: "web", level: "working" },
  { name: "typescript", area: "web", level: "working" },
  { name: "node.js", area: "web", level: "working" },
  { name: "sql", area: "data", level: "working" },
  { name: "postgresql", area: "data", level: "working" },
  { name: "python", area: "scripting", level: "working" },
  { name: "bash", area: "scripting", level: "learning" },
  { name: "kali linux", area: "pentest", level: "learning" },
  { name: "nmap", area: "pentest", level: "learning" },
  { name: "wireshark", area: "pentest", level: "learning" },
  { name: "metasploit", area: "pentest", level: "learning" },
];

export type Project = {
  name: string;
  summary: string;
  stack: string;
  // true stamps the folder CASE CLOSED (finished work)
  closed: boolean;
  // Leave a link empty ("") to hide it.
  code: string;
  live: string;
};

// Exhibit C. One case folder per project.
export const projects: Project[] = [
  {
    name: "mathelligence",
    summary:
      "CS207 group project. Statistics, Bayes, Markov text prediction and gradient descent run in Python, and each one plays as a cassette on a CRT TV in a rainy 3D room.",
    stack: "python, fastapi, three.js, vercel",
    closed: true,
    code: "https://github.com/OOSKY007x/mathelligence-portfolio",
    live: "https://mathelligence.vercel.app",
  },
  {
    name: "if2 co-op",
    summary:
      "A two-player LAN co-op mod for the fan game Pokemon Infinite Fusion 2: one shared save, both players on the same map, and a Soul Link fusion rule. Network data never goes through eval.",
    stack: "ruby, mkxp-z, node.js",
    closed: false,
    code: "https://github.com/OOSKY007x/if2-coop-soul-link",
    live: "",
  },
  {
    name: "this site",
    summary:
      "The site you are reading. A detective desk in Three.js WebGPU: red yarn steers the camera between exhibits, and a torn photo assembles into the subject at the end.",
    stack: "next.js, three.js, webgpu, lettra",
    closed: false,
    code: "https://github.com/OOSKY007x/whoisfrank",
    live: "https://whoisfrank.vercel.app",
  },
];

// Exhibit D. The student ID found in the file.
export const education = {
  school: "Bangkok University",
  program: "Cybersecurity Data Science (CSDS)",
  year: "Year 2",
};

export const contact = {
  // Empty values are hidden.
  email: "plommeen.chai@bumail.net",
  github: "https://github.com/OOSKY007x",
  linkedin: "",
};

/** Plain text with the [[markers]] removed. */
export const plain = (s: string) => s.replace(/\[\[|\]\]/g, "");
