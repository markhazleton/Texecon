# TexEcon - Texas Economic Analysis

**Live Site**: [https://texecon.com](https://texecon.com)

A modern static React application providing expert analysis and commentary on the Texas economy. Built with React 19, TypeScript, and Tailwind CSS for optimal performance and SEO on GitHub Pages.

## About

Texecon.com delivers expert analysis and commentary on the Texas economy, featuring economic metrics, team profiles, and regional insights. The live application is hosted at [https://texecon.com](https://texecon.com).

> Built by [Mark Hazleton](https://markhazleton.com) — Mark Hazleton, Solutions Architect
> Texecon.com is part of the [Make Bold Spark](https://makeboldspark.com) portfolio of technical demonstrations.

## Features

- **Build-time Content Management**: Fresh content from WebSpark API with cached fallbacks
- **Static Site Generation**: Pre-rendered pages for optimal SEO and performance
- **Progressive Enhancement**: Client-side routing with static HTML fallbacks
- **Advanced SEO**: Structured data, dynamic sitemaps, and enhanced meta tags
- **Performance Optimized**: Cache busting, asset optimization, and Core Web Vitals focus

## Development

### Prerequisites

- Node.js 22 or later (CI builds with Node 22)
- npm (the committed `package-lock.json` is the source of truth; use `npm ci` for a clean install)

### Common commands

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production (full pipeline; see Build Pipeline below)
npm run build

# Preview the production build locally
npm run preview

# Clean, build, and preview in one step
npm run start
```

### Checks

CI runs all of these on every pull request; run them before pushing:

```bash
npm run lint           # ESLint
npm run format:check   # Prettier (npm run format to fix)
npm run type-check     # TypeScript, strict mode
npm run test:run       # Vitest, single run (npm test for watch mode)
npm run test:coverage  # Vitest with coverage report
```

### Individual build steps

```bash
npm run clean                 # Remove previous build artifacts (target/)
npm run fetch:content         # Fetch latest content from the WebSpark API
npm run generate:sitemap      # Generate sitemap from the fetched content
npm run generate:static-pages # Generate static HTML pages after vite build
```

`target/`, `client/public/sitemap.xml`, and the generated files in `client/src/data/` are
committed. A local build rewrites them and adds new hashed bundles under `target/assets/`,
so discard those changes unless you mean to commit a content refresh.

### Curated photo library

The root `unique/` directory is the manually curated canonical photo library. No
repository process adds, removes, or rewrites files there. After adding, replacing,
or removing photos, regenerate the tribute gallery assets with:

```bash
npm run optimize:gallery
```

The command reads `unique/` and updates only the generated files under
`client/public/images/memorial/` and the gallery metadata under `client/src/data/`.

## Build Pipeline

The complete build process includes:

1. **Clean**: Remove previous build artifacts (`target/` directory)
2. **Content Fetch**: Retrieve latest content from WebSpark API
3. **Sitemap Generation**: Create SEO-optimized XML sitemap
4. **Vite Build**: Compile and optimize the application
5. **Static Page Generation**: Create indexed HTML files for dynamic routes

## Deployment

This site is automatically deployed to GitHub Pages when changes are pushed to the main branch.

The deployment process:

1. Runs the complete build pipeline
2. Configures base path based on domain setup (custom domain or GitHub Pages)
3. Uploads build artifacts to GitHub Pages
4. Deploys with custom domain support (texecon.com)

## Technology Stack

- **React 19** - Latest React with concurrent features
- **TypeScript 6** - Strict mode type checking (TypeScript 7 is on hold until typescript-eslint supports it)
- **Vite 8** - Fast build tool with advanced static generation
- **Tailwind CSS 4** - Modern CSS framework with CSS-first configuration
- **Vitest 5 + Testing Library + jsdom** - Unit and component tests
- **ESLint 10 + Prettier 3** - Linting and formatting
- **Radix UI** - Accessible UI component primitives
- **shadcn/ui** - Beautiful, customizable component library
- **Lucide React** - Consistent icon library
- **Wouter** - Lightweight client-side routing

## Content Management

Content is fetched from a headless CMS (WebSpark) during the build process. The system includes:

- **API Integration**: Requests to the WebSpark CMS website endpoint
- **Content Processing**: Transform raw API data into optimized structures
- **Fallback System**: Graceful degradation to cached content
- **Type Generation**: Automatic TypeScript interfaces from API responses
- **Build Reports**: Detailed analysis of content fetch and processing

### Content Types

- Economic analysis and insights
- Team member profiles and information
- Economic metrics and data visualizations
- Dynamic navigation structure
- SEO-optimized content organization

## Repo Story

An evidence-based narrative of this repository's development history, contributor patterns, and architecture:
[Repo Story (2026-04-12)](.devspark.work/release-candidates/documentation/repo-story/repo-story-2026-04-12.md)

## Project Structure

```text
client/
  public/          # Static assets (favicons, CNAME, robots.txt)
  src/
    components/    # React components and UI library
    data/         # Cached content data and generated types
    hooks/        # Custom React hooks
    lib/          # Utilities and configuration
    pages/        # Route components and page layouts
scripts/          # Build automation and content management
target/           # Built application (configurable via TARGET_DIR)
```

## Environment Configuration

### Build Variables

- `VITE_BASE_PATH`: Base path for deployment (defaults to `/`)
- `TARGET_DIR`: Output directory (defaults to `target/`)
- `BUILD_ID`: Build identifier for cache busting
- `SITE_BASE_URL`: Base URL for sitemap generation
- `CUSTOM_DOMAIN`: Custom domain for GitHub Pages

### Content API

- **Endpoint**: WebSpark CMS API (`https://web.makeboldspark.com/api/WebCMS/websites/1`)
- **Authentication**: None required; a bearer token is sent only when `WEBSPARK_API_TOKEN` is set
- **Timeout**: 10-second request timeout
- **Fallback**: Cached content with detailed error reporting

## Performance Features

- **Bundle Optimization**: Tree shaking and code splitting
- **Cache Busting**: Automatic asset versioning with build IDs
- **Static Generation**: Pre-rendered HTML for all routes
- **Core Web Vitals**: Optimized for excellent performance scores
- **Progressive Loading**: Efficient asset delivery and caching

## DevSpark workflow

DevSpark 9.2 stock commands, templates and scripts live in `.devspark/`. Type `/devspark-specify` in Codex to start a specification; commands use the `/devspark-<name>` spelling.

Current project knowledge lives in `.knowledge/`. Temporary work and overrides live in `.devspark.work/`. Commands resolve personal overrides, then team overrides, then stock defaults. See the [documentation guide](.knowledge/guides/documentation-guide.md) and [knowledge schema](.knowledge/ontology/schema.md).

```powershell
python .devspark/scripts/build_knowledge_index.py --repo-root . --check
```

Update stock framework files by re-running the [canonical Codex quickstart](https://dev.makeboldspark.com/raw/quickstart/devspark_quickstart_codex.md). The `.documentation/` layout and dotted command entry points are retired; preserved migration copies live under `.devspark.work/migration/9.2.0/`.
