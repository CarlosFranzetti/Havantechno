# Log F1 (Sonnet), deployment files

- 19:2x EST (00:2x UTC), 8 Dec 2026: read the brief, CLAUDE.md, memory.md Now, tools/serve.js, assets.js, app/assets/README.md, BUILD.md.
- Vercel docs looked up through the documentation search tool: vercel.json headers, redirects, rewrites, cleanUrls, trailingSlash; .vercelignore; git configuration.
- Found: no use of SharedArrayBuffer in app/; settings.js fetches ../THIRD_PARTY.md and package.json; project.js probes GET /api/separate (404 on a static host would log a console error).
- Wrote vercel.json, .vercelignore, index.html, hosted/separate.json, docs/DEPLOY.md.
- 19:35 EST (00:35 UTC): stand-in server and Playwright runs, with and without COOP/COEP; Import dialog run. Results are in docs/DEPLOY.md.
