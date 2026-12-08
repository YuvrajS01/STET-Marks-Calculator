import { defineConfig } from 'vite';

// Set these when building (in Coolify: Environment Variables, marked as build-time).
//   SITE_URL                    e.g. https://stetmarks.in  (no trailing slash)
//   GOOGLE_SITE_VERIFICATION    the content value from Google Search Console's HTML-tag method
const SITE_URL = (process.env.SITE_URL || '').replace(/\/+$/, '');
const GSV = process.env.GOOGLE_SITE_VERIFICATION || '';

function seo() {
  return {
    name: 'seo',
    transformIndexHtml(html) {
      let out = html;
      if (!GSV) out = out.replace(/^.*__GOOGLE_SITE_VERIFICATION__.*\n/m, '');
      if (!SITE_URL) {
        // Without a domain, drop tags that need an absolute URL.
        out = out.replace(/^.*(rel="canonical"|og:url|og:image"|"url": "__SITE_URL__).*\n/gm, '');
      }
      return out.replaceAll('__SITE_URL__', SITE_URL).replaceAll('__GOOGLE_SITE_VERIFICATION__', GSV);
    },
    generateBundle() {
      const robots = ['User-agent: *', 'Allow: /'];
      if (SITE_URL) robots.push('', `Sitemap: ${SITE_URL}/sitemap.xml`);
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robots.join('\n') + '\n' });
      if (SITE_URL) {
        const today = new Date().toISOString().slice(0, 10);
        this.emitFile({
          type: 'asset',
          fileName: 'sitemap.xml',
          source: `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${SITE_URL}/</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq><priority>1.0</priority></url>
</urlset>
`,
        });
      } else {
        this.warn('SITE_URL is not set: canonical, Open Graph URLs and sitemap.xml are left out.');
      }
    },
  };
}

export default defineConfig({
  plugins: [seo()],
  build: { chunkSizeWarningLimit: 1500 },
});
