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
| `mado-bridge.js` | Optional script an app includes to talk to Mado over `postMessage`. |
| `measure.html` | Reads a real device's viewport, pixel ratio and safe areas. |
| `sw.js` | Keeps Mado itself working offline. Previews always come from the network. |

## Rendering rules

- **Never rebuild a frame you can keep.** Units are keyed (`solo` in One mode, the view id in Many) and reconciled in place. Rotating, resizing or switching devices in One mode only changes sizes, so the app keeps its state and re-lays out live. Only a change of address reloads frames.
- **Scale lives on the device, not the layout.** Each device is drawn at true size and scaled with `transform`, inside a "slot" box sized to the scaled result so flex layout sees the right footprint.
- **Fit** is a binary search over one shared scale, simulating flex-wrap with each unit's scaled size and its caption width (a caption can be wider than a small phone). It runs twice when captions are first measured.
- **Real size** gives each device its own scale: the Mac's points per inch divided by the device's points per inch (ppi ÷ pixel ratio).
- **Dragging the Mac window** freezes the fit scale and pins the window's top-left corner while the layout re-centers, then refits on release.

## Bridge protocol

All messages are `{ mado: 1, type, ... }`. Mado only accepts messages from its own frames; the bridge only talks to an allowed parent origin (github.io/mado, mado.brwilliams.dev, any localhost, plus `data-origins`).

| Direction | type | Payload | Effect |
|---|---|---|---|
| app → Mado | `ready` | url, title | Marks the frame as bridged, Mado replies with `device` |
| app → Mado | `route` | url, title | Updates the address; with "follow" on, other frames navigate |
| app → Mado | `scroll` | x, y (0–1) | With "scroll together" on, other frames scroll to the same spot |
| app → Mado | `error` | message, where | Red error count under that device |
| app → Mado | `title` | title | Mac window title |
| Mado → app | `device` | id, kind, screen, w, h, dpr, orientation, safe | Sets `--mado-safe-*` variables, `data-mado-*` attributes and fires `mado:device` |
| Mado → app | `navigate` | url | `pushState` + `popstate` for SPAs, hash change for hash routers |
| Mado → app | `scroll` | x, y | Scrolls |
| Mado → app | `reload` | | Reloads in place, keeping the current route |

## Known limits of frames

- Same browser engine and user agent as the Mac; no touch events or coarse pointer. Layout is right; UA sniffing isn't.
- `env(safe-area-inset-*)` is always 0 in a frame; use the bridge variables.
- Storage inside a frame is partitioned under Mado's site, so progress and sign-ins there are separate from the real app.
- Pages that forbid framing (`X-Frame-Options`, `frame-ancestors`) won't load; Pop out opens them at the right size instead.
- Okane's live site sits behind Cloudflare Access, whose sign-in cookie isn't sent in a cross-site frame. Use Local, or add an Access bypass for a demo-mode preview host.

## Roadmap

**v0.2: a local helper on the Mac (later the Mac mini)**
A tiny Node service Mado talks to when it's running:
- Screenshots of every screen at device pixel ratio, with a real mobile user agent and touch, saved straight into a repo's `docs/readme/` (the README showcase step for every app).
- A proxy mode that strips frame-blocking headers and injects the bridge, so any page loads and Duo layouts can be checked on sites I don't control.
- Optional: start the right dev server for an app from Mado.

**Later**
- QR code to open the current address on a real phone on the same Wi-Fi.
- Dark mode and reduced motion toggles per frame (through the bridge).
- Record a screen as a GIF for posts and PRs.
- Okane: a demo-mode preview host Access lets frames load.
