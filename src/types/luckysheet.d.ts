declare module "jquery" {
  const jquery: unknown;
  export default jquery;
}

declare module "luckysheet/dist/plugins/js/plugin.js";

declare module "luckysheet/dist/luckysheet.esm.js" {
  interface LuckysheetInstance {
    create: (options: Record<string, unknown>) => void;
    destroy?: () => void;
  }

  const luckysheet: LuckysheetInstance;
  export default luckysheet;
}

interface Window {
  $?: unknown;
  jQuery?: unknown;
}
