#!/usr/bin/env node
// Private project commands. Output is counts only, never a name, path or content.
//   build [<name>] [--worker <w>]  build one project, every project of a Worker, or all
//   serve [<name>] [--port 8788]   build <name> when given, then preview .private/out with public/assets
//   version                        print the projects' input hash (X-Deck-Version)
//   routes                         write each Worker's route table from the manifests
//   pages-guard <dir>              fail when any project's path is in a Pages build
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { VaultError } from "../vault/envelope.mjs";
import { BuildError, buildAll, buildProject, writeRoutes } from "./build.mjs";
import { pagesGuard } from "./guard.mjs";
import { serve } from "./serve.mjs";
import { projectsVersion, VersionError } from "./version.mjs";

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

async function build(name, worker) {
  if (name) {
    writeRoutes(repo);
    const r = await buildProject(repo, name);
    console.log(`project: built 1 project, ${r.images} image(s)`);
  } else {
    const r = await buildAll(repo, { worker });
    console.log(
      `project: built ${r.projects} project(s), ${r.images} image(s)`,
    );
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
    console.log(projectsVersion(repo));
  } else if (cmd === "routes") {
    console.log(`project: route tables list ${writeRoutes(repo)} project(s)`);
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
