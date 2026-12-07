import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import {
  normalizeBasePath,
  resolveInternalUrl,
  routeForFile,
  validateSite,
  violatesRouteShape,
} from "./site-validation.js";

const ORIGIN = "https://texecon.com";
const tempDirs = [];

function page({
  route,
  title = "Page | TexEcon",
  canonical,
  ogUrl,
  body = "<h1>Heading</h1>",
  head = "",
}) {
  const url = canonical ?? `${ORIGIN}${route}`;
  return `<!DOCTYPE html><html><head>
    <title>${title}</title>
    <meta name="description" content="A description" />
    <link rel="canonical" href="${url}" />
    <meta property="og:url" content="${ogUrl ?? url}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="A description" />
    <meta property="og:type" content="website" />
    <meta name="twitter:card" content="summary" />
    <script type="application/ld+json">{"@type":"WebPage"}</script>
    ${head}
  </head><body>${body}</body></html>`;
}

function alias(target) {
  return `<!DOCTYPE html><html><head>
    <meta name="robots" content="noindex, follow" />
    <link rel="canonical" href="${ORIGIN}${target}" />
    <meta http-equiv="refresh" content="0; url=${target}" />
  </head><body></body></html>`;
}

/** Write a fixture site; files maps relative paths to contents. */
function makeSite(files, { sitemapRoutes = ["/", "/texas/"], sitemapBase = ORIGIN } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "texecon-site-"));
  tempDirs.push(dir);
  const defaults = {
    "index.html": page({ route: "/", body: '<h1>Home</h1><a href="/texas/">Texas</a>' }),
    "texas/index.html": page({ route: "/texas/", body: '<h1>Texas</h1><a href="/">Home</a>' }),
    "404.html": "<!DOCTYPE html><html><head><title>Not found</title></head><body></body></html>",
    "robots.txt": `User-agent: *\nAllow: /\n\nSitemap: ${ORIGIN}/sitemap.xml\n`,
    "sitemap.xml":
      `<?xml version="1.0" encoding="UTF-8"?><urlset>` +
      sitemapRoutes
        .map(
          (route) =>
            `<url><loc>${route === "/" ? sitemapBase : `${sitemapBase}${route}`}</loc></url>`
        )
        .join("") +
      `</urlset>`,
  };
  for (const [file, contents] of Object.entries({ ...defaults, ...files })) {
    if (contents === null) continue;
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), contents);
  }
  return dir;
}

function run(targetDir, options = {}) {
  return validateSite({
    targetDir,
    siteBaseUrl: ORIGIN,
    canonicalOrigin: ORIGIN,
    basePath: "/",
    ...options,
  });
}

afterEach(() => {
  while (tempDirs.length) fs.rmSync(tempDirs.pop(), { recursive: true, force: true });
});

describe("route helpers", () => {
  it("normalizes base paths", () => {
    expect(normalizeBasePath("/")).toBe("/");
    expect(normalizeBasePath("Texecon")).toBe("/Texecon/");
    expect(normalizeBasePath("/Texecon")).toBe("/Texecon/");
  });

  it("maps page files to routes", () => {
    expect(routeForFile("index.html")).toBe("/");
    expect(routeForFile(path.join("texas", "austin", "index.html"))).toBe("/texas/austin/");
  });

  it("flags non-root routes without a trailing slash, but not files", () => {
    expect(violatesRouteShape("/")).toBe(false);
    expect(violatesRouteShape("/texas/")).toBe(false);
    expect(violatesRouteShape("/texas")).toBe(true);
    expect(violatesRouteShape("/favicon.ico")).toBe(false);
  });

  it("resolves internal URLs and ignores external ones", () => {
    const options = { basePath: "/", siteOrigins: [ORIGIN] };
    expect(resolveInternalUrl("/texas/?x=1#top", options)).toEqual({
      routePath: "/texas/",
      filePath: "/texas/",
    });
    expect(resolveInternalUrl(`${ORIGIN}/texas/`, options)).toEqual({
      routePath: "/texas/",
      filePath: "/texas/",
    });
    expect(resolveInternalUrl("https://example.com/texas/", options)).toBeNull();
    expect(resolveInternalUrl("mailto:someone@example.com", options)).toBeNull();
    expect(resolveInternalUrl("#section", options)).toBeNull();
  });

  it("strips the project-pages base path and reports links outside it", () => {
    const options = { basePath: "/Texecon/", siteOrigins: [ORIGIN] };
    expect(resolveInternalUrl("/Texecon/texas/", options)).toEqual({
      routePath: "/texas/",
      filePath: "/texas/",
    });
    expect(resolveInternalUrl("/Texecon/", options)).toEqual({ routePath: "/", filePath: "/" });
    expect(resolveInternalUrl("/texas/", options)).toMatchObject({ outsideBasePath: true });
  });
});

describe("validateSite", () => {
  it("passes a consistent site", () => {
    const result = run(makeSite({}));
    expect(result.errors).toEqual([]);
    expect(result.stats.pages).toBe(2);
  });

  it("reports missing required files", () => {
    expect(run(makeSite({ "404.html": null })).errors).toContain("Missing 404.html");
  });

  it("reports sitemap URLs without a page and pages missing from the sitemap", () => {
    const missingPage = run(makeSite({}, { sitemapRoutes: ["/", "/texas/", "/kansas/"] }));
    expect(missingPage.errors).toContain(`sitemap.xml: ${ORIGIN}/kansas/ has no generated page`);

    const missingEntry = run(makeSite({}, { sitemapRoutes: ["/"] }));
    expect(missingEntry.errors).toContain(
      "texas/index.html: indexable page is missing from sitemap.xml"
    );
  });

  it("reports sitemap URLs without a trailing slash", () => {
    const dir = makeSite({}, { sitemapRoutes: ["/", "/texas"] });
    expect(run(dir).errors).toContain(`sitemap.xml: ${ORIGIN}/texas is missing its trailing slash`);
  });

  it("reports canonical and og:url mismatches", () => {
    const dir = makeSite({
      "texas/index.html": page({
        route: "/texas/",
        canonical: `${ORIGIN}/texas`,
        ogUrl: `${ORIGIN}/texas/`,
      }),
    });
    const { errors } = run(dir);
    expect(errors).toContain(
      `texas/index.html: canonical is ${ORIGIN}/texas, expected ${ORIGIN}/texas/`
    );
    expect(errors).toContain(
      `texas/index.html: og:url (${ORIGIN}/texas/) does not match canonical`
    );
  });

  it("reports missing titles, descriptions and social tags", () => {
    const bare = `<!DOCTYPE html><html><head><link rel="canonical" href="${ORIGIN}/texas/" /></head><body><h1>x</h1></body></html>`;
    const { errors } = run(makeSite({ "texas/index.html": bare }));
    expect(errors).toEqual(
      expect.arrayContaining([
        "texas/index.html: expected one non-empty <title>, found 0",
        "texas/index.html: missing meta description",
        "texas/index.html: missing og:title",
        "texas/index.html: missing twitter:card",
      ])
    );
  });

  it("reports JSON-LD that does not parse", () => {
    const dir = makeSite({
      "texas/index.html": page({
        route: "/texas/",
        head: '<script type="application/ld+json">{bad json</script>',
      }),
    });
    expect(
      run(dir).errors.some((error) =>
        error.startsWith("texas/index.html: JSON-LD block 2 does not parse")
      )
    ).toBe(true);
  });

  it("reports links without a trailing slash and broken links", () => {
    const dir = makeSite({
      "index.html": page({
        route: "/",
        body: '<h1>Home</h1><a href="/texas">Texas</a><a href="/kansas/">Kansas</a><img src="/missing.png" />',
      }),
    });
    const { errors } = run(dir);
    expect(errors).toContain("index.html: link /texas is missing its trailing slash");
    expect(errors).toContain("Broken link /kansas/ (in index.html)");
    expect(errors).toContain("Broken link /missing.png (in index.html)");
  });

  it("checks redirect aliases instead of treating them as pages", () => {
    const good = run(makeSite({ "old/index.html": alias("/texas/") }));
    expect(good.errors).toEqual([]);
    expect(good.stats.aliases).toBe(1);

    const broken = run(makeSite({ "old/index.html": alias("/gone/") }));
    expect(broken.errors).toContain(
      "old/index.html: redirects to /gone/, which is not a generated page"
    );

    const listed = run(
      makeSite({ "old/index.html": alias("/texas/") }, { sitemapRoutes: ["/", "/texas/", "/old/"] })
    );
    expect(listed.errors).toContain("old/index.html: noindex page is listed in sitemap.xml");
  });

  it("validates project-pages builds against the base path", () => {
    const base = "https://markhazleton.github.io/Texecon";
    const dir = makeSite(
      {
        "index.html": page({
          route: "/",
          body: '<h1>Home</h1><a href="/Texecon/texas/">Texas</a>',
        }),
        "texas/index.html": page({ route: "/texas/", body: '<h1>Texas</h1><a href="/">Home</a>' }),
      },
      { sitemapBase: base }
    );
    const { errors } = run(dir, { siteBaseUrl: base, basePath: "/Texecon/" });
    expect(errors).toEqual(["texas/index.html: / does not use the base path /Texecon/"]);
  });

  it("warns when a page has no h1", () => {
    const dir = makeSite({
      "texas/index.html": page({ route: "/texas/", body: "<p>No heading</p>" }),
    });
    const result = run(dir);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toContain("texas/index.html: no <h1> in the static HTML");
  });
});
