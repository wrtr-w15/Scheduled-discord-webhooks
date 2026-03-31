require('dotenv').config();

const fs = require('fs');
const path = require('path');
const scheduler = require('./scheduler');
const logger = require('./logger');

const MESSAGES_FILE = path.join(__dirname, '..', 'messages.json');

if (!fs.existsSync(MESSAGES_FILE)) {
  console.error('ERROR: messages.json not found. Create it based on the README.');
  process.exit(1);
}

try {
  JSON.parse(fs.readFileSync(MESSAGES_FILE, 'utf8'));
} catch (err) {
  console.error(`ERROR: messages.json is invalid JSON: ${err.message}`);
  process.exit(1);
}

const { total, enabled } = scheduler.init();

logger.info(`Scheduler started: ${enabled}/${total} jobs active`);
