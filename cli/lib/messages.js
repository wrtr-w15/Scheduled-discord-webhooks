const fs = require('fs');
const path = require('path');

const MESSAGES_FILE = path.join(__dirname, '..', '..', 'messages.json');

function readMessages() {
  if (!fs.existsSync(MESSAGES_FILE)) return [];
  return JSON.parse(fs.readFileSync(MESSAGES_FILE, 'utf8'));
}

function writeMessages(messages) {
  fs.writeFileSync(MESSAGES_FILE, JSON.stringify(messages, null, 2) + '\n', 'utf8');
}

module.exports = { readMessages, writeMessages };
