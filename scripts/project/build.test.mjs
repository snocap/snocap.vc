import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { deriveKey, generateKey, parseKey } from "../vault/envelope.mjs";
import { projectId } from "../vault/layout.mjs";
import { keyringFromEnv, seal, unseal } from "../vault/vault.mjs";
import {
  BuildError,
  buildAll,
  buildProject,
  committedVersions,
  readManifest,
  ROUTES_DIR,
  routeTables,
} from "./build.mjs";
import { errorLine } from "./cli.mjs";
import { pagesGuard } from "./guard.mjs";
import { projectRoutes } from "./resolve.mjs";
import { projectVersion } from "./version.mjs";
import { resolvePath, resolveRequest } from "./serve.mjs";

const dirs = [];
after(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

function put(root, path, content) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
}

const GATE_TOML = `name = "deck-gate"
routes = [
  { pattern = "example.com/deck*", zone_name = "example.com" }
]
[assets]
directory = "../../../out/deck-gate"
binding = "ASSETS"
`;
const OPEN_TOML = `name = "open"
routes = [
  { pattern = "example.com/open*", zone_name = "example.com" }
]
[assets]
directory = "../../../out/open"
`;

const BUNDLE_PAGE = `<!doctype html>
<html lang="en">
  <head>
    <title>Demo</title>
    <link rel="stylesheet" href="style.css" />
    <link rel="stylesheet" href="https://fonts.example.com/css" />
    <script src="chrome.js"></script>
  </head>
  <body>
    <deck-stage id="root"></deck-stage>
    <script type="module" src="main.jsx"></script>
  </body>
</html>
`;

/** A repo with a deck-gate Worker, an open Worker and the given projects in .private/src. */
function fixture(projects) {
  const repo = mkdtempSync(join(tmpdir(), "project-test-"));
  dirs.push(repo);
  const env = { SITE_CONTENT_KEY: generateKey() };
  const src = join(repo, ".private/src");
  put(src, "workers/deck-gate/wrangler.toml", GATE_TOML);
  put(src, "workers/deck-gate/reserved.json", '["/deck/held"]\n');
  put(src, "workers/link/wrangler.toml", OPEN_TOML.replace(/open/g, "link"));
  put(src, "site/posthog.json", '{ "key": "phc_test" }\n');
  for (const [name, files] of Object.entries(projects)) {
    for (const [path, content] of Object.entries(files))
      put(src, `projects/${name}/${path}`, content);
  }
  return { repo, env, src, derived: deriveKey(parseKey(env.SITE_CONTENT_KEY)) };
}

const bundleProject = (manifest = {}) => ({
  "project.json": JSON.stringify({
    path: "/deck/",
    worker: "deck-gate",
    build: "bundle",
    pdf: "/deck.pdf",
    ...manifest,
  }),
  "index.html": BUNDLE_PAGE,
  "main.jsx": `import { Slide } from "./slides/one.jsx";\nimport { createRoot } from "react-dom/client";\ncreateRoot(document.getElementById("root")).render(<Slide />);\n`,
  "slides/one.jsx": `export const Slide = () => <section style={{ background: "url(assets/bg.jpg)" }}><img src="assets/pic.png" alt="" /></section>;\n`,
  "style.css": `.x { background: url("./assets/bg.jpg"); } @font-face { src: url("/assets/fonts/f.woff2"); }\n`,
  "chrome.js": "window.chrome = 1;\n",
  "assets/pic.png": "png bytes",
  "assets/bg.jpg": "jpg bytes",
  "assets/unused.png": "never referenced",
  "notes.md": "not copied by a bundle",
});

const staticProject = (path = "/deck/demo/") => ({
  "project.json": JSON.stringify({
    path,
    worker: "deck-gate",
    build: "static",
  }),
  "index.html": `<html><head><title>Static</title></head><body><img src="img/a.png" /><a href="more.html">more</a></body></html>\n`,
  "more.html": `<link rel="stylesheet" href="css/site.css" /><p style="background: url(img/a.png)">more</p>\n`,
  "css/site.css": `@font-face { src: url("../fonts/f.woff2"); } .x { background: url(../img/a.png); }\n`,
  "fonts/f.woff2": "wOF2",
  "media/clip.mp4": "mp4 bytes",
  "dist/app.js": "window.prebuilt = 1;\n",
  "docs/index.html": "<p>docs</p>\n",
  "img/a.png": "a",
  "doc.pdf": "%PDF",
});

const out = (repo, rel) => join(repo, ".private/out", rel);
const read = (repo, rel) => readFileSync(out(repo, rel), "utf8");

test("a bundle project builds its entry and copies every other file verbatim under its own name", async () => {
  const { repo, env } = fixture({
    main: bundleProject({ tracking: "demo-id" }),
  });
  await buildProject(repo, "main", { env });
  for (const rel of [
    "assets/pic.png",
    "assets/bg.jpg",
    "assets/unused.png",
    "notes.md",
    "chrome.js",
    "style.css",
  ])
    assert.equal(
      read(repo, `deck-gate/deck/${rel}`),
      readFileSync(join(repo, ".private/src/projects/main", rel), "utf8"),
      rel,
    );
  const js = read(repo, "deck-gate/deck/deck.js");
  assert.ok(js.includes("assets/pic.png") && js.includes("assets/bg.jpg"));
  assert.ok(!existsSync(out(repo, "deck-gate/deck/main.jsx")));
  assert.ok(!existsSync(out(repo, "deck-gate/deck/slides")));
  assert.ok(!existsSync(out(repo, "deck-gate/deck/project.json")));
  const html = read(repo, "deck-gate/deck/index.html");
  assert.match(
    html,
    /<html lang="en" data-pdf="\/deck\.pdf" data-deck-id="demo-id">/,
  );
  assert.ok(
    html.indexOf('src="deck-tracker.js"') < html.indexOf('src="deck.js"'),
  );
  assert.ok(html.indexOf('id="root"') < html.indexOf('src="deck-tracker.js"'));
  assert.ok(html.includes('window.__POSTHOG_KEY = "phc_test"'));
  assert.ok(!html.includes("main.jsx"));
  assert.ok(existsSync(out(repo, "deck-gate/deck/deck-tracker.js")));
});

test("a project without a tracking id gets no tracker, key or deck id", async () => {
  const { repo, env } = fixture({ main: bundleProject() });
  await buildProject(repo, "main", { env });
  const html = read(repo, "deck-gate/deck/index.html");
  for (const s of ["deck-tracker", "__POSTHOG_KEY", "data-deck-id"])
    assert.ok(!html.includes(s), s);
  assert.ok(!existsSync(out(repo, "deck-gate/deck/deck-tracker.js")));
});

test("a throwaway static project is copied verbatim and routed by its Worker's table", async () => {
  const { repo, env, src } = fixture({
    main: bundleProject(),
    demo: staticProject(),
  });
  const r = await buildAll(repo, { env });
  assert.equal(r.projects, 2);
  const files = Object.keys(staticProject()).filter(
    (f) => f !== "project.json",
  );
  for (const rel of files)
    assert.deepEqual(
      readFileSync(out(repo, `deck-gate/deck/demo/${rel}`)),
      readFileSync(join(src, "projects/demo", rel)),
      rel,
    );
  assert.ok(!existsSync(out(repo, "deck-gate/deck/demo/project.json")));
  const table = JSON.parse(
    readFileSync(join(repo, ROUTES_DIR, "deck-gate.json"), "utf8"),
  );
  assert.deepEqual(table, [
    { output: "deck", build: "bundle", folders: [], pdf: "/deck.pdf" },
    { output: "deck/demo", build: "static", folders: ["docs"] },
  ]);
  assert.ok(resolvePath(repo, "/deck/demo/"));
  assert.ok(resolvePath(repo, "/deck/"));
  assert.equal(
    read(repo, "deck-gate/deck/demo/docs/index.html"),
    "<p>docs</p>\n",
  );
  assert.ok(resolvePath(repo, "/deck/demo/docs/"));
  assert.deepEqual(resolveRequest(repo, "/deck/demo/docs", "?x=1"), {
    redirect: "/deck/demo/docs/?x=1",
  });
  assert.equal(resolvePath(repo, "/deck/demo/img/"), null);
});

test("rebuilding an outer project keeps a project nested in its output", async () => {
  const { repo, env } = fixture({
    main: bundleProject(),
    demo: staticProject(),
  });
  await buildAll(repo, { env });
  const before = read(repo, "deck-gate/deck/demo/index.html");
  await buildProject(repo, "main", { env });
  assert.equal(read(repo, "deck-gate/deck/demo/index.html"), before);
});

test("building again leaves nothing of a project whose folder was removed", async () => {
  const { repo, env, src } = fixture({
    main: bundleProject(),
    gone: staticProject("/deck-two/"),
  });
  await buildAll(repo, { env });
  assert.ok(existsSync(out(repo, "deck-gate/deck-two/index.html")));
  rmSync(join(src, "projects/gone"), { recursive: true });
  await buildAll(repo, { env });
  assert.deepEqual(readdirSync(out(repo, "deck-gate")), ["deck"]);
});

/** A static and a bundle project that use files of the shared private folder. */
function sharedFixture() {
  const demo = staticProject();
  demo["index.html"] =
    `<html><head><link rel="stylesheet" href="../../shared/base.css" /></head><body><img src="../../shared/logo.png" /><img src="img/a.png" /></body></html>\n`;
  demo["css/site.css"] = `.x { background: url(../../../shared/logo.png); }\n`;
  demo["app.js"] = `const logo = "../../shared/logo.png";\n`;
  const main = bundleProject();
  main["slides/one.jsx"] =
    `export const Slide = () => <img src="../../shared/photo.jpg" alt="" />;\n`;
  const f = fixture({ main, demo });
  put(f.src, "shared/logo.png", "logo bytes");
  put(f.src, "shared/base.css", "body { margin: 0; }\n");
  put(f.src, "shared/photo.jpg", "photo bytes");
  put(f.src, "shared/unused.png", "shared but unused");
  return f;
}

test("a project's shared files are copied into its own output under opaque names", async () => {
  const { repo, env } = sharedFixture();
  await buildAll(repo, { env });
  const html = read(repo, "deck-gate/deck/demo/index.html");
  const [, logo] = /<img src="([0-9a-f]{16}\.png)"/.exec(html);
  const [, css] = /href="([0-9a-f]{16}\.css)"/.exec(html);
  assert.ok(html.includes('src="img/a.png"'));
  assert.equal(read(repo, `deck-gate/deck/demo/${logo}`), "logo bytes");
  assert.equal(
    read(repo, `deck-gate/deck/demo/${css}`),
    "body { margin: 0; }\n",
  );
  assert.equal(
    read(repo, "deck-gate/deck/demo/css/site.css"),
    `.x { background: url(../${logo}); }\n`,
  );
  assert.equal(
    read(repo, "deck-gate/deck/demo/app.js"),
    `const logo = "${logo}";\n`,
  );
  const js = read(repo, "deck-gate/deck/deck.js");
  const [photo] = /[0-9a-f]{16}\.jpg/.exec(js);
  assert.ok(!js.includes("shared/photo"));
  assert.equal(read(repo, `deck-gate/deck/${photo}`), "photo bytes");
  // Each project gets only what it refers to; nothing shared is served on its own.
  assert.ok(!existsSync(out(repo, `deck-gate/deck/${logo}`)));
  const dir = join(repo, ".private/out/deck-gate");
  const served = readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => readFileSync(join(e.parentPath, e.name), "utf8"))
    .join("\n");
  assert.ok(!served.includes("shared but unused"));
  assert.ok(!existsSync(out(repo, "deck-gate/shared")));
});

test("a missing shared file or any other reference out of a project fails the build", async () => {
  for (const ref of [
    "../../shared/missing.png",
    "../../shared/",
    "../main/assets/pic.png",
    "../../workers/deck-gate/wrangler.toml",
    "../../../package.json",
  ]) {
    const { repo, env, src } = sharedFixture();
    put(src, "projects/demo/more.html", `<img src="${ref}" />\n`);
    await assert.rejects(buildProject(repo, "demo", { env }), BuildError, ref);
    put(
      src,
      "projects/demo/more.html",
      `<img srcset="a.png 1x, ${ref} 2x" src=${ref}>\n`,
    );
    await assert.rejects(buildProject(repo, "demo", { env }), (e) => {
      assert.ok(e instanceof BuildError, ref);
      assert.ok(!/demo|missing|shared\/|wrangler/.test(e.message), e.message);
      return true;
    });
  }
});

test("srcset items and unquoted attributes that name shared files are rewritten too", async () => {
  const { repo, env, src } = sharedFixture();
  put(
    src,
    "projects/demo/more.html",
    `<img srcset="../../shared/logo.png 1x, ../../shared/base.css 2x"><img src=../../shared/logo.png>\n`,
  );
  await buildProject(repo, "demo", { env });
  const html = read(repo, "deck-gate/deck/demo/more.html");
  assert.ok(!html.includes("shared/"), html);
  assert.match(
    html,
    /^<img srcset="[0-9a-f]{16}\.png 1x, [0-9a-f]{16}\.css 2x"><img src=[0-9a-f]{16}\.png>\n$/,
  );
});

test("a script's own ../ imports and strings build, wherever the script sits", async () => {
  const staticFiles = {
    "js/pages/a.js":
      'import { x } from "../lib/x.js";\nfetch("../data.json");\n',
    "js/lib/x.js": "export const x = 1;\n",
    "dist/a.js":
      'if(p.startsWith("../"))p=p.slice(3);import("../../../vendor/y.js");\n',
    "docs/index.html":
      '<script type=module src=../js/pages/a.js></script><script>if(u.startsWith("../"))go("../../../x")</script>\n',
  };
  const demo = { ...staticProject(), ...staticFiles };
  const main = bundleProject();
  main["main.jsx"] =
    'import { Slide } from "./slides/one.jsx";\nimport { createRoot } from "react-dom/client";\ncreateRoot(document.getElementById("root")).render(<Slide />);\n';
  main["slides/one.jsx"] =
    'import { label } from "../lib/b.jsx";\nimport { n } from "../data.js";\nimport { u } from "../../../shared/u.js";\nexport const Slide = () => <p>{label + n + u}</p>;\n';
  main["lib/b.jsx"] = 'export const label = "b";\n';
  main["data.js"] = "export const n = 1;\n";
  const { repo, env, src } = fixture({ main, demo });
  put(src, "shared/u.js", 'export const u = "from shared";\n');
  await buildAll(repo, { env });
  assert.ok(read(repo, "deck-gate/deck/deck.js").includes("from shared"));
  for (const [rel, text] of Object.entries(staticFiles))
    assert.equal(read(repo, `deck-gate/deck/demo/${rel}`), text);
});

const withPdf = (pdf) => {
  const p = staticProject("/deck/demo/");
  p["project.json"] = JSON.stringify({
    path: "/deck/demo/",
    worker: "deck-gate",
    build: "static",
    pdf,
  });
  return p;
};

test("a project's pdf naming a file it ships is served as is, whatever its name", async () => {
  const shipped = withPdf("/deck/demo/files/report.pdf");
  shipped["files/report.pdf"] = "%PDF shipped";
  const { repo, env } = fixture({ main: bundleProject(), demo: shipped });
  await buildAll(repo, { env });
  const table = routeTables(repo)["deck-gate"];
  assert.deepEqual(table, [
    { output: "deck", build: "bundle", folders: [], pdf: "/deck.pdf" },
    {
      output: "deck/demo",
      build: "static",
      folders: ["docs"],
      pdf: "/deck/demo/files/report.pdf",
      ownPdf: true,
    },
  ]);
  assert.deepEqual(
    projectRoutes(table).resolve("/deck/demo/files/report.pdf", ""),
    {
      kind: "asset",
      path: "/deck/demo/files/report.pdf",
    },
  );
  assert.deepEqual(projectRoutes(table).resolve("/deck.pdf", ""), {
    kind: "asset",
    path: "/deck/deck.pdf",
  });
  assert.equal(
    read(repo, "deck-gate/deck/demo/files/report.pdf"),
    "%PDF shipped",
  );
});

test("a pdf with neither a file of that name nor a deck-stage page to print fails the build", () => {
  for (const pdf of ["/deck/demo/report.pdf", "/deck/demo.pdf"]) {
    const p = withPdf(pdf);
    p["demo.pdf"] = "%PDF named after the folder, not the pdf";
    const { repo } = fixture({ demo: p });
    assert.throws(
      () => routeTables(repo),
      /pdf must name a PDF file in its folder, or the project must be a deck-stage page/,
      pdf,
    );
  }
});

test("two projects claiming one path fail the build", () => {
  const { repo } = fixture({
    a: staticProject("/deck/x/"),
    b: staticProject("/deck/x/"),
  });
  assert.throws(() => routeTables(repo), /two projects claim one path/);
});

test("a project whose files fall inside another project's folder fails the build", async () => {
  const { repo, env } = fixture({
    inner: staticProject("/deck/x/docs/"),
    outer: staticProject("/deck/x/"),
  });
  await assert.rejects(buildAll(repo, { env }), /two projects claim one path/);
});

test("a manifest is refused when its Worker cannot serve it as asked", () => {
  const cases = [
    [
      { path: "/deck/", worker: "deck-gate", build: "copy" },
      /needs path, worker and build/,
    ],
    [
      { path: "/deck/", worker: "deck-gate", build: "static", extra: 1 },
      /needs path, worker and build/,
    ],
    [
      { path: "/deck", worker: "deck-gate", build: "static" },
      /needs path, worker and build/,
    ],
    [
      { path: "/deck/", worker: "missing", build: "static" },
      /Worker that does not exist/,
    ],
    [
      { path: "/other/", worker: "deck-gate", build: "static" },
      /not routed to its Worker/,
    ],
    [
      {
        path: "/deck/",
        worker: "deck-gate",
        build: "static",
        pdf: "/other.pdf",
      },
      /not routed to its Worker/,
    ],
    [
      { path: "/link/x/", worker: "link", build: "static" },
      /must say "public": true/,
    ],
    [
      { path: "/deck/held/", worker: "deck-gate", build: "static" },
      /reserved by its Worker/,
    ],
    [
      {
        path: "/deck/",
        worker: "deck-gate",
        build: "static",
        pdf: "/deck//dbl.pdf",
      },
      /needs path, worker and build/,
    ],
  ];
  for (const [manifest, error] of cases) {
    const { repo } = fixture({
      p: { "project.json": JSON.stringify(manifest), "index.html": "" },
    });
    assert.throws(
      () => readManifest(repo, "p"),
      error,
      JSON.stringify(manifest),
    );
  }
  const { repo } = fixture({
    p: {
      "project.json": JSON.stringify({
        path: "/link/x/",
        worker: "link",
        build: "static",
        public: true,
      }),
    },
  });
  assert.equal(readManifest(repo, "p").worker, "link");
});

test("a Worker that does not serve .private/out/<worker> fronts no project", () => {
  const { repo, src } = fixture({
    p: {
      "project.json": JSON.stringify({
        path: "/deck/",
        worker: "deck-gate",
        build: "static",
      }),
    },
  });
  put(
    src,
    "workers/deck-gate/wrangler.toml",
    GATE_TOML.replace("../../../out/deck-gate", "../dist"),
  );
  assert.throws(() => readManifest(repo, "p"), /serves no project files/);
});

test("a bundle page needs exactly one module entry", async () => {
  const p = bundleProject();
  p["index.html"] = BUNDLE_PAGE.replace(
    '<script type="module" src="main.jsx"></script>',
    "",
  );
  const { repo, env } = fixture({ main: p });
  await assert.rejects(buildProject(repo, "main", { env }), BuildError);
});

test("build errors name no project, path or content", async () => {
  const p = bundleProject();
  p["slides/one.jsx"] = "export const Slide = () => <section>secret words";
  const { repo, env } = fixture({ main: p });
  await assert.rejects(buildProject(repo, "main", { env }), (e) => {
    assert.ok(e instanceof BuildError);
    assert.ok(!/main|one\.jsx|secret/.test(e.message), e.message);
    return true;
  });
  const err = Object.assign(
    new Error("ENOENT: /x/.private/src/projects/main/index.html"),
    { code: "ENOENT" },
  );
  assert.equal(errorLine(err), "project: unexpected error (ENOENT)");
});

test("the Pages guard finds a project path in a Pages build from the sealed manifests alone", () => {
  const { repo, env } = fixture({ demo: staticProject("/deck/demo/") });
  execFileSync("git", ["init", "-q"], { cwd: repo });
  const ring = keyringFromEnv(env);
  // Seal the fixture: unseal an empty vault, then put the sources back and seal.
  const saved = join(repo, "saved");
  execFileSync("cp", ["-a", join(repo, ".private/src"), saved]);
  unseal(repo, ring);
  execFileSync("cp", ["-a", `${saved}/.`, join(repo, ".private/src")]);
  seal(repo, ring);
  rmSync(join(repo, ".private"), { recursive: true });
  const dist = join(repo, "dist");
  assert.throws(() => pagesGuard(repo, dist, { env }), /no Pages build/);
  put(dist, "index.html", "home");
  assert.deepEqual(pagesGuard(repo, dist, { env }), { checked: 1, found: 0 });
  put(dist, "deck/demo.html", "x");
  assert.deepEqual(pagesGuard(repo, dist, { env }), { checked: 1, found: 1 });
  rmSync(join(dist, "deck/demo.html"));
  put(dist, "deck/demo/index.html", "x");
  assert.deepEqual(pagesGuard(repo, dist, { env }), { checked: 1, found: 1 });
});

test("a project folder not named in lowercase words fails the build with a count", async () => {
  const { repo, env } = fixture({
    main: bundleProject(),
    My_Demo: staticProject("/deck/mine/"),
  });
  await assert.rejects(
    buildAll(repo, { env }),
    /^Error: 1 project folder\(s\) are not named in lowercase words$/,
  );
});

test("a path's version is its project's: the PDF's owner, else the longest output it is under", () => {
  const { versionFor } = projectRoutes([
    { output: "deck", pdf: "/deck.pdf", version: "v-outer" },
    { output: "deck/inner", pdf: "/deck/inner.pdf", version: "v-inner" },
  ]);
  assert.equal(versionFor("/deck.pdf"), "v-outer");
  assert.equal(versionFor("/deck/x.png"), "v-outer");
  assert.equal(versionFor("/deck"), "v-outer");
  assert.equal(versionFor("/deck/inner.pdf"), "v-inner");
  assert.equal(versionFor("/deck/inner"), "v-inner");
  assert.equal(versionFor("/deck/inner/a/b.png"), "v-inner");
  assert.equal(versionFor("/deck/innerx/"), "v-outer");
  assert.equal(versionFor("/deckx"), undefined);
});

test("the route table carries each project's version from the lookup it is given", () => {
  const { repo } = fixture({ main: bundleProject() });
  assert.equal(routeTables(repo)["deck-gate"][0].version, undefined);
  assert.equal(
    routeTables(repo, (name) => `v-${name}`)["deck-gate"][0].version,
    "v-main",
  );
});

test("a committed project's version is found from its name with the key, and none without it", () => {
  const { repo, env, derived } = fixture({
    demo: staticProject("/deck/demo/"),
    draft: staticProject("/deck/draft/"),
  });
  const git = (...a) => execFileSync("git", a, { cwd: repo, stdio: "pipe" });
  git("init", "-q");
  const ring = keyringFromEnv(env);
  const saved = join(repo, "saved");
  execFileSync("cp", ["-a", join(repo, ".private/src"), saved]);
  rmSync(join(saved, "projects/draft"), { recursive: true });
  unseal(repo, ring);
  execFileSync("cp", ["-a", `${saved}/.`, join(repo, ".private/src")]);
  seal(repo, ring);
  rmSync(saved, { recursive: true });
  git("add", "vault");
  git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "x");
  const versions = committedVersions(repo, env);
  assert.equal(
    versions("demo"),
    projectVersion(repo, projectId(derived, "demo")),
  );
  assert.equal(versions("draft"), undefined);
  assert.equal(committedVersions(repo, {})("demo"), undefined);
});
