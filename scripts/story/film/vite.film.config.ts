// [film21] The dev server the film renders from: the game's config without hot reload, so editing a file while frames
// are rendering never reloads the pages mid-render. npx vite --config scripts/story/film/vite.film.config.ts --port 5262
import { defineConfig, mergeConfig } from 'vite';
import base from '../../../vite.config.ts';

export default defineConfig((env) => mergeConfig((base as (e: typeof env) => object)(env), { root: process.cwd(), server: { hmr: false, watch: { ignored: ['**/*'] } } }));
