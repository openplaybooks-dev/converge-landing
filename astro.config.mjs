// @ts-check
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import tailwind from '@tailwindcss/vite';
import icon from 'astro-icon';
import starlight from '@astrojs/starlight';
import { buildSidebar } from './src/.content/docs-sidebar.mjs';
import brand from './src/.content/brand.json' with { type: 'json' };

export default defineConfig({
  site: 'https://converge.dev',
  output: 'static',
  adapter: process.env.CLOUDFLARE_ADAPTER ? cloudflare() : undefined,
  integrations: [
    starlight({
      title: 'Converge docs',
      description: 'Define done. Converge gets there.',
      logo: { src: './src/icons/converge-mark.svg', replacesTitle: false },
      social: [
        { icon: 'github', label: 'GitHub', href: brand.github },
      ],
      editLink: {
        baseUrl: 'https://github.com/openplaybooks-dev/converge/edit/main/',
      },
      sidebar: buildSidebar(),
      disable404Route: true,
      components: {},
    }),
    mdx(),
    sitemap(),
    icon(),
  ],
  vite: {
    plugins: [tailwind()],
    resolve: {
      alias: {
        '@': new URL('./src', import.meta.url).pathname,
      },
    },
  },
});
