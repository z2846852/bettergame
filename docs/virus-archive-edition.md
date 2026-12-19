# Virus Archive Edition: offline art and tactical briefings

## Art in actual play

- 25 full-height illustrated environments, five different sites per chapter.
  Starfall Relay uses orbital ribs and docks; Helio Foundry uses hot industrial
  forms; Prism Rift uses cut crystal and interference lines; Verdant Abyss uses
  fronds and tide pools; Eventide Engine uses collapsing magnet rings.
- The authored sequence uses level modulo 25 and the same chapter palette as
  the simulation. Artwork never controls encounters, aim, hitboxes, or saves.
- 8 regular enemies have their own silhouette and internal glyph, not a tint
  alone. The eight bosses have two readable skins keyed to real combat phase.
- Combat and hazard marks have priority. Center and ship lane are deliberately
  dark. Old sky and SVG skins remain available under the light-art preference,
  or on missing/damaged art. The cover and illustration views are lighter.
- On a worker, the renderer samples the live arena to half its original
  dimensions (one current opaque surface, about 11.8 MiB ARGB decoded). Fast
  navigation coalesces pending requests. No scene cache grows with stage count.
  Sprites decode once at half dimensions. Reduced motion stops sky parallax.

## Optional tactical film library

Each of the five sector tours links original environments with original motion.
Eight boss animations make the shapes and counterplay legible: dash lane,
shield expiry, spawned minions, four-shot spread, growing ring, inward pull,
regeneration, and cross fire. They are illustrative, not combat captures or
exact timing instruction. The game has not added extra animations to common
menus or blocked progression behind movies. Clips use AVC 1080 x 1800 at 24
fps, streaming-friendly atom order, no audio, and no URLs or streaming.
Playback is manual. One decoder is held, and the surface and decoder are
released on window close or background. Text tips remain when media fails.

## Reproduce

From repository root, using Python 3.10+ and Pillow 10+ with WEBP, NumPy, and
ffmpeg with libx264:

    python scripts/make_virus_archive_art.py --jobs 3
    python scripts/make_virus_archive_briefings.py --jobs 4

The separate manifests describe the logical files and actual byte sizes.
Every file has a reachable purpose: a specific arena, a selection cover,
a sprite state, or an optional preview. Derivatives already serve distinct
render sizes; no raw source image duplicates or decorative size padding are
shipped. Assets are original code-rendered artwork under repository terms;
font usage in film is ordinary rendered text, with no bundled font files.
