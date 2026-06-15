declare module "screenshot-desktop" {
  export interface Display {
    id: number | string;
    name: string;
  }

  export interface ScreenshotOptions {
    filename?: string;
    format?: "png" | "jpg";
    screen?: number | string;
    linuxLibrary?: "scrot" | "imagemagick";
  }

  interface Screenshot {
    (options: { filename: string } & ScreenshotOptions): Promise<string>;
    (options?: ScreenshotOptions): Promise<Buffer>;
    listDisplays(): Promise<Display[]>;
    all(options?: ScreenshotOptions): Promise<Buffer[]>;
  }

  const screenshot: Screenshot;
  export default screenshot;
}
