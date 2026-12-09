# Higgsfield 2k plate for FORMA's hero (the one picture seen through three windows).
# Usage: python3 gen.py [names...]   (outputs gen/<name>.png)
import json, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

here = Path(__file__).parent
STYLE = (' Shot on medium format colour film, natural true colours, not HDR, crisp late-morning sun, calm and art-directed, '
         'contemporary editorial photograph for a design studio. Palette held to soft pistachio green, burnt orange, terracotta '
         'and warm ivory. No text, no letters, no logos, no watermarks.')
JOBS = {
    'hero': ('16:9', 'A wide photograph of a sunlit Mediterranean modernist courtyard. Warm ivory lime-plaster walls fill most of the frame. '
             'Centre-right, a man in his thirties with a short dark beard sits relaxed on a long low pistachio-green lacquered bench, wearing a '
             'burnt-orange linen overshirt, cream trousers and tan loafers, leafing through a large-format magazine on his knee. Behind him a deep '
             'round-arched opening in the wall frames a pistachio-painted wooden door. At the far left a tall terracotta pot with a slim young olive '
             'tree; at the top right a narrow strip of deep blue sky above the wall edge and a burnt-orange canvas awning. Hard sun casts long, crisp '
             'diagonal shadows of the awning and the tree across the plaster and the terracotta tiled floor. Generous calm space, every part of the '
             'frame quietly interesting.'),
}

def run(name):
    ar, prompt = JOBS[name]
    out = here / 'gen' / f'{name}.json'
    r = subprocess.run(['higgsfield', 'generate', 'create', 'gpt_image_2_6', '--prompt', prompt + STYLE,
                        '--aspect_ratio', ar, '--quality', 'high', '--resolution', '2k',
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
