# Rizky Pratama Yudha — Portfolio

An interactive **VS Code-themed** developer portfolio built with **Astro**, **Tailwind CSS**, and **GitHub Issues as a headless CMS**.

Live site: [rizkypratamayudha.github.io](https://rizkypratamayudha.github.io)

## Features

- **Three view modes:** `Code`, `Split` (draggable divider, double-click to reset), and `Preview` (Claymorphism UI).
- **Dark & Light themes + VS Code presets:** Switch between `Dark+`, `Tokyo Night`, `Dracula`, and `GitHub Light` via Quick Settings, Command Palette, or `preset <name>` in the terminal.
- **Print-friendly Resume (`/resume`):** ATS-friendly view generated directly from the GitHub Issues snapshot, ready to print or save as PDF.
- **GitHub Issues CMS:** Fetches closed issues from `rizkypratamayudha/rizkypratamayudha.github.io` with a 15-minute `localStorage` cache, fallback/error banner, and manual refresh.
- **Interactive Project Modal:** Multi-image gallery carousel with thumbnails and keyboard navigation (`←`, `→`, `Esc`).
- **Command Palette (`Ctrl+Shift+P` / `>`):** Search files, projects, skills, and experience (`Ctrl+K`) or run editor commands with full keyboard navigation (`↑`, `↓`, `Enter`).
- **Interactive Terminal (`Ctrl+J`):** Built-in shell with `help`, `neofetch`, `ls`, `cat`, `skills`, `projects`, `exp`, `open`, `filter`, `theme`, `mode`, `refresh`, `clear`, command history (`↑`/`↓`), `Tab` autocomplete, and quick command chips.
- **Authentic Code Editor UX:** Closeable & reopenable tabs (with an empty-editor welcome state), dynamic line-number gutter, click-to-highlight active line (`Ln X, Col Y`), floating `Copy` button, and VS Code-style toast notifications.
- **Interactive Three.js Hero:** Lazy-loaded wireframe polyhedron, orbital ring, and floating particles inside the Hero Preview with smooth mouse parallax, dark/light theme sync, automatic offscreen pausing, and `prefers-reduced-motion` support.
- **Interactive Cross-Filtering:** Filter projects by status (`All` / `Completed` / `In Progress`), search query, or click any skill/tech chip to jump to matching projects.
- **Quick Settings menu:** Toggle theme, switch language (`EN`/`ID`), toggle 3D hero animation (`On`/`Off`), refresh CMS data, open the bottom panel, or launch search.
- **GitHub Stats Panel:** Lazy-loaded repository overview (public repos, stars, followers, top languages, recent activity) inside the Bottom Panel.
- **SEO & Deep Linking:** Build-time snapshot pre-rendering (`snapshot.json`), mirrored CV PDF, generated `og-image.png` (`1200×630`), `JSON-LD` (`Person`), `robots.txt`, `sitemap.xml`, custom VS Code `404.astro`, and URL hash deep links (`#about`, `#projects`, `#project-39`).
- **Accessibility & Mobile UX:** Focus trap inside modals/overlays, touch swipe gestures on the project carousel, and full keyboard navigation.
- **XSS-safe rendering:** All dynamic content and URLs from GitHub Issues and search queries are escaped/validated.

## Project Structure

```text
src/
├── components/       # ActivityBar, Sidebar, TabBar, EditorArea, BottomPanel, StatusBar, SearchOverlay, ProjectModal, LoadingScreen
├── data/             # Fallback static JSON placeholders
├── layouts/          # VSCodeLayout (HTML shell & Open Graph metadata)
├── lib/
│   ├── github-cms.ts # GitHub Issues API client, caching, and markdown parser
│   ├── renderers.ts  # Escaped DOM renderers for preview, code, sidebar, and banners
│   └── sanitize.ts   # HTML escaping, URL, color, and phone sanitization helpers
├── pages/index.astro # Main page shell
├── scripts/
│   └── portfolio-app.ts # Client-side state, navigation, shortcuts, modal, and search
└── styles/
    └── global.css    # Theme variables, VS Code chrome, and Claymorphism styles
```

## GitHub Issues CMS

Content is managed via the issue templates in `.github/ISSUE_TEMPLATE/`. **Close an issue** to publish it:

| Template | Label | Purpose |
| --- | --- | --- |
| `update-about.yml` | `about` | Profile hero, bio, avatar, CV, and education timeline (newest closed issue wins) |
| `add-experience.yml` | `experience` | Work experience timeline entry |
| `add-skill.yml` | `skill` | Skill item under `backend`, `frontend`, `mobile`, or `tools` |
| `add-project.yml` | `project` | Project card + detail modal with optional multi-screenshot gallery |

## Local Development

```bash
npm install
npm run sync-assets   # Optional: downloads & compresses GitHub Issues images to WebP (17MB -> <1MB)
npm run dev
```

Build and preview the static site:

```bash
npm run sync-assets
npm test
npm run check
npm run build
npm run preview
```

## Deployment

Pushes to `main` (and closed CMS issues labeled `about`, `experience`, `skill`, or `project`) run tests, type checks, `npm run sync-assets` (WebP images + CV PDF + SEO snapshot + OG image), build `./dist`, and deploy to GitHub Pages via `.github/workflows/deploy.yml`.
