import { mkdir } from "node:fs/promises";
import { basename, join } from "node:path";
import screenshot from "screenshot-desktop";

export interface CaptureChartOptions {
  outDir: string;
  fileBase: string;
  display?: number;
}

export interface CaptureChartResult {
  imagePath: string;
  capturedAt: string;
}

function sanitizeFileBase(fileBase: string): string {
  const cleaned = fileBase.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
  return cleaned.length > 0 ? cleaned : "chart";
}

async function resolveDisplayId(
  display: number | undefined,
): Promise<number | string | undefined> {
  if (display === undefined) {
    return undefined;
  }
  const displays = await screenshot.listDisplays();
  const picked = displays[display];
  return picked ? picked.id : undefined;
}

export async function captureChart(
  opts: CaptureChartOptions,
): Promise<CaptureChartResult> {
  await mkdir(opts.outDir, { recursive: true });

  const fileName = `${sanitizeFileBase(opts.fileBase)}.png`;
  const absPath = join(opts.outDir, fileName);
  const screen = await resolveDisplayId(opts.display);

  await screenshot({ filename: absPath, format: "png", screen });

  const imagePath = `images/${basename(absPath)}`;
  return { imagePath, capturedAt: new Date().toISOString() };
}
