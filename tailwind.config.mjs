import brand from './src/.content/brand.json' with { type: 'json' };

/*
 * SCOPE RULES (mirror of tokens.css):
 *   - status*                                       : data-viz only (mono captions, status spans).
 *   - diagram* / indigo / violet / cyan / accentRose : INSIDE `.dg-root` SVG subtree ONLY.
 *   - accentWarm (terracotta)                       : italic-emphasis + link hover + Highlight component only.
 *   - All others (bg, bgElev, text, border…)        : everywhere.
 */

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './src/**/*.{astro,html,js,ts,jsx,tsx,md,mdx,svelte,vue}',
  ],
  theme: {
    extend: {
      colors: {
        bg:           brand.palette.bg,
        bgElev:       brand.palette.bgElev,
        bgCode:       brand.palette.bgCode,
        text:         brand.palette.text,
        textMuted:    brand.palette.textMuted,
        textDim:      brand.palette.textDim,
        border:       brand.palette.border,
        borderStrong: brand.palette.borderStrong,

        // DATA-VIZ ONLY
        statusOk:    brand.palette.statusOk,
        statusDelta: brand.palette.statusDelta,
        statusFail:  brand.palette.statusFail,
        statusLive:  brand.palette.statusLive,

        // BODY ACCENT — italic-emphasis / link hover / Highlight only
        accentWarm:      brand.palette.accentWarm,
        accentWarmHover: brand.palette.accentWarmHover,

        // DIAGRAM PALETTE — `.dg-root` subtree only
        diagramBg:        brand.palette.diagramBg,
        diagramBgElev:    brand.palette.diagramBgElev,
        diagramText:      brand.palette.diagramText,
        diagramTextMuted: brand.palette.diagramTextMuted,
        diagramTextDim:   brand.palette.diagramTextDim,
        diagramBorder:    brand.palette.diagramBorder,
        indigo:      brand.palette.indigo,
        indigoLight: brand.palette.indigoLight,
        violet:      brand.palette.violet,
        cyan:        brand.palette.cyan,
        accentRose:  brand.palette.accentRose,
      },
      fontFamily: {
        sans: [brand.typography.body, 'system-ui', 'sans-serif'],
        mono: [brand.typography.mono, 'monospace'],
        display: [brand.typography.display, 'system-ui', 'sans-serif'],
        serif: [brand.typography.serif, 'Georgia', 'serif'],
      },
    },
  },
};
