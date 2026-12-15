// Where things are in this repository, and how the kit names them to the designer.
import { relative } from 'node:path';
import { fileURLToPath } from 'node:url';

/** An absolute path from the repository's root. */
export const at = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url));
const ROOT = at('');

/** A path as the designer sees it: from the repository's root, with forward slashes. */
export const shown = (path) => relative(ROOT, path).replaceAll('\\', '/');

export const MB = 1024 * 1024;

/** A file's size for people: 131 KB, 10.7 MB. */
export const size = (bytes) => (bytes >= MB ? `${(bytes / MB).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
