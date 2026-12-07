/**
 * Post-build validation of the static site in target/.
 *
 * Checks the published output against the constitution's routing, crawlability
 * and SEO rules (principles III, VI, VII and VIII):
 * - every sitemap URL has a generated page, and every indexable page is in the sitemap;
 * - each indexable page has one title, a description, one canonical URL that matches its
 *   path, og:url equal to the canonical, and Open Graph / Twitter tags;
 * - redirect alias pages are noindex, point at a real page, and stay out of the sitemap;
 * - internal links use the trailing-slash route shape and resolve to files in target/;
 * - JSON-LD blocks parse.
 *
 * The module only reads files; validate-site.js is the command-line entry point.
 */

import fs from "fs";
import path from "path";
import { JSDOM } from "jsdom";

const SKIPPED_HTML = new Set(["404.html", "bundle-stats.html"]);
const URL_ATTRIBUTES = [
  ["a[href]", "href"],
  ["link[href]", "href"],
  ["script[src]", "src"],
  ["img[src]", "src"],
  ["source[src]", "src"],
];

export function normalizeBasePath(basePath) {
  if (!basePath || basePath === "/") return "/";
  return `/${basePath.replace(/^\/+|\/+$/g, "")}/`;
}

function stripTrailingSlash(value) {
  return value.replace(/\/+$/, "");
}

/** Route path ("/texas/") for a page file relative to the target directory. */
export function routeForFile(relativeFile) {
  const posix = relativeFile.split(path.sep).join("/");
  if (posix === "index.html") return "/";
  return `/${posix.replace(/index\.html$/, "")}`;
}

/** True for a non-root route path that lacks the canonical trailing slash. */
export function violatesRouteShape(routePath) {
  if (routePath === "/" || routePath.endsWith("/")) return false;
  const lastSegment = routePath.split("/").pop();
  return !lastSegment.includes(".");
}

function listHtmlFiles(dir, root = dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "assets" || entry.name.startsWith(".")) continue;
      files.push(...listHtmlFiles(full, root));
    } else if (entry.name.endsWith(".html")) {
      files.push(path.relative(root, full));
    }
  }
  return files;
}

function metaContent(document, selector) {
  return document.querySelector(selector)?.getAttribute("content")?.trim() ?? "";
}

/**
 * Turn a URL found in a page into a path inside target/, or null when it is
 * external or not a file reference.
 */
export function resolveInternalUrl(rawUrl, { basePath, siteOrigins }) {
  if (!rawUrl) return null;
  const url = rawUrl.trim();
  if (!url || url.startsWith("#") || /^(mailto|tel|javascript|data):/i.test(url)) return null;

  let pathname;
  if (/^(?:[a-z]+:)?\/\//i.test(url)) {
    const parsed = new URL(url, "https://placeholder.invalid");
    const origin = siteOrigins.find((candidate) =>
      `${parsed.origin}${parsed.pathname}`.startsWith(candidate)
    );
    if (!origin) return null;
    pathname = `/${`${parsed.origin}${parsed.pathname}`.slice(origin.length).replace(/^\/+/, "")}`;
    return { routePath: pathname, filePath: pathname };
  }
  if (!url.startsWith("/")) return null; // relative links are not produced by the generators

  pathname = url.split(/[?#]/)[0];
  if (basePath !== "/") {
    if (!pathname.startsWith(basePath) && `${pathname}/` !== basePath) {
      return { routePath: pathname, filePath: null, outsideBasePath: true };
    }
    pathname = `/${pathname.slice(basePath.length)}`;
  }
  return { routePath: pathname, filePath: pathname };
}

function fileExistsForRoute(targetDir, routePath) {
  const decoded = decodeURIComponent(routePath);
  const candidate = decoded.endsWith("/")
    ? path.join(targetDir, decoded, "index.html")
    : path.join(targetDir, decoded);
  return fs.existsSync(candidate) && fs.statSync(candidate).isFile();
}

function parseSitemap(xml) {
  return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((match) => match[1]);
}

/**
 * Validate a built site. Returns { errors, warnings, stats }; errors fail CI.
 *
 * @param {object} options
 * @param {string} options.targetDir     Build output directory.
 * @param {string} options.siteBaseUrl   Base URL the sitemap was generated with.
 * @param {string} options.canonicalOrigin Production origin used by canonical URLs.
 * @param {string} [options.basePath]    Vite base path ("/" or "/Repo/").
 */
export function validateSite({ targetDir, siteBaseUrl, canonicalOrigin, basePath = "/" }) {
  const errors = [];
  const warnings = [];
  const base = normalizeBasePath(basePath);
  const sitemapBase = stripTrailingSlash(siteBaseUrl);
  const canonicalBase = stripTrailingSlash(canonicalOrigin);
  const siteOrigins = [...new Set([sitemapBase, canonicalBase])];

  for (const required of ["index.html", "404.html", "sitemap.xml", "robots.txt"]) {
    if (!fs.existsSync(path.join(targetDir, required))) errors.push(`Missing ${required}`);
  }
  if (errors.length) return { errors, warnings, stats: { pages: 0, aliases: 0, links: 0 } };

  // Sitemap: URLs on the configured base, trailing-slash shape, no duplicates, files exist.
  const sitemapRoutes = new Set();
  for (const loc of parseSitemap(fs.readFileSync(path.join(targetDir, "sitemap.xml"), "utf8"))) {
    if (loc !== sitemapBase && !loc.startsWith(`${sitemapBase}/`)) {
      errors.push(`sitemap.xml: ${loc} is not under ${sitemapBase}`);
      continue;
    }
    const routePath = loc === sitemapBase ? "/" : loc.slice(sitemapBase.length);
    if (violatesRouteShape(routePath))
      errors.push(`sitemap.xml: ${loc} is missing its trailing slash`);
    if (sitemapRoutes.has(routePath)) errors.push(`sitemap.xml: ${loc} is listed more than once`);
    sitemapRoutes.add(routePath);
    if (!fileExistsForRoute(targetDir, routePath.endsWith("/") ? routePath : `${routePath}/`)) {
      errors.push(`sitemap.xml: ${loc} has no generated page`);
    }
  }

  const robots = fs.readFileSync(path.join(targetDir, "robots.txt"), "utf8");
  const robotsSitemap = robots.match(/^Sitemap:\s*(\S+)/im)?.[1];
  if (!robotsSitemap) warnings.push("robots.txt: no Sitemap line");
  else if (
    ![sitemapBase, canonicalBase].some((origin) => robotsSitemap === `${origin}/sitemap.xml`)
  ) {
    warnings.push(`robots.txt: Sitemap points to ${robotsSitemap}`);
  }

  const pages = new Map();
  for (const relativeFile of listHtmlFiles(targetDir)) {
    if (SKIPPED_HTML.has(relativeFile)) continue;
    if (!relativeFile.endsWith("index.html")) continue;
    const html = fs.readFileSync(path.join(targetDir, relativeFile), "utf8");
    pages.set(routeForFile(relativeFile), {
      relativeFile,
      document: new JSDOM(html).window.document,
    });
  }

  let aliases = 0;
  let links = 0;
  const brokenLinks = new Map();

  for (const [routePath, { relativeFile, document }] of pages) {
    const where = relativeFile.split(path.sep).join("/");
    const robotsMeta = metaContent(document, 'meta[name="robots"]').toLowerCase();
    const refresh = metaContent(document, 'meta[http-equiv="refresh" i]');
    const canonicals = [...document.querySelectorAll('link[rel="canonical"]')].map((link) =>
      link.getAttribute("href")
    );

    if (robotsMeta.includes("noindex")) {
      aliases += 1;
      if (sitemapRoutes.has(routePath))
        errors.push(`${where}: noindex page is listed in sitemap.xml`);
      const redirect = refresh.match(/url=(.+)$/i)?.[1]?.trim();
      if (redirect) {
        const resolved = resolveInternalUrl(redirect, { basePath: base, siteOrigins });
        if (resolved?.filePath && !pages.has(resolved.filePath)) {
          errors.push(`${where}: redirects to ${redirect}, which is not a generated page`);
        }
      }
      continue;
    }

    if (!sitemapRoutes.has(routePath))
      errors.push(`${where}: indexable page is missing from sitemap.xml`);

    const titles = [...document.querySelectorAll("head title")];
    if (titles.length !== 1 || !titles[0].textContent.trim()) {
      errors.push(`${where}: expected one non-empty <title>, found ${titles.length}`);
    }
    if (!metaContent(document, 'meta[name="description"]'))
      errors.push(`${where}: missing meta description`);

    if (canonicals.length !== 1) {
      errors.push(`${where}: expected one canonical link, found ${canonicals.length}`);
    } else {
      const expected = routePath === "/" ? `${canonicalBase}/` : `${canonicalBase}${routePath}`;
      if (canonicals[0] !== expected)
        errors.push(`${where}: canonical is ${canonicals[0]}, expected ${expected}`);
      const ogUrl = metaContent(document, 'meta[property="og:url"]');
      if (ogUrl !== canonicals[0])
        errors.push(`${where}: og:url (${ogUrl || "missing"}) does not match canonical`);
    }

    for (const property of ["og:title", "og:description", "og:type"]) {
      if (!metaContent(document, `meta[property="${property}"]`))
        errors.push(`${where}: missing ${property}`);
    }
    if (!metaContent(document, 'meta[name="twitter:card"]'))
      errors.push(`${where}: missing twitter:card`);

    document.querySelectorAll('script[type="application/ld+json"]').forEach((script, index) => {
      try {
        JSON.parse(script.textContent);
      } catch (error) {
        errors.push(`${where}: JSON-LD block ${index + 1} does not parse (${error.message})`);
      }
    });

    if (document.querySelectorAll("h1").length === 0)
      warnings.push(`${where}: no <h1> in the static HTML`);

    for (const [selector, attribute] of URL_ATTRIBUTES) {
      for (const element of document.querySelectorAll(selector)) {
        if (
          selector.startsWith("link") &&
          /preconnect|dns-prefetch/.test(element.getAttribute("rel") ?? "")
        )
          continue;
        const raw = element.getAttribute(attribute);
        const resolved = resolveInternalUrl(raw, { basePath: base, siteOrigins });
        if (!resolved) continue;
        links += 1;
        if (resolved.outsideBasePath) {
          errors.push(`${where}: ${raw} does not use the base path ${base}`);
          continue;
        }
        if (selector === "a[href]" && violatesRouteShape(resolved.routePath)) {
          errors.push(`${where}: link ${raw} is missing its trailing slash`);
        }
        const linkTarget =
          resolved.routePath.endsWith("/") || !violatesRouteShape(resolved.routePath)
            ? resolved.filePath
            : `${resolved.filePath}/`;
        if (!fileExistsForRoute(targetDir, linkTarget)) {
          const key = `${raw}`;
          if (!brokenLinks.has(key)) brokenLinks.set(key, new Set());
          brokenLinks.get(key).add(where);
        }
      }
    }
  }

  for (const [url, sources] of brokenLinks) {
    const list = [...sources];
    const shown = list.slice(0, 3).join(", ");
    errors.push(
      `Broken link ${url} (in ${shown}${list.length > 3 ? ` and ${list.length - 3} more` : ""})`
    );
  }

  return { errors, warnings, stats: { pages: pages.size - aliases, aliases, links } };
}
