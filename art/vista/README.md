Landscape: GPT Image 2.6, 16:9, 2k (`landscape.txt`). Flight: Seedance 2.5 with that picture as reference, 10 s, 1080p, no audio (`flight.txt`). Depth: Depth Anything Video, VDA-Large, grayscale, 720p. All through Higgsfield.

The flight is not the picture set in motion: it is a second rendering of it, softer, darker and framed about 12% wider. So the page rests on the picture itself and dissolves into the flight only once it is moving. `1_pack.py` makes both halves of that: it finds where the picture sits inside the flight's first frame, matches the flight's colour to it, sharpens it a little, and writes the `.film` the page scrubs and the still it rests on. Python 3.11 with `numpy scipy opencv-python-headless`, and an ffmpeg with libx264:

```bash
python 1_pack.py ffmpeg fly.mp4 depth.mp4 landscape.png ../../site/public/vista 1080 26 2560 0 2
python 1_pack.py ffmpeg fly.mp4 depth.mp4 landscape.png ../../site/public/vista 720 26 1440 0 2
```

The numbers are picture height, quality, width of the still, first frame and step. Every second frame is kept; the page draws the moments in between by moving pixels along the stored motion.
