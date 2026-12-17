import adapter from "@sveltejs/adapter-cloudflare";
import { sveltePreprocess } from "svelte-preprocess";
import autoprefixer from "autoprefixer";

/** @type {import('@sveltejs/kit').Config} */
export default {
  kit: {
    adapter: adapter(),
    alias: {
      "@/config": "./src/config",
      "@/config/*": "./src/config/*",
      "@/embed": "./src/embed",
      "@/embed/*": "./src/embed/*",
      "@/langs": "./src/langs",
      "@/langs/*": "./src/langs/*",
      "@/legacy": "./src/legacy",
      "@/legacy/*": "./src/legacy/*",
      "@/routes": "./src/routes",
      "@/routes/*": "./src/routes/*",
      "@/style": "./src/style",
      "@/style/*": "./src/style/*",
      "@/test": "./src/test",
      "@/test/*": "./src/test/*",
    },
    serviceWorker: {
      // keep wrangler's .assetsignore out of the service worker precache
      files: (filepath) => !filepath.endsWith(".assetsignore"),
    },
  },

  // Consult https://svelte.dev/docs/svelte/svelte-compiler#preprocess
  // for more information about preprocessors
  preprocess: [
    sveltePreprocess({
      postcss: {
        plugins: [autoprefixer],
      },
      typescript: {
        compilerOptions: {
          target: "es2020",
        },
      },
    }),
  ],
};
