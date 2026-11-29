// Starting app library. Everything here can be edited in Mado (Apps > Edit) and is then kept in
// this browser's storage, so private URLs (like Okane's) never need to live in the repo.
//
// sources: live = the deployed app, preview = a branch or staging build, local = your dev server.
// watch:   a file Mado checks every 30 seconds on the live site; when it changes, every frame reloads.
// breakpoints: the widths (in points) where the app's layout changes; drawn on the Mac ruler.

export const DEFAULT_APPS = [
  {
    id: 'kaimon', name: 'Kaimon Multiply', color: '#CFE8FF', icon: 'icons/app-kaimon.png',
    sources: {
      live: 'https://brwilliams88.github.io/kaimon-multiply/',
      preview: '',
      local: 'http://localhost:8000/',
    },
    watch: 'sw.js', breakpoints: [600, 900, 1200],
  },
  {
    id: 'okane', name: 'Okane', color: '#014420', icon: 'icons/app-okane.png',
    sources: { live: '', preview: '', local: 'http://localhost:8787/' },
    watch: '', breakpoints: [600, 900, 1200],
    note: 'Live Okane sits behind Cloudflare Access, which will not sign in inside a frame. Use Local (wrangler dev) until the Access exception lands.',
  },
  {
    id: 'storytime', name: 'StoryTime', color: '#1B1B3A', icon: 'icons/app-storytime.png',
    sources: { live: 'https://brwilliams88.github.io/StoryTime/', preview: '', local: 'http://localhost:5173/' },
    watch: '', breakpoints: [600, 900, 1200],
  },
  {
    id: 'breakout', name: 'Kai Breakout', color: '#0F1226', icon: 'icons/app-breakout.png',
    sources: { live: 'https://brwilliams88.github.io/Kai-Breakout/', preview: '', local: '' },
    watch: '', breakpoints: [],
  },
  {
    id: 'jobhunter', name: 'Job Hunter', color: '#12140C', icon: 'icons/app-jobhunter.png',
    sources: { live: 'https://brwilliams88.github.io/Job-Hunter/', preview: '', local: '' },
    watch: '', breakpoints: [600, 900],
  },
  {
    id: 'dreamfab', name: 'DreamFab', color: '#6E4BD8', icon: '',
    sources: { live: '', preview: '', local: 'http://localhost:5173/' },
    watch: '', breakpoints: [600, 900, 1200],
  },
];

export const SOURCE_LABELS = { live: 'Live', preview: 'Preview', local: 'Local' };
