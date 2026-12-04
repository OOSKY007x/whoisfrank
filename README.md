# letta

A personal site told as an investigation. The visitor opens case file BU-2569 on an unidentified subject,
examines five exhibits on a dark desk with a flashlight, and collects a torn piece of a photo from each.
At the end the pieces come together and the subject is identified.

Built with Next.js, Three.js (WebGPU, with a WebGL2 fallback) and [Lettra](https://github.com/joyco-studio/lettra) for the type.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000. Add `?webgl` to the URL to force the WebGL2 backend.

## Make it yours

- `src/content.ts`: name, case number, profile (words in `[[double brackets]]` are blacked out), skills, projects, education, contact.
- `public/evidence/photo.jpg`: your photo. Portrait 4:5, at least 800 × 1000. It is torn into five pieces automatically.

Names and text drawn in 3D must be plain ASCII (the font atlas is baked with the `ascii` charset; Lettra can't render Thai).

## The exhibits

| Section | Scene file | What happens |
|---|---|---|
| Hero | `src/world/scenes/hero.ts` | Case file on the desk, name blacked out, photo missing, CONFIDENTIAL stamp |
| A: Subject profile | `profile.ts` | Redacted text; the magnifying glass reveals what's under the bars |
| B: Known skills | `board.ts` | Evidence board, index cards and red string; touched cards lift and their strings glow |
| C: Case history | `cases.ts` | One manila folder per project; the selected one slides out and opens |
| D: Identification | `idcard.ts` | Student ID card with the name scratched out; tilts toward the pointer |
| E: Identified | `finale.ts` | Pinned while you scroll: the five pieces assemble, the stamp lands, the name decodes |
| Contact | `typewriter.ts` | A full desk typewriter: click it and type; keys go down, type bars swing up, the carriage steps left and Enter throws the return lever |

Shared pieces: `src/world/engine.ts` (renderer, desk, lamp, flashlight, post-processing, frame loop),
`props.ts` (paper, stamps, pins, paperclips, torn photo pieces), `textures.ts` (paper, wood, cork, manila drawn in code),
`bus.ts` (events between the HTML and the 3D).

All exhibits lie on one long desk (`src/world/layout.ts`). Scrolling flies the camera along a red string from one exhibit to the next (`src/world/rig.ts`, `src/world/strings.ts`): it drops low over the string, banks toward the next exhibit and settles above it, while that exhibit is dealt onto the desk (`Dealer` in `src/world/util.ts`). When the camera arrives, a camera flash goes off and the exhibit's torn photo piece flies into its slot in the corner. After the photo assembles, a wide shot shows every string running to it.
The visible text is only a caption per exhibit; the full text of each exhibit is in the page for screen readers and search engines.

If WebGPU and WebGL both fail, the loader steps aside and the plain HTML page remains readable.
With "reduce motion" on, every scene settles into its final state.

## Re-bake the font

```bash
npx lettra bake fonts-src/CourierPrime-400.ttf --charset ascii --size 64 --pxrange 8 --out public/fonts/courier
npx lettra bake fonts-src/CourierPrime-700.ttf --charset ascii --size 64 --pxrange 8 --out public/fonts/courier
```

Courier Prime is licensed under the SIL Open Font License (`fonts-src/CourierPrime-LICENSE`).
