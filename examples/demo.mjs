import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { existsSync } from "node:fs";
import {
  resolveSessionPaths,
  initSessionFile,
  appendEntry,
  finalizeSessionFile,
} from "../dist/journal/index.js";

const here = dirname(fileURLToPath(import.meta.url));
const distEntry = join(here, "..", "dist", "journal", "index.js");
if (!existsSync(distEntry)) {
  console.error("Build output missing. Run `npm run build` first.");
  process.exit(1);
}

const baseDir = join(here, "..", "demo-out");

const PLACEHOLDER_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAQUlEQVR4nO3OMQ0AIBDA" +
  "wIJ/0WjAAwsk1zT9b/bMrJ3Puh4QEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQELjbAVz9" +
  "AVnVtq0WAAAAAElFTkSuQmCC";

const meta = {
  date: "2026-06-14",
  startTime: "0930",
  timezone: "ET",
  title: "Trade Journal",
};

const entries = [
  {
    time: "09:42",
    timezone: "ET",
    symbol: "NQ",
    tag: "entry",
    side: "long",
    narration:
      "scaling into NQ here on the reclaim of the overnight low, risk is the 23k handle, sizing half for now",
    priceSize: { price: 23010, size: 2, sizeUnit: "contracts" },
    imagePath: "images/0942-nq.png",
  },
  {
    time: "10:05",
    timezone: "ET",
    symbol: "NQ",
    tag: "add",
    side: "long",
    narration:
      "adding to the position, held the 23k handle clean, momentum building into the open range high",
    priceSize: { price: 23055, size: 1, sizeUnit: "contracts" },
    imagePath: "images/1005-nq.png",
  },
  {
    time: "10:31",
    timezone: "ET",
    symbol: "NQ",
    tag: "exit",
    side: "long",
    narration:
      "taking it off into the open range high rejection, locked in the move, felt a little early but rules are rules",
    priceSize: { price: 23140, size: 3, sizeUnit: "contracts" },
    notes: "exited full size",
    imagePath: "images/1031-nq.png",
  },
];

async function main() {
  const paths = resolveSessionPaths(baseDir, meta);
  await initSessionFile(paths, meta);

  const png = Buffer.from(PLACEHOLDER_PNG_BASE64, "base64");
  await mkdir(paths.imagesDir, { recursive: true });

  for (const entry of entries) {
    if (entry.imagePath) {
      const file = entry.imagePath.replace(/^images\//, "");
      await writeFile(join(paths.imagesDir, file), png);
    }
    await appendEntry(paths, entry);
  }

  await finalizeSessionFile(paths, {
    tradeCount: entries.length,
    pnl: "+1.3R on the day",
  });

  console.log(`Demo journal written to: ${paths.sessionFile}`);
  console.log(`Placeholder chart images in: ${paths.imagesDir}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
