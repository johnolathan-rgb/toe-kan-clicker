const {defineConfig} = require('@playwright/test');
const port = process.env.TOEKAN_PORT || 5177;
const baseURL = 'http://127.0.0.1:' + port;
module.exports = defineConfig({
  testDir:'./tests',testMatch:'*.spec.cjs',workers:1,reporter:'list',
  use:{baseURL,viewport:{width:1280,height:800}},
  webServer:{command:'node scripts/serve.js',url:baseURL,reuseExistingServer:false},
});
