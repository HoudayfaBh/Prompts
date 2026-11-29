# Optional ambient track

Drop a looping ambient file here named `ambient.mp3` (or `.ogg`, `.m4a`, `.wav`).

It is discovered at build time with `import.meta.glob`, so when no file is present
nothing is requested and no 404 is produced. In that case the sound toggle plays a
procedurally synthesised ambience instead (see `src/core/audio.ts`).
