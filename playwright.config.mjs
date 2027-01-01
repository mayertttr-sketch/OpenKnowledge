import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "e2e",
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:49817",
    viewport: { width: 1440, height: 940 },
    screenshot: "only-on-failure",
  },
  webServer: {
    command:
      "python3 -m http.server 49817 --bind 127.0.0.1 --directory frontend/demo",
    port: 49817,
  },
});
