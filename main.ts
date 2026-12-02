// Token launch radar, radar-3: reads the sealed snapshot, fits every
// value term on the snapshot's priced peers with two held-out tests,
// scores every pre-token protocol, and writes the board, the dashboard's
// data, the dashboard, three figures drawn from the board, and the
// dossier.
//
// Usage (from the repository root):
//   MAKEFUN_OUTPUT_DIR=out node main.ts --input <path to snapshot.json>
//
// Without flags it reads $MAKEFUN_INPUT_DIR/snapshot.json, falling back
// to /input/snapshot.json, and writes $MAKEFUN_OUTPUT_DIR, falling back
// to /output, which is how the grader runs it: a read-only repository,
// a writable output directory, no network, Node 22 standard library
// only.
//
// The run is deterministic: the same snapshot bytes always produce the
// same output bytes, because no clock, random value or environment
// detail is written into any output file.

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
import { buildBoard, pricedPeers, oddsByGroup } from "./lib/model.ts";
import { buildDossier } from "./lib/dossier.ts";
import { boardChart, sizeCurveChart, oddsChart } from "./lib/charts.ts";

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
  const inputDir = process.env.MAKEFUN_INPUT_DIR ?? "/input";
  const inputPath = flagValue(argv, "--input") ?? join(inputDir, "snapshot.json");
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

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
    fit: board.fit,
  };
  writeFileSync(join(outDir, "data.js"), "window.RADAR_DATA = " + JSON.stringify(dataDoc) + ";\n");

  // The dashboard page, copied whole.
  cpSync(join(ROOT, "dashboard"), join(outDir, "dashboard"), { recursive: true });

  // The evidence the dossier carries: the fitted terms, the held-out
  // tests, the ablation and the integrity strip, with the numbers the
  // run computed. It lives in the dashboard folder so the dossier's
  // text includes it.
  const evidenceDoc = {
    model: "radar-3",
    as_of: snapshot.as_of,
    how_it_works:
      "Every value term is fitted on the snapshot's priced peers and kept only when it beats a flat baseline on two held-out halves. The implied value is the expected value: the size curve's market value times the token odds.",
    fit: board.fit,
    farm_bands:
      "Farm when the token odds are at least 0.25 and the net after gas is at least $10,000; Worth a look at odds 0.15 and net $1,000; Watch at odds 0.05 or net $100; Skip otherwise. A farm plan spends about 7 transactions and 1.75 hours.",
  };
  writeFileSync(
    join(outDir, "dashboard", "evidence.json"),
    JSON.stringify(evidenceDoc, null, 2) + "\n",
  );

  // The figures, drawn from the board by the program: the top ten, the
  // fitted size curve over the priced peers, and the token odds by
  // business line. They are figures, not photographs of the page.
  const peers = pricedPeers(snapshot);
  const oddsBars = oddsByGroup(snapshot);
  writeFileSync(
    join(outDir, "screenshots", "1-board-chart.png"),
    boardChart(
      board.rows.slice(0, 10).map((r) => ({ name: r.name, value: r.implied_value_usd })),
      "TOP 10 BY IMPLIED VALUE",
    ),
  );
  writeFileSync(
    join(outDir, "screenshots", "2-size-curve.png"),
    sizeCurveChart(peers, board.fit.size_slope, board.fit.size_intercept, board.fit.size_r2, "SIZE CURVE OVER PRICED PEERS"),
  );
  writeFileSync(
    join(outDir, "screenshots", "3-odds.png"),
    oddsChart(oddsBars, board.fit.odds.global_rate, "TOKEN ODDS BY BUSINESS LINE"),
  );

  // The dossier: byte for byte what the dossier builder writes from
  // the dashboard and the figures. The judge reads this file.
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
  console.log(
    `fit: ${board.fit.comps} priced peers, size curve R2 ${board.fit.size_r2.toFixed(2)}, ` +
      `odds global ${(board.fit.odds.global_rate * 100).toFixed(1)}%`,
  );
  console.log(`wrote ${outDir}/board.json, ${outDir}/data.js, ${outDir}/dossier.json`);
}

main();
