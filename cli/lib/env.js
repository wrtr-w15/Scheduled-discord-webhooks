const fs = require('fs');
const path = require('path');

const ENV_FILE = path.join(__dirname, '..', '..', '.env');

function readLines() {
  if (!fs.existsSync(ENV_FILE)) return [];
  return fs.readFileSync(ENV_FILE, 'utf8').split('\n');
}

function parseEnv() {
  const map = {};
  for (const line of readLines()) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    const value = trimmed.slice(idx + 1).trim();
    map[key] = value;
  }
  return map;
}

function getWebhooks() {
  const env = parseEnv();
  return Object.entries(env)
    .filter(([k]) => k.startsWith('WEBHOOK_'))
    .map(([name, url]) => ({ name, url }));
}

function maskUrl(url) {
  if (!url) return '';
  return url.length > 42 ? url.slice(0, 42) + '...' : url;
}

function setWebhook(name, url) {
  const lines = readLines();
  const key = name.toUpperCase().replace(/\s+/g, '_');
  const newLine = `${key}=${url}`;
  const idx = lines.findIndex((l) => l.trimStart().startsWith(key + '='));

  let updated;
  if (idx !== -1) {
    updated = [...lines.slice(0, idx), newLine, ...lines.slice(idx + 1)];
  } else {
    // Append after last WEBHOOK_ line or at end
    const lastWebhookIdx = lines.reduce((acc, l, i) => {
      return l.trimStart().startsWith('WEBHOOK_') ? i : acc;
    }, -1);
    if (lastWebhookIdx !== -1) {
      updated = [...lines.slice(0, lastWebhookIdx + 1), newLine, ...lines.slice(lastWebhookIdx + 1)];
    } else {
      // File might be empty or no webhooks yet
      updated = lines.length === 1 && lines[0] === '' ? [newLine] : [...lines, newLine];
    }
  }

  // Update process.env so sender works immediately after adding
  process.env[key] = url;

  fs.writeFileSync(ENV_FILE, updated.join('\n'), 'utf8');
}

function deleteWebhook(name) {
  const lines = readLines();
  const updated = lines.filter((l) => !l.trimStart().startsWith(name + '='));
  delete process.env[name];
  fs.writeFileSync(ENV_FILE, updated.join('\n'), 'utf8');
}

module.exports = { getWebhooks, maskUrl, setWebhook, deleteWebhook, parseEnv };
