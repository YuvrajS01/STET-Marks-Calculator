# STET Marks Calculator

Upload a Bihar STET response sheet PDF and see your marks: every question where
"Selected Answer" matches "Correct Answer" is counted. The PDF is parsed in the
browser with pdf.js; nothing is uploaded to the server.

## Develop

```sh
npm install
npm run dev        # http://localhost:5173
npm run build      # static output in dist/
```

## Deploy on Coolify

1. Push this folder to a Git repository (GitHub, GitLab, Gitea…).
2. In Coolify: **New Resource → Public/Private Repository**, pick the repo.
3. Set **Build Pack** to **Dockerfile** (the `Dockerfile` in the repo root).
4. Set **Ports Exposes** to `80`.
5. Add your domain and deploy. Coolify handles HTTPS.
6. The domain `https://stetcalc.yuvs1.tech` is set in `vite.config.js`. To build for another domain, add a
   `SITE_URL` environment variable in Coolify and tick **Build Variable**.

The image is a two-stage build: Node builds the static site, nginx serves it
(see `nginx.conf`, which sets long caching for hashed assets).

## Getting found on Google

1. Deploy, then open `https://stetcalc.yuvs1.tech/sitemap.xml` to confirm it lists every page.
2. In [Google Search Console](https://search.google.com/search-console), verify the site. The HTML verification
   tag is already in `index.html`'s `<head>`.
3. Submit `sitemap.xml` under **Sitemaps**, and use **URL inspection → Request indexing** on the home page.
4. Share the link where STET candidates gather (Telegram and WhatsApp groups, YouTube comments, forums).
   Links from other sites are what move a new page up the results.

## Pages

| URL | File | Purpose |
|---|---|---|
| `/` | `index.html` | Calculator and guide (English) |
| `/hi/` | `hi/index.html` | Calculator and guide (Hindi) |
| `/stet-answer-key-2026/` | `stet-answer-key-2026/index.html` | Answer key dates, response sheet download |
| `/stet-qualifying-marks/` | `stet-qualifying-marks/index.html` | Category-wise qualifying marks |
| (any missing URL) | `404.html` | Not-found page, served with a 404 status |

To add a page, create `<slug>/index.html` and add it to `PAGES` in `vite.config.js` (that also puts it in the sitemap).

Shared markup lives in `partials/` and is pulled in with `<!-- include:name -->`. Text that differs between
English and Hindi is written as `{{key}}` and comes from `src/i18n.js`, which the app also uses at runtime.

## Files

- `src/parse.js` reads the PDF text and extracts each question's selected and correct option.
- `src/main.js` builds the calculator: the answer grid, summary, sections and question list.
- `src/viewer.js` draws a question exactly as printed in the PDF, with the answers highlighted.
- `src/i18n.js` holds all English and Hindi interface text.
- `src/page.js` loads fonts and styles for the content pages.
- `src/style.css` holds the styles.
