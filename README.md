<p align="center"><img src="icons/icon-mac-512.png" width="128" alt="Mado icon: a round shoji window whose lattice splits the light into a phone, a tablet and a laptop"></p>

<h1 align="center">Mado</h1>
<p align="center"><b>See your app on every screen at once.</b><br>窓 (mado) means window.</p>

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
- **Dev server down?** Mado says so on the screen with the command to start it, keeps checking, and loads the app as soon as it's up.
- **New version shipped?** Mado watches the live app's version file (like `sw.js`) and reloads every screen when it changes.
- **Pop out** any device into its own browser window at exactly that size, for apps that refuse to load in a frame.
- **Links that reopen the view.** The address bar holds the app, source, path and devices, so a copied link brings back the same layout.

![iPhone Duo folded and open](docs/readme/duo.webp)

## The bridge (optional, one line)

Add this to an app and Mado can do more with it. It does nothing unless the page is inside Mado.

```html
<script src="https://brwilliams88.github.io/mado/mado-bridge.js" defer></script>
```

- **Screens follow each other.** Tap through on the phone and the iPad and Mac go to the same page.
- **Scroll together** (switch it on under Show).
- **Errors under each device.** JavaScript errors and `console.error` show as a red count under the screen that threw them.
- **Safe areas inside the app.** Iframes can't fake `env(safe-area-inset-*)`, so the bridge sets CSS variables instead:
  ```css
  padding-top: max(env(safe-area-inset-top), var(--mado-safe-top, 0px));
  ```
- **Duo-specific layouts.** `<html data-mado-device="duo" data-mado-screen="inner" data-mado-orientation="landscape">`, plus a `mado:device` event, so a two-pane layout for the open Duo can be built and checked in Mado.

## Keyboard

`1`–`4` devices · `M` One or Many · `R` rotate · `D` Duo folded, open or both · `F` fit · `0` 100% · `S` safe areas · `⌘R` reload every screen · `⌘L` address · `⌘K` switch app · `⌥`-click to add a second copy of a device · `?` all shortcuts

## Install it in the Dock

1. Open Mado in Chrome.
2. Click the install icon at the right end of the address bar (or the ⋮ menu, then **Cast, save, and share**, then **Install page as app**).
3. It opens in its own window with the Mado icon in the Dock. The title bar becomes Mado's toolbar.

Safari works too: **File > Add to Dock**.

The first time Mado (on github.io) loads something from `localhost`, Chrome asks whether it may reach devices on your local network. Choose **Allow**, or Local previews stay blank.

## Measure a real device

Device sizes come from Apple's specs. The iPhone Duo numbers are worked out from its pixel counts, so check them: open `measure.html` on Aya's phone (More > Measure a real device), rotate it, and compare. Edit `js/devices.js` if anything differs.

## What a frame can't fake

A preview frame is the same browser as the Mac, so a few things stay desktop-like: the user agent, touch events and hover. An app that checks the user agent (like Kaimon's "install on your computer" card) still sees a Mac. Layout, media queries, orientation and the bridge features all match the device. For the rest, test on the real phone; the v0.2 helper on the [roadmap](docs/ARCHITECTURE.md#roadmap) closes most of the gap.

Sites that send `X-Frame-Options` or `frame-ancestors` can't load in a frame at all. Pop out works for those.

## How it's built

A static web app with no build step: HTML, CSS and plain JavaScript modules, installable as a PWA, hosted on GitHub Pages for $0. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

```
index.html          the app
css/app.css         all styles
js/app.js           stage, shelf, menus, bridge host, deploy watcher
js/devices.js       device catalog and sets (edit sizes here)
js/apps.js          the starting app list
js/state.js         saved state and shareable links
js/editor.js        the Apps sheet
mado-bridge.js      the optional one-line add-on for apps
measure.html        reads a real device's size and safe areas
brand/              icon source (SVG)
```

Run it locally: `python3 -m http.server 4545`, then open http://localhost:4545.

## Brand

Indigo (ai-iro) for the chrome so every app's own colors read true, and yamabuki gold for whatever is lit. Source colors mean something: green is Live, wisteria is Preview, sky blue is Local. The icon is a marumado, a round shoji window; its lattice splits the light into a phone, a tablet and a laptop. Master art: `brand/mado-icon.svg`.
