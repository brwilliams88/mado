# Changelog

## v0.2.1 · 2026-11-29 · Real iPhone Duo sizes

- iPhone Duo now uses WebKit's published Safari viewports: 382 × 678 folded and 951 × 669 open (was an estimate of 466 × 678 and 890 × 626).
- The outer screen draws iOS's system-controls column on the right, which web pages can't use.
- Per-screen pixel ratio for the Duo in the header.

## v0.2.0 · 2026-11-29 · Mirror

- Mado extension for Chrome: brings Mado's agent into every screen from outside, so apps never change. The old one-line bridge for apps is gone.
- Mirror: whichever screen you tap leads and the others follow tap for tap, typing included. Gold ring and "Leading" on the leader; T toggles Mirror.
- Same random numbers on every screen, matched by where in the code they're used.
- Followers wait until the button they need is on screen and ready, so taps during animations don't get lost; they replay in order, with real click counts.
- Followers stay silent.
- Out of step: a red ring and a Resync button when a screen ends up on another page or a tap can't land. Resync restarts every screen together.
- Apps see an iPhone, iPad or Pixel instead of a Mac (Show > Phone and iPad identity).
- Errors from each screen, and frame-blocked pages load inside Mado.
- Fixes: fit now re-runs when captions change width; long status lines no longer push devices onto a new row.

## v0.1.0 · 2026-11-29 · First light

- Device shelf with iPhone 17 Pro, iPad mini, iPhone Duo (folded, open or both) and a resizable Mac window, plus more devices under More.
- One mode morphs a single frame between devices; Many mode shows every chosen device side by side.
- Device sets: Family check, Every phone, Sideways, Classroom, and your own saved sets.
- Live, Preview and Local addresses per app, color coded, with an editable app list (export and import).
- Safe areas, Dynamic Island, status bar, home indicator and the Duo crease drawn on each screen.
- Fit, Real size (physical size on your Mac's screen), 100%, 75% and 50% zoom.
- Mac window resizing with a live size readout and a breakpoint ruler.
- Dev-server-down screen that loads the app as soon as it starts.
- Reloads every screen when the live app ships a new version.
- mado-bridge.js: navigation and scroll sync, errors under each device, safe-area variables, Duo screen attributes.
- measure.html for reading a real device's size and safe areas.
- Installable to the Mac Dock; shareable links reopen the same view.
