// Token launch radar: reads the sealed snapshot, scores every pre-token
// protocol with the radar-2 model, and writes the board, the dashboard's
// data, the dashboard, the screenshots and the dossier.
//
// Usage (from the repository root):
//   MAKEFUN_OUTPUT_DIR=out node main.ts --input <path to snapshot.json>
//
// Without flags it reads /input/snapshot.json and writes /output, which is
// how the grader runs it: a read-only repository, a writable output
// directory, no network, Node 22 standard library only.
//
// The run is deterministic: the same snapshot bytes always produce the
// same output bytes, because no clock, random value or environment detail
// is written into any output file.

import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  cpSync,
  rmSync,
  readdirSync,
  existsSync,
} from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-board.ts";
import { buildBoard } from "./lib/model.ts";

const ROOT = dirname(fileURLToPath(import.meta.url));

function flagValue(argv: string[], name: string): string | null {
  const at = argv.indexOf(name);
  if (at >= 0 && at + 1 < argv.length) return argv[at + 1];
  const prefixed = argv.find((a) => a.startsWith(name + "="));
  if (prefixed) return prefixed.slice(name.length + 1);
  return null;
}

function main(): void {
  const argv = process.argv.slice(2);
  const inputPath = flagValue(argv, "--input") ?? "/input/snapshot.json";
  const outDir =
    process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

  const snapshot = JSON.parse(readFileSync(inputPath, "utf8"));
  const board = buildBoard(snapshot);

  // Fresh output directory, so a re-run never mixes stale files in.
  // Clear only the entries inside outDir: the grader owns /output itself
  // and forbids removing it, so never rmSync(outDir) itself.
  if (existsSync(outDir)) {
    for (const entry of readdirSync(outDir)) {
      rmSync(join(outDir, entry), { recursive: true, force: true });
    }
  }
  mkdirSync(join(outDir, "dashboard"), { recursive: true });
  mkdirSync(join(outDir, "screenshots"), { recursive: true });

  // The ranked board: the file the gate reads.
  const boardDoc = {
    as_of: snapshot.as_of,
    floor_usd: snapshot.floor_usd,
    rows: board.rows,
  };
  writeFileSync(join(outDir, "board.json"), JSON.stringify(boardDoc, null, 2) + "\n");

  // The dashboard's data, beside the dashboard folder: the page at
  // dashboard/index.html loads it as ../data.js. It is data, not source,
  // so it stays out of the dossier's text.
  const dataDoc = {
    asOf: snapshot.as_of,
    floorUsd: snapshot.floor_usd,
    totalProtocols: board.total_protocols,
    watchlistCount: board.watchlist_count,
    earlyCount: board.early_count,
    rows: board.rows,
    live: board.live,
  };
  writeFileSync(join(outDir, "data.js"), "window.RADAR_DATA = " + JSON.stringify(dataDoc) + ";\n");

  // The dashboard page and the screenshots, copied whole.
  cpSync(join(ROOT, "dashboard"), join(outDir, "dashboard"), { recursive: true });
  cpSync(join(ROOT, "screenshots"), join(outDir, "screenshots"), { recursive: true });

  // The dossier: byte for byte what the vendored library writes from the
  // dashboard and the screenshots. The judge reads this file.
  const dossier = buildDossier(outDir, { text_max_bytes: 65536 });
  writeFileSync(join(outDir, "dossier.json"), dossier);

  const top = board.rows[0];
  console.log(
    `${board.total_protocols} protocols, ${board.watchlist_count} on the watchlist, ` +
      `${board.rows.length} rows scored (${board.early_count} early, ${board.live_count} live set aside)`,
  );
  console.log(
    `top: ${top.name} $${top.implied_value_usd.toLocaleString("en-US")} ` +
      `(rank 1 of ${board.rows.length})`,
  );
  console.log(`wrote ${outDir}/board.json, ${outDir}/data.js, ${outDir}/dossier.json`);
}

main();
