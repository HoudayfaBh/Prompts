# Where the assets came from

Sources (`*.png`) are not in git; the prompts (`*.txt`) and scripts are. Everything was generated with Higgsfield (GPT Image 2.6), one take each.

- `h_oil` the master portrait. `h_eng`, `h_marble`, `h_geo` are the same portrait redrawn from it. `3_heads.py` registers them (affine, then optical flow), mirrors them, and writes `head-*.webp`. The halftone is made in the shader from the marble.
- `pop_*` the engraved thoughts, written by `2_textures.py`.
- `c_*`, `r_*`, `a_*`, `t_hand`, `o_basket` the casts of the cave, the river, the arrow, the blank page and the poster. `4_cast.py` trims them, makes the wave strip run for ever, and prints the aspect ratios `cast.ts` needs.

`gen.sh name aspect resolution [reference.png]` generates one. Run the scripts from the repository root (`2_textures.py` from this folder) with `numpy pillow opencv-python-headless`. `v1/` is the first version of the piece, kept locally and out of git.
