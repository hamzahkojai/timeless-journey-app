declare module "*.css";
declare const __VERSION__: string;
declare module '*?raw' { const text: string; export default text; }
interface ImportMetaEnv { readonly VITE_KLIPY_KEY?: string }
interface ImportMeta { readonly env: ImportMetaEnv }
