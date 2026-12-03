# SUMI — Ink, thrown with intent

An independent Kyoto studio for illustration, art direction and identity, told as one ink painting.
The whole site is a single tall painting in world space (units = screen heights): a dragon in a
crimson storm, one great brushstroke that turns the page to ink, the practice in vermilion strokes,
three projects shown through brush passes, a vermilion band with a bleeding edge, and a foot of storm
where the seal is pressed. Then the camera steps back and the painting hangs in an alcove as a kakejiku.

`http://localhost:4100/sumi/` · `?s=4.3` opens at a scroll position (screens) · `?lite` forces the phone
mode · `?manual` stops the loop (`__sumi.step()`) · `?freeze` stops the clock (for the pop detector).

| Part | How |
| --- | --- |
| Paintings | 13 GPT Image 2.6 stills (`art/sumi`, `gen.sh` + `style.txt`); the dragon was the style reference for storm, clouds, body and tail |
| Brushstrokes | `stroke.ts`: a ribbon along a spline; the shader paints bristle clumps, ink running out, paper grain in the dry-brush, a blunt ragged head and a slanted landing |
| Layers | `world.ts`: one orthographic scene, a mesh per layer with its own parallax depth; everything is clipped to the paper so the stepped-back scroll has clean edges |
| Hand | parts the clouds (wider than tall, eroded by their own noise) and lets crimson light through; hovering a project closes its dry gaps |
| Ending | `layout.ts` `camera()`: a dolly about the one point fixed between the two framings; mounting (silk, gold strips, roller) is procedural |
| Sound | off until asked: storm and room beds (Mirelo), procedural brush noise while strokes are drawn, one knock for the seal |

Phones get a narrower layout of the same painting, no hand effects, half-size textures.
