# Higgsfield stills for MOMENTUM: colour editorial portraits of men, styled in the palette.
# Usage: python3 gen.py [names...]   (outputs gen/<name>.png)
import json, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

here = Path(__file__).parent
STYLE = (' Contemporary editorial colour photograph for a creative magazine, shot on medium format with one crisp studio flash '
         'that freezes the movement, soft natural shadows, true warm skin tones, sharp eyes, the clothing palette limited to deep teal, '
         'turquoise, mint green, warm cream and a single coral accent, modest everyday clothing, no text, no logos, no jewellery.')
CUT = (' Half-length framing from mid-thigh up, the whole head, hair, hands and both shoulders inside the frame with a little room around them. '
       'The figure is isolated on a fully transparent background: no backdrop, no floor, no shadow on the ground, nothing else in frame.')
JOBS = {
    'hero': ('4:5', 'transparent', 'A man in his early thirties, a creative director, caught mid-turn towards the camera: an unbuttoned coral overshirt swings out with the movement over a mint crewneck sweater and deep teal trousers, his right hand raised to chest height mid-gesture as if he is explaining an idea, short black curly hair and a neat trimmed beard, warm confident half smile, looking just past the camera.' + CUT),
    't_design': ('4:5', 'transparent', 'A young East Asian man in his mid twenties, a product designer, round tortoiseshell glasses, a deep teal knit sweater over a cream collar, turning his shoulders as he lifts a loose stack of blank cream sketch sheets that fan out through the air beside him, focused bright expression.' + CUT),
    't_build': ('4:5', 'transparent', 'A Black man in his late twenties, a software engineer, laughing openly, a cream canvas work jacket over a turquoise t-shirt, a slim closed laptop tucked under his left arm, his right hand open mid-gesture, short hair with a sharp fade, energetic stride.' + CUT),
    't_motion': ('4:5', 'transparent', 'A South Asian man around thirty, a 3D and motion artist, mint green overshirt over a deep teal t-shirt, holding up a small perfectly round glossy coral-coloured sphere between his thumb and two fingers at eye level and looking at it with curiosity, the other hand relaxed, short wavy hair.' + CUT),
    't_brand': ('4:5', 'transparent', 'A man in his mid fifties, a brand strategist and writer, short grey beard, a deep teal cardigan over a crisp cream shirt, reading glasses pushed up onto his head, leaning forward mid-laugh with a pencil held loosely in one raised hand, lively expressive face.' + CUT),
}

def run(name):
    ar, bg, prompt = JOBS[name]
    out = here / 'gen' / f'{name}.json'
    r = subprocess.run(['higgsfield', 'generate', 'create', 'gpt_image_2_6', '--prompt', prompt + STYLE,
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
