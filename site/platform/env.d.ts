/// <reference types="vite/client" />

declare module 'virtual:catalog' {
  import type { Catalog } from './catalog';
  const catalog: Catalog;
  export default catalog;
}

declare module '@fontsource-variable/inter/opsz.css';
declare module '@fontsource/jetbrains-mono/400.css';
declare module '@fontsource/jetbrains-mono/500.css';
