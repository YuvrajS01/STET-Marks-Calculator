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

The image is a two-stage build: Node builds the static site, nginx serves it
(see `nginx.conf`, which sets long caching for hashed assets).

## Files

- `src/parse.js` reads the PDF text and extracts each question's selected and correct option.
- `src/main.js` builds the UI: the answer grid, summary, sections and question list.
- `src/style.css` holds the styles.
