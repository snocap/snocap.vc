#!/usr/bin/env node
// Private project commands. Output is counts only, never a name, path or content.
//   build [<name>] [--worker <w>]  build one project, every project of a Worker, or all
//   serve [<name>] [--port 8788]   build <name> when given, then preview .private/out with public/assets
//   version <path> [--worker w]    print the version of the project served at <path> (X-Deck-Version)
//   routes                         write each Worker's route table from the manifests
//   pages-guard <dir>              fail when any project's path is in a Pages build
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { VaultError } from "../vault/envelope.mjs";
import {
  BuildError,
  buildAll,
  buildProject,
  committedVersions,
  routeTables,
  writeRoutes,
} from "./build.mjs";
import { pagesGuard } from "./guard.mjs";
import { serve } from "./serve.mjs";
import { VersionError } from "./version.mjs";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

/** Only messages written for output are printed; anything else could carry a path or content. */
export function errorLine(e) {
  const known =
    e instanceof BuildError ||
    e instanceof VaultError ||
    e instanceof VersionError;
  return `project: ${known ? e.message : `unexpected error (${e?.code ?? "no code"})`}`;
}

function parse(args) {
  const flags = {};
  const positional = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith("--")) flags[args[i].slice(2)] = args[++i];
    else positional.push(args[i]);
  }
  return { flags, positional };
}

/** The committed version of the project a Worker serves at `path`. */
function servedVersion(path, worker) {
  if (!path) throw new BuildError("usage: project version <path>");
  const table = routeTables(repo, committedVersions(repo))[worker] ?? [];
  const entry = table.find((e) => `/${e.output}/` === path);
  if (!entry) throw new BuildError("no project is served at that path");
  if (!entry.version)
    throw new BuildError("the project has no committed version");
  return entry.version;
}

async function build(name, worker) {
  if (name) {
    writeRoutes(repo, committedVersions(repo));
    const r = await buildProject(repo, name);
    console.log(`project: built 1 project, ${r.files} file(s)`);
  } else {
    const r = await buildAll(repo, {
      worker,
      versions: committedVersions(repo),
    });
    console.log(`project: built ${r.projects} project(s), ${r.files} file(s)`);
  }
}

export async function main(argv) {
  const [cmd, ...rest] = argv;
  const { flags, positional } = parse(rest);
  if (cmd === "build") {
    await build(positional[0], flags.worker);
  } else if (cmd === "serve") {
    if (positional[0]) await build(positional[0]);
    const port = Number(flags.port ?? "8788");
    await serve(repo, { port, host: flags.host ?? "127.0.0.1" });
    console.log(`project: serving on port ${port}`);
  } else if (cmd === "version") {
    console.log(servedVersion(positional[0], flags.worker ?? "deck-gate"));
  } else if (cmd === "routes") {
    const n = writeRoutes(repo, committedVersions(repo));
    console.log(`project: route tables list ${n} project(s)`);
  } else if (cmd === "pages-guard") {
    if (!positional[0])
      throw new BuildError("usage: project pages-guard <dir>");
    const r = pagesGuard(repo, resolve(positional[0]));
    if (r.found)
      throw new BuildError(`${r.found} project path(s) are in the Pages build`);
    console.log(
      `project: ${r.checked} project path(s) checked, none in the Pages build`,
    );
  } else {
    throw new BuildError(
      "usage: project <build|serve|version|routes|pages-guard> ...",
    );
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(errorLine(e));
    process.exit(1);
  });
}
