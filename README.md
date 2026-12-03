<p align="center"><img src="docs/readme/room.webp" alt="A round window in a dark wall, looking into a lit tatami room where a phone, a tablet and a laptop glow like lamps"></p>

<p align="center"><img src="icons/icon-mac-512.png" width="128" alt="Mado icon: a round window in a dark wall, looking into a lit tatami room, with one upright bar and one crossbar"></p>

<h1 align="center">Mado</h1>
<p align="center"><b>See your app on every screen at once.</b><br>窓 (mado) means window.<br><a href="https://mado.brwilliams.dev">mado.brwilliams.dev</a></p>

![Family check: iPhone 17 Pro, iPad mini both ways, iPhone Duo folded and open, and a Mac window, all running Kaimon Multiply](docs/readme/family-check.webp)

Mado is a small tool that lives in the Mac Dock and loads any of my apps inside real device sizes: my iPhone 17 Pro, Kai's iPad mini, Aya's iPhone Duo (both screens) and a resizable Mac window. One screen at a time, or all of them side by side.

## What it does

- **Device shelf.** Buttons drawn like the devices they stand for. Click one to see it. In **One** mode a single frame morphs between devices, so the app re-lays itself out live, like rotating a real phone. In **Many** mode every chosen device runs side by side.
- **Family check.** One click shows the standard pass before shipping a UI change: my phone, Kai's iPad in portrait and landscape, Aya's Duo folded and open, and the Mac.
- **iPhone Duo, both screens.** The cover screen and the inner screen together, with the fold crease drawn where it really is, so a card sitting on the crease is easy to spot.
- **Live, Preview, Local.** Each app has three addresses. The header shows which app, where it's loading from (color coded) and the device size.
- **Mac window you can drag.** Resize by the edge or corner and watch the size; a ruler above the window lights up the app's breakpoint band. Presets for MacBook and Studio Display sizes, or "just under each breakpoint."
- **Safe areas and the Dynamic Island**, drawn over each screen, plus a status bar and home indicator, so you can see what the notch covers.
- **Real size.** Shows each device at its physical size on your Mac's screen, for checking tap targets.
- **Apps behind a sign-in.** Give an app a Google account in Settings (say your work account) and Mado opens it as that account. If a screen lands on a sign-in page (Google, Okta and the like), one card offers a small Chrome window to sign in once, then every screen reloads signed in.
- **Work apps stay private.** Mark an app "Work app, keep private" and its screenshots never leave your computer: Review with Claude is off for them.
- **Your devices, any model.** Settings > Devices keeps the family's owners on the shelf but lets you say which model each one is (iPhone SE to iPhone 18 Pro Max, every current iPad, MacBooks, iMac, Studio Display) or give it any custom size.
- **Dev server down?** Every screen closes like a shoji and one card says which server isn't answering, with Reload and Switch to Live. Mado keeps checking and opens the window as soon as it's up.
- **New version shipped?** Mado watches the live app's version file (like `sw.js`) and reloads every screen when it changes.
- **Pop out** any device into its own browser window at exactly that size, for apps that refuse to load in a frame.
- **Links that reopen the view.** The address bar holds the app, source, path and devices, so a copied link brings back the same layout.

![iPhone Duo folded and open](docs/readme/duo.webp)

## Mirror: one game, every screen

With the [Mado extension](extension/) installed, turn on **Mirror** and play on any screen. The others follow tap for tap, so you QA one run of the app on every device at once. Your apps don't change at all: the extension brings Mado's agent into each screen from outside.

- **Whichever screen you touch leads.** Tap a different screen and it takes over; a gold ring shows the leader.
- **Same random numbers everywhere.** Each screen gets the same seed, matched by where in the code the number is asked for, so a wide layout drawing extra sparkles can't change the questions. Kaimon deals the same wild Kaimon and the same card on every screen.
- **Taps land on the same button**, not the same spot, so different layouts don't matter. A following screen waits until that button is on screen, uncovered and ready, then taps, in order.
- **Followers are silent.** Only the leader plays sound.
- **Out of step?** If a screen ends up on a different page, or a tap can't find its button, the screen gets a red ring and an **Out of step: Resync** button. Resync restarts every screen together at the leader's page with a fresh shared seed. Saved progress carries over; a half-finished question starts over.

Tested on Kaimon Multiply: a full practice round, answering from the iPad, the Duo and the phone in turn, stayed in step on all three screens through to "Amazing round."

The extension also:
- **Makes phones and iPads look real to the app.** Apps see an iPhone, iPad or Pixel user agent and touch points, so device-specific screens (like Kaimon's "Put Kaimon on your iPhone" card) show up as they would on the device.
- **Shows errors under each device.** JavaScript errors and `console.error` show as a red count under the screen that threw them.
- **Lets frame-blocked pages load** inside Mado's screens.
- **Gives the app device details**, if you ever want them: `--mado-safe-top` and friends as CSS variables (iframes can't fake `env(safe-area-inset-*)`), and `data-mado-device`, `data-mado-screen` and `data-mado-orientation` on `<html>`. Nothing needs them.

Without the extension Mado is still a full viewer; the Mirror button walks you through installing it.

## Fold lab: the iPhone Duo, folding

Pick **Fold lab** under the Duo. One running copy of the app sits on a Duo you can fold: drag the hinge, or press **Fold** and **Unfold** (`[` and `]`).

- **Flat open:** the inner screen, 951 × 669. The app sees the `continuous` posture.
- **Half-folded like a book:** the app sees `folded`, `(device-posture: folded)` matches, and the screen splits into two viewport segments at the crease (`(horizontal-viewport-segments: 2)`, `env(viewport-segment-*)`, `visualViewport.segments`). The far half is shaded at the hinge angle.
- **Closed:** the same app, still running, moves to the 382-wide outer screen with its system-controls column, the way the real phone adapts in place.

The fold itself is a 3D flip of a snapshot of the screen, then the live app at its new size, so you see exactly what survives the fold.

![Fold lab: Kaimon half-folded at 120 degrees, with its install card flagged for sitting across the fold](docs/readme/fold-lab.webp)

## Layout checks

With the extension, Mado measures every screen after it settles and outlines what it finds, numbered, with a list per device (the **Checks** button, or `C` to turn them off). No AI involved: these are measurements, so they're instant and free.

- The page scrolling sideways, and what's too wide
- Text cut off (or shortened with "…", as a note)
- Controls running off the screen or covered by something else
- Tap targets smaller than 44 × 44 points
- Controls under the Dynamic Island, status bar or home bar
- Text or controls across the Duo's fold (a problem when half-folded, a note when flat)
- Text smaller than 11 points on a phone, and images that didn't load

Red outlines are problems; dashed blue outlines are notes (turn notes off in the Checks list).

![Layout checks on a page with planted problems: numbered outlines on each device and the list of what was found](docs/readme/checks.webp)

## Device simulation

Inside each screen the extension rewrites what the app's own CSS and scripts see, per device, so a phone and an iPad side by side each get their own answers:

- `env(safe-area-inset-*)` gets the device's real insets (when the app uses `viewport-fit=cover`), so apps move out from under the Dynamic Island the way they do on the phone
- `(pointer: coarse)`, `(hover: none)` and touch points for phones and tablets
- Device posture and viewport segments for the Duo's Fold lab
- An iPhone, iPad or Pixel user agent

## Keyboard

`1`–`4` devices · `M` One or Many · `T` Mirror on or off · `C` checks on or off · `[` `]` fold and unfold the Duo · `R` rotate · `D` Duo folded, open, both or Fold lab · `F` fit · `0` 100% · `S` safe areas · `⌘R` reload every screen · `⌘L` address · `⌘K` switch app · `⌥`-click to add a second copy of a device · `?` all shortcuts

## Install it in the Dock

1. Open Mado in Chrome.
2. Click the install icon at the right end of the address bar (or the ⋮ menu, then **Cast, save, and share**, then **Install page as app**).
3. It opens in its own window with the Mado icon in the Dock. The title bar becomes Mado's toolbar.

Safari works too: **File > Add to Dock**.

The first time Mado (on github.io) loads something from `localhost`, Chrome asks whether it may reach devices on your local network. Choose **Allow**, or Local previews stay blank.

## Measure a real device

Device sizes come from Apple's specs. The iPhone Duo uses WebKit's published Safari viewports: 382 × 678 folded (iOS keeps an 84-point system-controls column on the right that pages can't draw into, drawn in Mado) and 951 × 669 open. Home Screen apps may differ slightly, so check on Aya's phone: open `measure.html` (More > Measure a real device), rotate it, and compare. Edit `js/devices.js` if anything differs.

## What a frame can't fake

A preview frame is the same browser as the Mac. With the extension, apps see the device's user agent, touch points, safe areas, pointer and hover, but taps arrive as pointer and mouse events rather than touch events, and stylesheets loaded from another site can't be adjusted. Layout, media queries for size and orientation, and everything Mirror does match the device. For the rest, test on the real phone.

Without the extension, sites that send `X-Frame-Options` or `frame-ancestors` can't load in a frame; Pop out opens them at the right size instead. Each screen's storage is shared with the other screens but kept apart from your normal browsing, so progress and sign-ins inside Mado are separate from the real app.

## How it's built

A static web app with no build step: HTML, CSS and plain JavaScript modules, installable as a PWA, hosted on GitHub Pages for $0. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

```
index.html          the app
css/app.css         all styles
js/app.js           stage, shelf, menus, Mirror host, deploy watcher
js/devices.js       device catalog and sets (edit sizes here)
js/apps.js          the starting app list
js/state.js         saved state and shareable links
js/editor.js        the Apps sheet
extension/          the Mado Chrome extension (agent.js, frame rule, manifest)
measure.html        reads a real device's size and safe areas
brand/              icon source (SVG)
```

Run it locally: `python3 -m http.server 4545`, then open http://localhost:4545.

## Brand

Yoi (宵, early evening): you stand on the dark side of a wall and look through a window into a low-lit tatami room. The frame is wood in shadow with a lit hinoki edge, the mat is nearly neutral, and every device sits in a flat neutral pool (ma) so an app's own colors read true. The screens are the brightest things in the room, and gold means lit: the leader, the current selection, the primary action. Source colors mean something: green is Live, wisteria is Preview, sky blue is Local, and a hollow ring is any URL. Display type is Shippori Mincho (a 9 KB subset); everything else is the system font. The icon is a marumado: a round window in a dark wall, paper light above and tatami below, split by one upright and one crossbar. Master art: `brand/mado-icon.svg`. Textures are small grayscale tiles generated in code (`textures/`), each kept below a visible threshold, and the room stands without them.
