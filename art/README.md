# Art sources

Reference art generated with ChatGPT image generation for the Yoi design direction. Not shipped in the app.

- `icon-concept.webp`: the concept used to tune the app icon's colors and proportions (`brand/mado-icon.svg`).

The shipped textures in `textures/` were generated the same way, then turned into small grayscale tiles in code:
grayscale, lighting flattened (64 px blur subtracted), outliers clipped, normalized to mean 128 and SD 12 (8 for washi),
made seamless with a half-shift blend, scaled with Lanczos, strength baked in, and checked so each moves its surface by
less than 1.5 L* (1.0 for washi) at the 99th percentile.
