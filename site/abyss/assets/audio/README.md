# Optional ambient track

Drop a looping file named `ambient.mp3` (or `.ogg`, `.m4a`, `.wav`, `.webm`) here.

It is discovered at build time with `import.meta.glob`, so when no file exists
nothing is requested and no 404 can occur. Without a file, a synthesised deep-water
ambience is used instead. Sound always starts muted.
