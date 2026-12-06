# Anemia Tracker documentation

This repository contains the Anemia Tracker documentation website. See the separate [Anemia Tracker application repository](https://github.com/amitt39/anemia-tracker-app/tree/edd63cc61ac5890bb7d9d915ab0a8f8b83783302) for the application source reviewed for local setup.

## Run the documentation site

Use Node.js 24 LTS and run these commands from the documentation repository root:

```bash
npm ci
npm run dev
```

Run `npm run lint` to check the site, `npm run build` to generate the static output in `dist/`, and `npm run preview` to preview that output after building.

## Find and edit content

Published pages are Markdown files in `src/content/`. `src/data/docsRegistry.js` maps pages to routes, and `src/App.jsx` registers Introduction. Start with [Installation & Local Setup](src/content/installation.md) for application setup.

The longer role and workflow chapters in `src/content/` are retained source-analysis references. The two Setup Guide PDFs for Windows and WSL are historical copies. Use the published Markdown guides for current setup commands.
