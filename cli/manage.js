#!/usr/bin/env node
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const fs = require('fs');
const path = require('path');
const readline = require('readline');

const MESSAGES_FILE = path.join(__dirname, '..', 'messages.json');

function readMessages() {
  if (!fs.existsSync(MESSAGES_FILE)) return [];
  return JSON.parse(fs.readFileSync(MESSAGES_FILE, 'utf8'));
}

function writeMessages(messages) {
  fs.writeFileSync(MESSAGES_FILE, JSON.stringify(messages, null, 2) + '\n', 'utf8');
}

function findJob(messages, id) {
  const job = messages.find((j) => j.id === id);
  if (!job) {
    console.error(`Job "${id}" not found.`);
    process.exit(1);
  }
  return job;
}

function cmdList() {
  const messages = readMessages();
  if (messages.length === 0) {
    console.log('No scheduled messages. Use "add" to create one.');
    return;
  }

  const col = (str, len) => String(str).padEnd(len);
  const header = `${col('ID', 28)} ${col('ENABLED', 8)} ${col('CRON', 16)} WEBHOOK_REF`;
  const line = '-'.repeat(header.length);

  console.log(header);
  console.log(line);
  for (const j of messages) {
    console.log(`${col(j.id, 28)} ${col(j.enabled ? 'YES' : 'NO', 8)} ${col(j.cron, 16)} ${j.webhookRef}`);
  }
}

function cmdSetEnabled(id, value) {
  const messages = readMessages();
  const job = findJob(messages, id);
  job.enabled = value;
  writeMessages(messages);
  console.log(`Job "${id}" ${value ? 'enabled' : 'disabled'}. Restart the scheduler to apply.`);
}

function cmdToggle(id) {
  const messages = readMessages();
  const job = findJob(messages, id);
  job.enabled = !job.enabled;
  writeMessages(messages);
  console.log(`Job "${id}" is now ${job.enabled ? 'enabled' : 'disabled'}. Restart the scheduler to apply.`);
}

function cmdRemove(id) {
  const messages = readMessages();
  findJob(messages, id); // validates existence

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  rl.question(`Remove job "${id}"? [y/N] `, (answer) => {
    rl.close();
    if (answer.toLowerCase() === 'y') {
      const updated = messages.filter((j) => j.id !== id);
      writeMessages(updated);
      console.log(`Job "${id}" removed.`);
    } else {
      console.log('Cancelled.');
    }
  });
}

function cmdRun(id) {
  require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
  const sender = require('../src/sender');
  const messages = readMessages();
  const job = findJob(messages, id);

  console.log(`Sending job "${id}" immediately...`);
  sender.send(job)
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(`Failed: ${err.message}`);
      process.exit(1);
    });
}

function prompt(rl, question) {
  return new Promise((resolve) => rl.question(question, resolve));
}

async function cmdAdd() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  try {
    const id = (await prompt(rl, 'Job ID (unique, no spaces): ')).trim();
    if (!id) { console.error('ID is required.'); process.exit(1); }

    const messages = readMessages();
    if (messages.find((j) => j.id === id)) {
      console.error(`Job "${id}" already exists.`);
      process.exit(1);
    }

    const cron = (await prompt(rl, 'Cron expression (e.g. "0 9 * * 1" = Mon 9am): ')).trim();
    const webhookRef = (await prompt(rl, 'Webhook env var name (e.g. WEBHOOK_GENERAL): ')).trim();
    const content = (await prompt(rl, 'Message content (press Enter to skip): ')).trim();

    const hasEmbed = (await prompt(rl, 'Add an embed? [y/N] ')).toLowerCase() === 'y';

    const message = {};
    if (content) message.content = content;

    if (hasEmbed) {
      const title = (await prompt(rl, '  Embed title: ')).trim();
      const description = (await prompt(rl, '  Embed description: ')).trim();
      const colorHex = (await prompt(rl, '  Embed color hex (e.g. #5865F2, or Enter to skip): ')).trim();

      const embed = {};
      if (title) embed.title = title;
      if (description) embed.description = description;
      if (colorHex) embed.color = parseInt(colorHex.replace('#', ''), 16);
      embed.timestamp = 'auto';

      message.embeds = [embed];
    }

    if (!message.content && !message.embeds) {
      console.error('A message must have content or an embed.');
      process.exit(1);
    }

    const job = { id, enabled: true, cron, webhookRef, message };
    messages.push(job);
    writeMessages(messages);

    console.log(`\nJob "${id}" added and enabled. Restart the scheduler to activate it.`);
  } finally {
    rl.close();
  }
}

// ── Main ──────────────────────────────────────────────────────────────────────

const [,, command, arg] = process.argv;

switch (command) {
  case 'list':
    cmdList();
    break;
  case 'toggle':
    if (!arg) { console.error('Usage: manage.js toggle <id>'); process.exit(1); }
    cmdToggle(arg);
    break;
  case 'enable':
    if (!arg) { console.error('Usage: manage.js enable <id>'); process.exit(1); }
    cmdSetEnabled(arg, true);
    break;
  case 'disable':
    if (!arg) { console.error('Usage: manage.js disable <id>'); process.exit(1); }
    cmdSetEnabled(arg, false);
    break;
  case 'remove':
    if (!arg) { console.error('Usage: manage.js remove <id>'); process.exit(1); }
    cmdRemove(arg);
    break;
  case 'run':
    if (!arg) { console.error('Usage: manage.js run <id>'); process.exit(1); }
    cmdRun(arg);
    break;
  case 'add':
    cmdAdd().catch((err) => { console.error(err.message); process.exit(1); });
    break;
  default:
    console.log(`
Discord Webhook Scheduler — CLI

Usage: node cli/manage.js <command> [id]

Commands:
  list              Show all scheduled jobs
  add               Interactively create a new job
  toggle  <id>      Toggle enabled/disabled
  enable  <id>      Enable a job
  disable <id>      Disable a job
  remove  <id>      Remove a job (with confirmation)
  run     <id>      Send a job's message immediately (for testing)

After any change, restart the scheduler:
  npm start   or   pm2 reload discord-scheduler
`);
}
