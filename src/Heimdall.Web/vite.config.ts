import { defineConfig } from 'vite';
// The public source always uses the original code-drawn theme, including local previews.
export default defineConfig({ define: { 'import.meta.env.VITE_RELEASE_THEME': JSON.stringify('true') }, build: { target: 'chrome80' } });
