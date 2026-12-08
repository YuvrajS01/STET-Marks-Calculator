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
6. Under **Environment Variables**, add these and tick **Build Variable** on each:
   - `SITE_URL`: your full domain, e.g. `https://stetmarks.in` (used for the canonical URL, social previews and `sitemap.xml`)
   - `GOOGLE_SITE_VERIFICATION` (optional): the `content` value from Google Search Console's HTML-tag verification

The image is a two-stage build: Node builds the static site, nginx serves it
(see `nginx.conf`, which sets long caching for hashed assets).

## Getting found on Google

1. Deploy with `SITE_URL` set, then open `https://your-domain/sitemap.xml` to confirm it exists.
2. Add the site in [Google Search Console](https://search.google.com/search-console). Verify with the HTML tag
   (put the code in `GOOGLE_SITE_VERIFICATION` and redeploy) or with a DNS record.
3. Submit `sitemap.xml` under **Sitemaps**, and use **URL inspection → Request indexing** on the home page.
4. Share the link where STET candidates gather (Telegram and WhatsApp groups, YouTube comments, forums).
   Links from other sites are what move a new page up the results.

## Files

- `src/parse.js` reads the PDF text and extracts each question's selected and correct option.
- `src/main.js` builds the UI: the answer grid, summary, sections and question list.
- `src/style.css` holds the styles.
