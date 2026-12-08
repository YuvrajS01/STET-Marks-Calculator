import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { getStrings } from './src/i18n.js';

// The live domain. Override with the SITE_URL build variable if it ever changes.
const SITE_URL = (process.env.SITE_URL || 'https://stetcalc.yuvs1.tech').replace(/\/+$/, '');

// Every page that gets built. `path` is the public URL; `sitemap: false` keeps a page out of the sitemap.
const PAGES = [
  { file: 'index.html', path: '/', alternates: { en: '/', hi: '/hi/' }, priority: '1.0' },
  { file: 'hi/index.html', path: '/hi/', alternates: { en: '/', hi: '/hi/' }, priority: '0.9' },
  { file: 'stet-answer-key-2026/index.html', path: '/stet-answer-key-2026/', priority: '0.8' },
  { file: 'stet-qualifying-marks/index.html', path: '/stet-qualifying-marks/', priority: '0.8' },
  { file: '404.html', path: '/404.html', sitemap: false },
];

const root = import.meta.dirname;
const partial = (name) => readFileSync(resolve(root, 'partials', `${name}.html`), 'utf8');

/** Fill <!-- include:name --> with partials/name.html and {{key}} with the page language's text. */
function pages() {
  return {
    name: 'pages',
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        const urlPath = ctx.path.replace(/index\.html$/, '');
        const lang = (html.match(/<html lang="(\w+)"/) || [, 'en'])[1];
        const t = getStrings(lang);
        let out = html;
        for (let i = 0; i < 3 && out.includes('<!-- include:'); i++) {
          out = out.replace(/<!-- include:(\w+) -->\n?/g, (_, name) => partial(name));
        }
        out = out.replace(/\{\{([\w.]+)\}\}/g, (m, key) => (typeof t[key] === 'string' ? t[key] : m));
        const missing = out.match(/\{\{[\w.]+\}\}/);
        if (missing) throw new Error(`No text for ${missing[0]} (${lang})`);
        // Mark the current page in the site navigation.
        out = out.replace(/(<nav class="nav"[\s\S]*?<\/nav>)/, (nav) =>
          nav.replace(`<a href="${urlPath}">`, `<a href="${urlPath}" aria-current="page">`),
        );
        return out.replaceAll('__SITE_URL__', SITE_URL);
      },
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        source: `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`,
      });
      const today = new Date().toISOString().slice(0, 10);
      const urls = PAGES.filter((p) => p.sitemap !== false).map((p) => {
        const alts = Object.entries(p.alternates || {})
          .map(([l, href]) => `\n    <xhtml:link rel="alternate" hreflang="${l}" href="${SITE_URL}${href}"/>`)
          .join('');
        const xdefault = p.alternates ? `\n    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE_URL}/"/>` : '';
        return `  <url>\n    <loc>${SITE_URL}${p.path}</loc>\n    <lastmod>${today}</lastmod>\n    <priority>${p.priority}</priority>${alts}${xdefault}\n  </url>`;
      });
      this.emitFile({
        type: 'asset',
        fileName: 'sitemap.xml',
        source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`,
      });
    },
  };
}

export default defineConfig({
  plugins: [pages()],
  build: {
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      input: Object.fromEntries(PAGES.map((p) => [p.file.replace(/\/?index\.html$|\.html$/, '') || 'home', resolve(root, p.file)])),
    },
  },
});
