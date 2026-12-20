# NEWTAB3 development

The static app ships prebuilt. Use Node 22.13+ and npm ci, edit src/app.jsx, src/style.css and core.js, then run npm run build to regenerate app.js and style.css. Run `node tests/core.test.cjs` and syntax checks for changed JavaScript. Serve the repository with `python3 -m http.server 8008 --bind 127.0.0.1` and validate UI changes in a real browser at desktop and compact widths with npm run test:ui. Preserve existing localStorage settings and migration support.

## Design reviews and implementation

Follow [apple-design](.design-rules/SKILL.md). Route topics with `.design-rules/references/hig-lookup.md` and load the relevant `.design-rules/references/hig/*.md` files before design feedback or changes. Apply HIG principles to this web app using CSS tokens, semantic HTML and accessible interactions; do not imitate native window chrome. Keep the skill submodule unchanged.

Use [liquid-glass](.agents/skills/liquid-glass/SKILL.md) for the menu and dialogs. Leave vendored files in src/components/liquid-glass unchanged.

Initialize the apple-design skill after cloning with `git submodule update --init .design-rules`.
