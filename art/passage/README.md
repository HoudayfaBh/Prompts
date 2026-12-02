# PASSAGE art

- `gen.sh name aspect resolution [background] [references]` makes one plate with GPT Image 2.6 (high), prompt = `style.txt` + `name.txt`. The hall, engine and traveller came first; every other plate was made with the hall (and the engine, for the train) as a style reference, so the series prints alike. About 40 credits in all; `far_v1.png` had a train in it and was redone.
- `pack.py` keys the compartment window (chroma green to alpha, spill removed), trims the cut-outs, cross-fades the ends of the panoramas so they wrap, and writes WebP in two sizes to `site/public/passage/img`. Needs numpy, scipy and Pillow.
- `sound/gen.sh` makes sound effects with Mirelo (2.5 credits per 10 s); `sound/pack.sh` turns the beds into seamless loops and brings the one-shots up to level, into `site/public/passage/sound`.

Measured on the plates: the small engine's headlamp in the hall is at (0.5, 0.776); the compartment window is (0.2625, 0.1986)–(0.737, 0.6625); the viaduct deck follows v = 0.394 − 0.293 (u − 0.5)²; the sun over the viaduct is at (0.494, 0.333); the sea at the arrival runs from v 0.752 to 0.82 left of u 0.335.

The quay (added later): `harbour`, `liner` and `crowd` plates, same style reference; the liner's rail is at v 0.60 (bow), 0.557 (midships) and 0.645 (stern), the harbour's sun at (0.275, 0.556) on a horizon at v 0.618. Sounds `horn` and `quay`.
