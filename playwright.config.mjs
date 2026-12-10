import {defineConfig} from '@playwright/test';
const port=process.env.PHYSTRIS_TEST_PORT ?? '43781';
const baseURL='http://127.0.0.1:'+port;
export default defineConfig({
  testDir:'./e2e',
  outputDir:'test-results',
  use:{baseURL,screenshot:'only-on-failure'},
  webServer:{command:'npm run build && node scripts/serve.mjs dist',url:baseURL,
    env:{PHYSTRIS_PORT:port},reuseExistingServer:!process.env.CI},
  projects:['chromium','firefox','webkit'].map(browserName=>({name:browserName,use:{browserName}}))
});
