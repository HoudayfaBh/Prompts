# VECTOR

A product site for VECTOR One, an invented coaxial laser distance meter, in the style of the TORQ reference (`torq.mp4`): light paper and dark studio sheets, one signal colour (520 nm green), Archivo with Fragment Mono for data.

- **Introduction**: the instrument lies on the page and turns to aim at the cursor; its own OLED and a label read the distance in mm or inches.
- **Instrument → Space**: one continuous camera path over the same procedural model (`device.ts`): specs with labels pinned to the 3D parts, the coaxial lens, time of flight, the internals sliding out along the axis, the mode ring turning through its detents, the display, then out into a line drawing of a room (`room.ts`, projected with the same camera), measured, and folded into a plan.
- **Formats**: a concave wall of export formats turning past with the scroll.
- **Specification**: an engineering drawing generated from the model's numbers (`drawing.ts`); spec rows light up their dimensions.
- **Order**: the instrument stands on its rear datum and draws one line up the page.

No model files, videos or photographs: everything is built in code at load. `lab.html` shows the model on its own (`?view=front|lens|ring|explode&explode=1&finish=bone`). `?lite` forces the phone mode (no MSAA, no transmission, no 3D labels).
