/**
 * Build-time PDF generation for every built project whose manifest names a PDF.
 * Serves the built output (`npm run project -- build`), opens each such project
 * in headless Chrome, and uses the deck-stage's @media print styles to produce a
 * clean PDF at its route-table path (and the manifest's PDF path when that is a
 * second file).
 *
 * Requires Chrome/Chromium system libraries. A Chrome launch failure is a
 * hard error: a build that silently ships without the PDF is worse than one
 * that fails.
 */
import { fileURLToPath } from "node:url";
import { projectOutputs } from "./project/outputs.mjs";
import { serve } from "./project/serve.mjs";

const REPO = fileURLToPath(new URL("..", import.meta.url));
const PORT = 4321;
const PROJECTS = projectOutputs(REPO).filter((p) => p.pdf);

let browser;
let server;
try {
  // Same layout as `npm run project -- serve`: the built deck at /, fonts from
  // public/assets at /assets.
  server = await serve(REPO, { port: PORT });
  console.log(`serving the built projects on :${PORT}`);

  const puppeteer = await import("puppeteer");
  browser = await puppeteer.default.launch({
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      // Containers often cap /dev/shm at 64MB, which the renderer blows through
      // on a 16-slide 1920x1080 deck — the frame detaches mid-navigation. Use
      // /tmp for shared memory instead.
      "--disable-dev-shm-usage",
    ],
  });

  for (const [i, project] of PROJECTS.entries()) {
    const page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 1080 });
    await page.goto(`http://localhost:${PORT}${project.url}`, {
      waitUntil: "networkidle0",
      timeout: 30000,
    });

    await page.waitForSelector("deck-stage section", { timeout: 15000 });
    const slideCount = await page.$$eval(
      "deck-stage section",
      (els) => els.length,
    );
    console.log(
      `project ${i + 1} of ${PROJECTS.length} loaded: ${slideCount} slides`,
    );

    // `networkidle0` does not mean the webfonts are ready: a @font-face file is
    // only fetched once a glyph needs it, so Chrome can reach idle, rasterise in
    // fallback type, and embed THAT. Every PDF shipped in Fira Mono for exactly
    // this reason. Waiting on document.fonts settles the swap before page.pdf().
    await page.evaluate(() => document.fonts.ready);

    // fonts.ready also resolves when a face FAILED to load, so assert the faces
    // the deck declares are actually usable. Derived from the stylesheet rather
    // than hardcoded, so a deck edit that renames a family asserts the new name
    // instead of silently passing. Cross-origin sheets (Google
    // Fonts) throw on cssRules and are skipped.
    const missingFaces = await page.evaluate(async () => {
      const declared = [...document.styleSheets]
        .flatMap((sheet) => {
          try {
            return [...sheet.cssRules];
          } catch {
            return [];
          }
        })
        // CSSRule.FONT_FACE_RULE === 5; the constructor name is the modern
        // spelling. Either identifies the rule across Chrome versions.
        .filter(
          (rule) =>
            rule.type === 5 || rule.constructor.name === "CSSFontFaceRule",
        )
        .map((rule) => rule.style.fontFamily.replace(/["']/g, "").trim());

      // load(), not check(). A @font-face file is fetched lazily, so check() is
      // false for a face nothing has needed yet, and fonts.ready only settles
      // loads already pending — together they report a perfectly good font as
      // missing. load() forces the fetch and is what actually guarantees the
      // face is in place before page.pdf().
      const missing = [];
      for (const family of [...new Set(declared)]) {
        try {
          const faces = await document.fonts.load(`1em "${family}"`);
          if (faces.length === 0 || !document.fonts.check(`1em "${family}"`)) {
            missing.push(family);
          }
        } catch {
          missing.push(family);
        }
      }
      return missing;
    });
    if (missingFaces.length > 0) {
      throw new Error(
        `brand fonts failed to load, the PDF would ship in fallback type: ${missingFaces.join(", ")}`,
      );
    }
    console.log("fonts ready: all declared @font-face families loaded");

    const pdf = await page.pdf({
      path: project.pdf,
      width: "1920px",
      height: "1080px",
      printBackground: true,
      preferCSSPageSize: false,
    });

    if (project.pdfAlias) {
      const { copyFile } = await import("node:fs/promises");
      await copyFile(project.pdf, project.pdfAlias);
    }

    console.log(
      `PDF ${i + 1} generated: ${(pdf.byteLength / 1048576).toFixed(1)}MB`,
    );
    await page.close();
  }
} catch (err) {
  if (
    err.message?.includes("Failed to launch") ||
    err.message?.includes("shared libraries")
  ) {
    console.error(
      "Chrome could not launch; install its system libraries to generate the PDF.",
    );
  }
  throw err;
} finally {
  if (browser) await browser.close();
  server?.close();
}
