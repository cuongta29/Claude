const fs = require('node:fs');
const path = require('node:path');

const CONFIG_PATH = process.env.COUNCIL_CONFIG || path.join(__dirname, '..', 'config.json');

function loadConfig() {
  let cfg = {};
  if (fs.existsSync(CONFIG_PATH)) {
    cfg = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  }
  if (process.env.ZALO_BOT_TOKEN) cfg.zaloBotToken = process.env.ZALO_BOT_TOKEN;
  if (process.env.COUNCIL_MOCK === '1') cfg.mock = true;
  cfg.allowFrom = (cfg.allowFrom || []).map(String);
  require('./council').setAddressing(cfg.addressing);
  return cfg;
}

module.exports = { loadConfig, CONFIG_PATH };
