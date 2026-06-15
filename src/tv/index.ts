import { parse } from "node:path";
import { captureChart } from "./screen.js";
import type { CaptureChartOptions, CaptureChartResult } from "./screen.js";

export type { CaptureChartOptions, CaptureChartResult } from "./screen.js";
export { captureChart } from "./screen.js";

export interface ChartContext {
  symbol?: string;
  price?: number;
  timeframe?: string;
}

export interface Screenshot {
  imagePath: string;
  capturedAt: number;
  context: ChartContext;
}

export type CaptureBackend = "cdp" | "screen";

export interface TvCaptureOptions {
  backend: CaptureBackend;
  cdpEndpoint?: string;
  outputDir: string;
  display?: number;
}

export interface TvCapture {
  captureScreenshot(fileName: string): Promise<Screenshot>;
  getContext(): Promise<ChartContext>;
}

function createScreenCapture(options: TvCaptureOptions): TvCapture {
  return {
    async captureScreenshot(fileName: string): Promise<Screenshot> {
      const result: CaptureChartResult = await captureChart({
        outDir: options.outputDir,
        fileBase: parse(fileName).name,
        display: options.display,
      });
      return {
        imagePath: result.imagePath,
        capturedAt: Date.parse(result.capturedAt),
        context: await this.getContext(),
      };
    },

    async getContext(): Promise<ChartContext> {
      // TODO: symbol/price/timeframe enrichment. The screen backend has no
      // cheap source for this; the CDP backend (below) can read it from the
      // live chart. Left empty until that path lands.
      return {};
    },
  };
}

function createCdpCapture(_options: TvCaptureOptions): TvCapture {
  // Future enhancement: chart-only capture via TradingView Desktop over CDP
  // (reuse the `tradingview` MCP pattern: capture_screenshot + quote_get to
  // fill ChartContext). Depends on a local TradingView Desktop with remote
  // debugging enabled, so it is not the open-source default. Not implemented.
  throw new Error("tv: cdp backend not implemented (future enhancement)");
}

export function createTvCapture(options: TvCaptureOptions): TvCapture {
  if (options.backend === "cdp") {
    return createCdpCapture(options);
  }
  return createScreenCapture(options);
}
