#!/usr/bin/env node

/**
 * Validate the built static site in target/ (or TARGET_DIR). Run after `npm run build`.
 *
 * Environment (all optional; CI sets the first two):
 *   SITE_BASE_URL     Base URL the sitemap was generated with (default: canonical origin).
 *   VITE_BASE_PATH    Vite base path, "/" or "/<repo>/" (default "/").
 *   CANONICAL_ORIGIN  Origin used by canonical URLs (default: https://<CNAME> or https://texecon.com).
 *   TARGET_DIR        Build output directory (default target/).
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { validateSite } from "./site-validation.js";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const targetDir = path.resolve(projectRoot, process.env.TARGET_DIR || "target");

function defaultCanonicalOrigin() {
  for (const cname of [
    path.join(targetDir, "CNAME"),
    path.join(projectRoot, "client/public/CNAME"),
  ]) {
    if (fs.existsSync(cname)) {
      const domain = fs.readFileSync(cname, "utf8").trim();
      if (domain) return `https://${domain}`;
    }
  }
  return "https://texecon.com";
}

const canonicalOrigin = process.env.CANONICAL_ORIGIN || defaultCanonicalOrigin();
const siteBaseUrl = process.env.SITE_BASE_URL || canonicalOrigin;
const basePath = process.env.VITE_BASE_PATH || "/";

console.log(`Validating ${path.relative(projectRoot, targetDir) || "."}/`);
console.log(
  `  sitemap base: ${siteBaseUrl}  canonical origin: ${canonicalOrigin}  base path: ${basePath}`
);

const { errors, warnings, stats } = validateSite({
  targetDir,
  siteBaseUrl,
  canonicalOrigin,
  basePath,
});

for (const warning of warnings) console.warn(`⚠️  ${warning}`);
for (const error of errors) console.error(`❌ ${error}`);

console.log(
  `\n${stats.pages} indexable pages, ${stats.aliases} redirect aliases, ${stats.links} internal links checked: ` +
    `${errors.length} errors, ${warnings.length} warnings`
);

if (process.env.GITHUB_STEP_SUMMARY) {
  const lines = [
    "### Site validation",
    `- ${stats.pages} indexable pages, ${stats.aliases} redirect aliases, ${stats.links} internal links`,
    `- ${errors.length} errors, ${warnings.length} warnings`,
    ...errors.map((error) => `- ❌ ${error}`),
    ...warnings.map((warning) => `- ⚠️ ${warning}`),
  ];
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join("\n")}\n`);
}

process.exit(errors.length ? 1 : 0);
