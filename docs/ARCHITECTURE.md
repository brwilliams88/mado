# How Mado works

## The short version

Mado is a static web page. Each device on the stage is an `<iframe>` sized to that device's viewport in CSS points, wrapped in a drawn bezel and scaled down to fit the window with a CSS transform. The app inside sees a viewport of exactly 402 × 874 (or whatever the device is), so its media queries, layout and orientation behave the way they do on the real thing.

```
┌──────────────────────── Mado window (Chrome app, Dock) ─────────────────────────┐
│ title bar: app ▾ │ Live Preview Local │ address │ device and size │ ⟳ ↗ 🔗 ⚙      │
├─────────────────────────────────────────────────────────────────────────────────┤
│  stage                                                                          │
│   ┌ unit ─────────┐   ┌ unit ──────────────┐   ┌ unit (Duo) ───────────────┐    │
│   │ slot          │   │ slot               │   │ slot (cover) slot (inner) │    │
│   │  device bezel │   │  device bezel      │   │                           │    │
│   │   screen      │   │   screen           │   │                           │    │
│   │    iframe     │   │    iframe          │   │                           │    │
│   │    overlay    │   │    overlay         │   │                           │    │
│   │ caption       │   │ caption            │   │ caption                   │    │
│   └───────────────┘   └────────────────────┘   └───────────────────────────┘    │
│                    shelf: One/Many │ 17 Pro iPad Duo Mac More │ Rotate Zoom Sets │
└─────────────────────────────────────────────────────────────────────────────────┘
```

## Pieces

| File | Job |
|---|---|
| `js/devices.js` | Every device: size in points, pixel ratio, ppi, corner radius, bezel, safe areas per orientation, notch type. Also the shelf order and the device sets (Family check, Every phone, Sideways, Classroom). |
| `js/apps.js` | Starting app list. Each app has `live`, `preview` and `local` addresses, a version file to watch and its breakpoints. |
| `js/state.js` | One state object, saved to `localStorage` on every change and mirrored into the URL hash (`#app=kaimon&src=live&mode=many&v=iphone17pro.p,ipadmini.l,duo.both.p.l,mac.1280x800`). |
| `js/app.js` | Rendering, the shelf, menus, Mac resizing, the reachability check, the deploy watcher and the bridge host. |
| `js/editor.js` | The Apps sheet: edit, add, remove, export and import. |
| `extension/agent.js` | Mado's agent. The Chrome extension injects it into every frame at document start, in the page's own JavaScript world; it wakes only in frames Mado opened (frame name `mado:{config}` and a Mado parent). |
| `extension/background.js`, `bridge.js` | Screenshots of Mado's own window on request: the Fold lab animation and the Shoot tray (two captures per press, one clean and one with devices, cropped per screen in the page). Reviews (v0.4): the extension's background worker posts the clean shots, shrunk to 1092 px on the long side, to mado-review on Cloudflare with the Access sign-in cookie. The Worker re-verifies the Access token, keeps a per-day cap and running cost in KV, calls Claude and returns JSON findings with boxes as fractions of each screenshot. Source: review/worker.js. The page asks through `bridge.js`, an isolated-world relay that only runs on Mado. |
| `extension/rules.json` | One declarativeNetRequest rule: strip frame-blocking headers from frames Mado opens. |
| `measure.html` | Reads a real device's viewport, pixel ratio and safe areas. |
| `sw.js` | Keeps Mado itself working offline. Previews always come from the network. |

## Rendering rules

- **Never rebuild a frame you can keep.** Units are keyed (`solo` in One mode, the view id in Many) and reconciled in place. Rotating, resizing or switching devices in One mode only changes sizes, so the app keeps its state and re-lays out live. Only a change of address reloads frames.
- **Scale lives on the device, not the layout.** Each device is drawn at true size and scaled with `transform`, inside a "slot" box sized to the scaled result so flex layout sees the right footprint.
- **Fit** is a binary search over one shared scale, simulating flex-wrap with each unit's scaled size and its caption width (a caption can be wider than a small phone). It runs twice when captions are first measured.
- **Real size** gives each device its own scale: the Mac's points per inch divided by the device's points per inch (ppi ÷ pixel ratio).
- **Dragging the Mac window** freezes the fit scale and pins the window's top-left corner while the layout re-centers, then refits on release.

## Mirror

Five sizes means five copies of the app; Mirror makes them act as one.

1. **Seed.** Mado picks one seed per load and passes it in each frame's name. The agent replaces `Math.random` with seeded generators, one stream per call site (the stack above `Math.random`, cut where the agent's own replay code starts), so layout-dependent calls can't shift the numbers that matter.
2. **Leader.** A trusted pointerdown or keydown in any screen makes it the leader. It records pointer, click, key, input and change events with the target's selector path, its visible text and the tap position as a fraction of the element, and how long its page had been still.
3. **Replay.** Mado relays each event to the followers. A follower queues them and, for each tap, waits (up to 3 s) until the target exists, is enabled, is the element actually under that point, and the page has been still for as long as the leader's had (capped at 0.6 s). Then it dispatches pointer, mouse and click events with real click counts.
4. **Silence.** Followers suspend Web Audio, mute media and drop speech.
5. **Out of step.** Every 1.5 s Mado compares each follower's page and route with the leader's; three misses in a row, or a tap that never found its button, flags the screen. Text isn't compared: responsive layouts legitimately say different things.
6. **Resync.** Reload every screen at the leader's URL with a new shared seed.

## Device simulation (agent)

Chrome's own emulation overrides (safe areas, posture, touch) work inside frames but apply to the whole Mado window at once, and viewport segments don't reach frames at all, so the agent simulates per screen instead:

- **Stylesheets.** It walks every readable stylesheet (re-walking when `<style>`/`<link>` elements are added), rewrites `@media` conditions on `device-posture`, `*-viewport-segments`, `pointer`/`any-pointer` and `hover`/`any-hover` to always-true or always-false queries, and replaces `env(safe-area-inset-*)` and `env(viewport-segment-*)` with pixel values. Originals are kept, so every device change re-applies from scratch.
- **Scripts.** `matchMedia` answers those features for this screen and fires `change`; `navigator.devicePosture` and `visualViewport.segments` are provided per screen.
- **Limits.** Cross-origin stylesheets can't be read, and taps are still mouse/pointer events.

## Layout checks (agent)

After the page has been still for half a second (and after scrolls, resizes and device changes) the agent measures: document scroll width against the viewport, `scrollWidth`/`scrollHeight` against client size on clipping text elements, interactive elements' boxes against the viewport, the safe-area bands, the Dynamic Island and the Duo crease, `elementFromPoint` at each control's center (ignoring fixed and sticky layers, which cover on purpose), font sizes and image load state. Things on the fold are grouped by the outermost panel that crosses it. Results go to Mado as `issues` with boxes in viewport points; Mado draws them in a layer above each screen.

## Agent protocol

All messages are `{ mado: 1, type, ... }`. Mado only accepts messages from its own frames; the agent only talks to a Mado parent (github.io/mado, mado.brwilliams.dev, any localhost).

| Direction | type | Payload | Effect |
|---|---|---|---|
| agent → Mado | `ready` | url, title, seed | Frame is live; Mado replies with `mirror`, `role` and `device` |
| agent → Mado | `lead` | | A real tap here: make this screen the leader |
| agent → Mado | `input` | ev | A leader event to relay |
| agent → Mado | `missed` | kind, text | A replayed tap couldn't find its button |
| agent → Mado | `fingerprint` | id, fp | Page and route (plus a text hash) for the out-of-step check |
| agent → Mado | `route`, `title`, `scroll`, `error` | | Address bar, Mac title, scroll sync, error counts |
| Mado → agent | `role` | leader, follower or idle | Record, replay, or neither |
| Mado → agent | `mirror` | on | Mirror on or off |
| Mado → agent | `replay` | ev | Queue and replay a leader event |
| Mado → agent | `device` | id, kind, screen, w, h, dpr, orientation, safe | CSS variables and `data-mado-*` attributes |
| Mado → agent | `checks` | on | Layout checks on or off |
| agent → Mado | `issues` | list of {rule, sev, msg, what, box} | Outlines and lists |
| Mado → agent | `navigate`, `scroll`, `reload`, `fingerprint` | | |

## Known limits of frames

- Same browser engine as the Mac. The agent fakes the user agent, platform and touch points, but not `(hover)`/`(pointer)` media queries or real touch events.
- `env(safe-area-inset-*)` is always 0 in a frame; the agent offers `--mado-safe-*` variables if an app ever wants them.
- Storage inside a frame is partitioned under Mado's site, so progress and sign-ins there are separate from the real app.
- Without the extension, pages that forbid framing (`X-Frame-Options`, `frame-ancestors`) won't load; the extension strips those headers for Mado's frames only.
- Okane's live site sits behind Cloudflare Access, whose sign-in cookie isn't sent in a cross-site frame. Use Local, or add an Access bypass for a demo-mode preview host.

## Roadmap

Ground rule: Mado never needs changes in the apps it previews. Everything comes from Mado and its extension.

| Version | What |
|---|---|
| v0.1 | Viewer: device shelf, One and Many, Family check, Duo both screens, Mac resizing, safe areas, Real size, dev-server and deploy watching. |
| **v0.2** | **Mirror**: the Chrome extension, leader and followers, same random numbers, ordered replays that wait for the button, silent followers, out-of-step flags and Resync. Phone and iPad identity, errors per device, frame-blocked pages load. |
| **v0.3** | **Fold lab** for the iPhone Duo: one live copy of the app on a Duo you can fold and unfold with a hinge slider or a Fold button. Flat open shows the inner screen; part-folded (book pose) gives the app the `folded` posture and two viewport segments split at the crease; closed moves the same running app to the 382-wide outer screen with its control strip, the way the real phone adapts in place. The motion is a 3D fold of a frozen frame, then the live app at the new size. Posture and segments are simulated per screen by the agent (see Device simulation), with no debugger banner. Fold checks join v0.3 Checks: content straddling the crease in book pose, controls under the outer screen's strip. |
| **v0.3** | **Checks**: automatic flags drawn on each screen after every page change: sideways scrolling, clipped or cut-off text, overlapping buttons, tap targets under 44 points, tappable things under the Dynamic Island or home bar, text or buttons on the Duo fold, tiny text, broken images. A per-device issue list. |
| v0.4 | **Review**: screenshots of every screen (the extension can capture Mado's own window), plus a "Review this screen" button that sends them to Claude for notes pinned to each screen. API key held by a small Worker, never in the browser. |
| v0.5 | **Polish**: the shoji and tatami design pass (see `brand/README.md`) with generated art, onboarding, empty states, accessibility pass, Duo sizes confirmed on a real phone. |
| v1.0 | Launch on mado.brwilliams.dev, in the Dock, README showcase, extension packaged. |
| Later | QA agent on the Mac mini that walks each app's main flows on every device after a release and files what it finds. |
