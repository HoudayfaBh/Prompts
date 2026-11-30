# Where the assets came from

Sources (`*.png`) are not in git; the prompts and scripts are. Everything was generated with Higgsfield (GPT Image 2.6), one take each: `ship` first, then `all.sh` with the ship as the style reference. `style.txt` opens every prompt. The compass rose and the lettering are drawn in code.

`process.py` (numpy scipy pillow opencv-python-headless scikit-image) splits each plate into ink, flat colour and the order the ink is cut in, makes the strips repeat, finds the sprites on each sheet, and writes `site/public/cartographia/` and `site/cartographia/sprites.json`.
