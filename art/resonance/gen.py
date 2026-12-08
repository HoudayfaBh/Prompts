# Higgsfield stills for RESONANCE. Black-and-white sources; export.py maps them to the greens.
# Usage: python3 gen.py [names...]
import json, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

here = Path(__file__).parent
BW = ' Black and white monochrome photograph, rich tonal range, fine grain, medium format, no text, no logos.'
JOBS = {
    'hero_shell': ('4:5', 'transparent', 'Fine-art studio photograph of a large spiral conch shell carved and polished from solid malachite stone, the natural concentric banding of the stone following the whorls of the shell, glossy polished surface with soft highlights, the wide flared opening of the shell turned towards the camera at a three-quarter angle, the spire pointing up and to the right, crisp sharp detail, soft directional light from the upper left with sculpted shadows. The complete shell is visible and isolated on a fully transparent background, no ground, no floor shadow, nothing else in frame.'),
    'p_listen': ('21:9', 'opaque', 'Fine-art landscape photograph: a perfectly still mountain lake at dawn, mirror-smooth water, a single set of wide concentric ripple rings spreading from one point slightly left of centre, low mist lying on the far shore, a dark ridge of pines, soft even light, wide panoramic composition.'),
    'p_tune': ('21:9', 'opaque', "Fine-art photograph, wide panoramic close-up: a man's hands tuning the strings of a large concert harp, the fingers of one hand resting on the taut strings while the other hand turns a tuning peg with a small tuning key, many parallel strings crossing the frame, carved wooden harp neck along the top, soft window light, shallow depth of field."),
    'p_move': ('21:9', 'opaque', 'Fine-art photograph: a vast starling murmuration forming one flowing curved shape in the sky above a flat open meadow with a low line of trees on the horizon, thousands of birds moving together as one, soft overcast light, wide panoramic composition.'),
    'w_tea': ('3:2', 'opaque', "Fine-art photograph: a man's hands cradling a handmade ceramic tea bowl filled with frothy whisked tea, a thin curl of steam rising, the cuff of a linen shirt, a dark wooden table, soft side light from a window, close crop seen from above at an angle."),
    'w_rail': ('3:2', 'opaque', 'Fine-art photograph from inside a quiet vintage train carriage: a man in a wool coat sitting at a large window seen from behind his shoulder, rolling hills and a winding river passing outside, soft daylight, faint reflections on the glass.'),
    'w_fern': ('3:2', 'opaque', 'Fine-art macro photograph of a single fern frond unfurling into a tight spiral fiddlehead, fine hairs and small dew drops, soft dark background, delicate side light.'),
    'w_gallery': ('3:2', 'opaque', 'Fine-art photograph: a man wearing over-ear headphones standing in a tall quiet sculpture gallery, looking up at a large abstract bronze sculpture of interlocking rings, soft light falling from a skylight, polished concrete floor, generous negative space.'),
}

def run(name):
    ar, bg, prompt = JOBS[name]
    out = here / 'gen' / f'{name}.json'
    r = subprocess.run(['higgsfield', 'generate', 'create', 'gpt_image_2_6', '--prompt', prompt + BW,
                        '--aspect_ratio', ar, '--quality', 'high', '--resolution', '2k', '--background', bg,
                        '--output_format', 'png', '--wait', '--wait-timeout', '20m', '--json'],
                       capture_output=True, text=True)
    out.write_text(r.stdout + r.stderr)
    try:
        data = json.loads(r.stdout)
        url = (data[0] if isinstance(data, list) else data)['result_url']
        subprocess.run(['curl', '-sL', '-o', str(here / 'gen' / f'{name}.png'), url], check=True)
        return f'{name}: ok'
    except Exception as e:
        return f'{name}: FAILED {e} {r.stderr[-300:]}'

names = sys.argv[1:] or list(JOBS)
with ThreadPoolExecutor(8) as ex:
    for line in ex.map(run, names):
        print(line, flush=True)
