# Media backup

A copy of every picture, video, sound, model and font the designs use, kept in case the
copies elsewhere are lost (on this Mac, on Higgsfield, where the library's Prompts load
them from, or on the website). Nothing in this folder is part of the website.

- `media/` mirrors `site/public/`: the same folders and file names.
- `media.json` lists each file with its size, its SHA-256, and `higgsfield`: the address of
  its copy on Higgsfield, or `null` while it has none. An address is kept only while the
  file is unchanged; a changed file needs uploading again.

To bring the backup up to date, from the repository's root:

    node backup/sync.mjs

It adds new and changed files and never deletes any: a file removed from the site stays
here. Files already in git cost no extra room in the repository.
