# Where the assets came from

Sources (`*.png`, `*.glb`) are not in git; the prompts and scripts are.

**Marble hand.** The sculpt made for `site/surface` (`art/surface/hand.glb`); it suits the marble as it is.

1. `1_bake.py` bakes its normals again onto the shipped low mesh, without the cracks, pits and plaster tooth: `nrm.webp`.
2. `2_weights.py` relaxes the bone weights and writes `hand.bin` and `far.bin` again. `misc.webp` (occlusion, cavity, thickness) is the `surface` one, unchanged.

**Chrome hand.** Its own sculpt, so the two hands are not twins: slender, smooth, nothing a mirror would catch on. Generated with Higgsfield.

- `hand_back.png` from `hand.txt` (GPT Image 2.6), then `hand_palm.png` from `hand_palm.txt` with the first as reference.
- `hand.glb` from both views (Multi-Image to 3D, untextured, 300k faces).
- `4_hand.py` brings it into the rig's space (`frame.json`), places the joints (`python 4_hand.py joints out.png` draws them), extends the forearm, and writes `chrome.bin`, `chrome_far.bin` and `site/architect/chrome.json`: smooth 16-bit normals, per-vertex occlusion, bone weights. No textures.

**Studio.** What the chrome reflects. `studio.png` from `studio.txt` (GPT Image 2.6, one take); `3_studio.py` closes its seam and writes `studio.webp`.

**Sheet.** The cyanotype the second room is printed on. `sheet.png` from `sheet.txt` (GPT Image 2.6, one take); `5_sheet.py` trims it and writes `sheet.webp` and, for small screens, `sheet-s.webp`.

Scripts need `numpy scipy pillow trimesh fast_simplification embreex` and write straight into `site/public/architect/`.
