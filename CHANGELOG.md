# Changelog

## v1.5.0 · 2026-12-04 · Measure and calibrate

- A new measure page for real devices (mado.brwilliams.dev/measure.html). It pins a live readout in the middle: page size, visual viewport, svh / lvh / dvh, screen size and scale, safe areas, standalone, orientation and status bar style. Rulers run along all four edges with a tick every 10 points, and a long scroll lets Safari shrink its toolbar.
- The page keeps every different reading on the device, so you can rotate, scroll and open it different ways, then tap Copy for Mado once.
- Three versions to add to the Home Screen, one for each status bar style: Measure (default), Measure B (black) and Measure T (black-translucent). Each installs as its own app.
- Settings > Devices has Real measurements and Paste a measurement. Pasted readings set the page size and safe areas for that screen size, way of opening and orientation. For Safari, Mado keeps the reading with the toolbar at rest.
- Every phone and iPad says how sure Mado is: "Measured" next to the size when a real reading covers that way of opening and orientation, and the same line, with the date, in the how-it's-opened menu. Everything else says "From specs". Built in: your iPhone 17 Pro in portrait, measured Dec 4.

## v1.4.0 · 2026-12-04 · True to the phone

Measured against your real iPhone 17 Pro (iOS 27.2) and Mac on Dec 4.

- Phones and iPads now open your app the way the real device does. Each screen's caption has a new button for how it's opened: Safari tab, Home Screen app, or Home Screen app with a translucent status bar.
  - Safari tab: the page sits between the status bar and Safari's toolbar (402 × 714 on the 17 Pro), with the back button, address and tabs drawn at the bottom.
  - Home Screen app: the page starts below the status bar (402 × 812), and the status bar is a flat strip of the app's theme color.
  - Translucent: the page runs under the status bar and stops 62 points short of the bottom, like the real phone. The strip below shows the theme color, and the status line says so.
- Automatic picks the right one from the app's own tags (apple-mobile-web-app-status-bar-style, capable, and the manifest). StoryTime and Kaimon open as Home Screen apps, Kai Breakout as translucent. "Three ways to open" in Sets shows one phone all three ways.
- The app sees the same thing as on the phone: navigator.standalone and (display-mode: standalone) are true for Home Screen apps and false in Safari, and safe areas match each way of opening.
- Checks only count the Dynamic Island where it's over the page, so a Home Screen app is no longer warned about the island.
- The Dynamic Island, corner and status bar match the real 17 Pro: island 14 down and 125 × 36, corner radius 62, time and icons centered 32 down.
- Mac windows have Chrome's real bars: tab strip, toolbar and bookmarks bar (121 points), drawn in the window. Window sizes has a new choice: Chrome tab with bookmarks bar (the default), Chrome tab, installed app, or Chrome full screen. A maximized MacBook Pro 14 window is now 1512 × 746 and reaches the Dock, which is 78 tall. The Studio Display's menu bar is 30.
- Mado extension 0.6.0: reports how the app asks to be opened, pins standalone and display-mode, and says iOS 27.2. To update, replace the extension's files and choose Show > Reload the Mado extension.

## v1.3.0 · 2026-12-02 · App icons and closable cards

- Mado picks up each app's own icon. With the extension (version 0.5.0), it reads the icon the app declares and uses it for any app that doesn't have one yet. That covers Apps Script apps like Mia, as long as the script sets a favicon.
- Settings > Apps has Upload an icon, so any image works: it's cropped to a square and kept in this browser. It also has Use the app's own icon and Remove.
- The "Google won't open in a frame" and sign-in cards now have a close button. Choosing Open in a window or Install the extension also puts the card away. If you've just installed the extension, the card tells you to reload Mado (⌘R).
- Mado extension 0.5.0: reports the app's icon, and links to mado.brwilliams.dev. To update, replace the extension's files and choose Show > Reload the Mado extension.

## v1.2.0 · 2026-12-02 · Work apps stay private

- New switch in Settings > Apps: "Work app, keep private". Screenshots of an app marked this way stay on this computer. Review with Claude is turned off for them, and the tray says so next to each batch.
- The switch is remembered for each batch you take, so turning it off later doesn't open up old screenshots.

## v1.1.1 · 2026-12-02 · Clearer help for Google apps

- When a Google page (like an Apps Script web app) can't load because this Chrome profile doesn't have the Mado extension, Mado now shows a card that stays put. It explains why the screen says "refused to connect", with Install the extension and Open in a window. Before, it was a note that faded away.
- Google account links now handle the older Apps Script form (script.google.com/a/aurora.tech/macros/s/...) as well.

## v1.1.0 · 2026-12-02 · Apps behind a sign-in

- Each app can have a Google account (Settings > Apps > Google account). Mado then opens it as that account, even when your Chrome profile is signed in to several. Apps Script web apps get your company's address form (script.google.com/a/macros/aurora.tech/...), which goes straight to Aurora's sign-in. Other Google pages get the account added to the address.
- When a screen lands on a sign-in page (Google, Okta, Microsoft, Apple and similar), Mado shows one card. It opens a small Chrome window so you can sign in, then reloads every screen once you close it. The account you type there is saved with the app for next time.
- If a Google page won't load because the Mado extension isn't installed in this Chrome profile, Mado now tells you so instead of showing "refused to connect."
- Mado no longer sends the other screens to a sign-in page when one screen gets there.

## v1.0.0 · 2026-12-01 · Mado 1.0, at mado.brwilliams.dev

- Mado has its own address now: mado.brwilliams.dev. The old brwilliams88.github.io/mado link forwards there. Since Mado no longer shares an address with your apps, Chrome can't confuse the two, which is what made the Dock app open as StoryTime. Remove the old Mado from the Dock and install it again from the new address.
- An app inside a screen can no longer steer Mado's own window, even if it tries.
- Settings has a Devices tab. The shelf keeps its owners (your iPhone, Kai's iPad, Aya's Duo, the Mac), and you can say which model each one is, from iPhone SE to iPhone 18 Pro Max, every current iPad, MacBook Air and Pro, iMac and Studio Display, or give it any custom size. You can also rename owners, switch the textures off, and go back to the family's devices in one click.
- The shelf just says iPhone and iPad, without a model year.
- New art made with ChatGPT image generation: real tatami, paper and wood textures (still too faint to notice unless you look), ink drawings on the welcome cards, the server-down card and the empty room, and a room picture for the README and link previews.
- A new app icon, picked from two rounds of ChatGPT concepts and redrawn as a vector: a round window with a thick wooden rim, looking into a lit tatami room.

## v0.5.0 · 2026-12-01 · Yoi: the room at evening

- A new look, built from the Yoi design direction. The title bar and the shelf are now a dark wooden frame with a lit hinoki edge, so the stage reads as a window opening onto a dim tatami room. The shelf is docked full width along the bottom, like a sill.
- Every device sits in a flat neutral pool, so the room never tints an app's colors. Gold now only means lit: the leader, what's chosen, the main button.
- Mirror's leader gets a thin gold ring with a gap around the bezel, and its pool brightens slightly (no glow). Its caption gains a gold dot and the word Leader, so you can tell without color.
- Checks outlines and review marks have dark keylines so they stay visible on any app, with numbered badges on their corners.
- Segmented controls are grooves with a panel that slides to your choice. Menus wipe open like a sliding door and sit just below the title bar or just above the shelf. Sheets slide in from the right. Toasts and the update notice are slips of lit paper.
- The screenshot tray fills the window, with flat neutral wells around each shot. Review findings read more easily.
- When a screen is loading or your dev server is down, the screen closes like a shoji. When the server is down, one card says so, with Reload and Switch to Live.
- New icons drawn like joinery (thin, square-cut lines), including a carpenter's square for Checks and corner brackets for Fit. There's a new app icon and favicon: a round window into a lit room.
- The wordmark and titles use Shippori Mincho (a 9 KB subset). The rest stays the system font, with steady numbers.
- A first-run welcome of three cards, shown once.
- Subtle tatami, paper and wood textures that you can't see unless you look for them. They switch off with Increase Contrast.

## v0.4.4 · 2026-12-01 · The fold, rebuilt to the new design spec

- The Duo fold now follows the v0.5 design spec: the left half swings toward you and carries the cover screen on its back, the right half stays put, and everything is driven by one hinge angle. Closing takes 0.9 seconds: the phone lifts toward you, swings, shuts with a small click, slides to the middle and wakes the cover. Opening takes 0.8: the magnets let go slowly, it flies open and lands flat, and the inner screen wakes as it lands.
- Click Fold or Unfold again mid-fold and it reverses from wherever it is.
- Crisper: only position and opacity animate, with no blur or filters on anything moving, and the phone is 3.2% of its width thick with a hair of air between the halves when shut. The inner display is matte, the cover is glossy with one band of light crossing it, and the hinge cover is matte.
- The phone glides to the size and place Mado shows next while it moves, so a tall portrait Duo never spills off the stage.
- Fold lab: the angle glyph by the slider is now a small 3D copy of the phone that turns as you drag, and the flat preview's shading uses the same light as the 3D fold. With reduced motion on, folding is a quick crossfade.

## v0.4.3 · 2026-12-01 · The Duo folds like the real phone

- Fold and Unfold in the Fold lab now play a 3D fold of the iPhone Duo: two halves with real thickness, titanium edges and rounded corners, a crisp picture of the live screen split across them, light and a sheen moving over the glass as the half swings toward you, and a slight camera tilt so you feel the depth.
- Closing: the inner screen switches off in the last few degrees, the cover glows awake as it shuts, and the phone settles exactly where the live cover app then fades up. Opening plays it backwards: the cover sleeps, the phone opens, and the inner screen comes on part way.
- Held in portrait, the inner screen folds top over bottom like the real hinge, and the shut phone turns upright before the cover wakes.
- The phone is always drawn at the size Mado shows next, so nothing jumps at the end. Reduced motion skips straight to the result.

## v0.4.2 · 2026-11-30 · Real computers and update notices

- The Mac window now sits on a MacBook Pro 14 (menu bar with the notch, Dock, keyboard) when it fits on that screen, and on a Studio Display with its stand for bigger windows. Both are drawn to scale.
- Laptop keyboards come toward you and spread outward as they fade, and they're shorter, so the screen stays the subject. The Chromebook got the same keyboard.
- Mado tells you when a newer version is live: a bar with what changed, What's new and Reload. Show > Check for a new Mado, Reload Mado and What's new are there any time.
- Deploys retry once when GitHub Pages hiccups, so an update can't silently fail to go out.

## v0.4.1 · 2026-11-30 · A real school Chromebook

- The School Chromebook is drawn as the laptop it is, to scale at 135 pixels per inch: an 11.6-inch lid with a camera, the 1366 × 768 display with ChromeOS's shelf, a Chrome window with a tab and address bar, and the keyboard tilting toward you and fading out.
- The page still gets what a real one gives it: 1366 × 650 when Chrome is maximized. Window sizes stop there, with presets for maximized, snapped to half and a small window; a smaller window sits on the desktop like it would on the Chromebook.
- Resize handles sit on the Chrome window, and the breakpoint ruler lines up with it.

## v0.4.0 · 2026-11-30 · Screenshots and Claude reviews

- Review with Claude: in the screenshot tray, each set of shots has a Review button and an optional "what to focus on" box. Claude (Sonnet 5.5) looks at every screen together, with Mado's own layout checks, and answers with a short summary and up to 12 findings ranked Fix, Consider and Polish. Each finding is numbered and boxed on its screenshot; hovering a finding lights up its box. Copy for Claude Code turns the findings into a task you can paste into a coding session.
- Reviews run through mado-review, a small Cloudflare Worker behind Cloudflare Access (Blair's Cloudflare account only, signed in for a week at a time). The Anthropic key lives there, never in the browser. It caps reviews at 100 a day and Mado shows what each review cost, plus the day's and month's totals. A typical review of five screens costs 3 to 4 cents.
- Screenshots: Shoot on the shelf (or `P`) photographs every screen in view. A tray shows them three ways: Screen (just the app, square corners, no notch or home bar, like a screenshot taken on the device), With frame (inside the device, transparent corners) and Together (every device on the stage backdrop). Copy or save each one, or Save all. Files are named by app, device, orientation and time. Needs extension 0.3.0.

## v0.3.0 · 2026-11-29 · Fold lab and layout checks

- Fold lab for the iPhone Duo: one running copy of the app on a Duo you can fold with a hinge slider or Fold and Unfold (`[` and `]`). Flat open, half-folded like a book (the app sees `folded` and two viewport segments), and closed on the outer screen, with a 3D fold animation from a snapshot of the screen.
- Layout checks: numbered outlines and a list per device for sideways scrolling, cut-off text, controls off screen or covered, small tap targets, things under the Dynamic Island or home bar, things across the Duo's fold, tiny text and broken images. Checks button with a count, `C` to toggle, notes on or off.
- Device simulation per screen: real safe-area insets (apps now clear the Dynamic Island like on the phone), touch-style pointer and hover, posture and viewport segments.
- Extension 0.3.0 adds a background worker for screenshots. Mado tells you when your extension is older than it expects.
- Fixes: a link with `src=` now clears a pasted URL; fold controls no longer slip under the shelf.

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
