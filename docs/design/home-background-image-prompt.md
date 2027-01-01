# Homepage background: image-generation prompt

Concept: the brand is MAVi, a Persian fashion store with a Mediterranean azure
palette (azure `#0082CA` and `#0091DF`, crisp white surfaces `#FAFCFE`, deep
navy `#0B192C` for text). The background image is meant to sit behind the home
page at low opacity, so it must be high-key, pale, low-contrast and calm in the
center, with all visual weight in the corners.

The scene is a tailor's atelier viewed from above: azure silk, white pattern
paper with chalk tailoring marks, a measuring tape and a thread spool on a
white table. It reads as fashion and craft without any literal product shot,
so it will not fight the hero banner or the product cards.

## Master prompt

Copy everything inside the block as one prompt.

```text
High-key editorial still-life photograph, shot straight down on a seamless matte off-white drafting table (#FAFCFE). A long sweep of lightweight azure-blue silk, Mediterranean blue (#0082CA to #0091DF), enters from the upper-right corner and drapes diagonally toward the lower-left in soft translucent folds. Beside and partly under the fabric lie crisp white tailoring pattern sheets with faint tailor's chalk outlines: a bodice front, a sleeve piece, a dart, grain lines and a few small notch marks. A slim azure measuring tape curls along the bottom edge. A white thread spool with navy thread and two pearl-headed pins rest near the fabric. The center and left two-thirds of the frame stay empty pale negative space. Soft diffused window daylight from the upper left, long delicate shadows, fine textile texture, photorealistic, airy, calm, premium, minimalist. Strict palette: crisp white and azure blue with a hint of deep navy (#0B192C); no other hues. No people, no text, no lettering, no numbers, no logos, no watermark. Wide landscape composition, 16:9, bright and pale with low contrast, suitable as a low-opacity page background behind white UI.
```

## Model parameters

- **Midjourney:** append `--ar 16:9 --style raw --no text, letters, logo, watermark, people` plus your model version flag.
- **Flux / Stable Diffusion / GPT-image:** use the master prompt as-is and add the negative prompt below where the tool supports one.
- **Negative prompt:** `text, letters, numbers, logo, watermark, signature, people, faces, hands, purple, violet, magenta, neon, dark background, heavy shadows, harsh contrast, busy center, clutter, lowres, blurry, jpeg artifacts`.

## Output and usage notes

- Export at 2560x1440 or larger (3840x2160 preferred), WebP or high-quality JPEG.
- Because the image is pale and low-contrast by design, setting it to `opacity` between 0.06 and 0.12 under the content is usually enough; tune visually against `#FAFCFE`.
- Keep the center calm; if a generation puts the fabric or tape across the middle, regenerate or ask for "negative space in the center and left".
