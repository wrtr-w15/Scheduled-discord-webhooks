const cron = require('node-cron');
const fs = require('fs');
const path = require('path');
const sender = require('./sender');
const logger = require('./logger');

const MESSAGES_FILE = path.join(__dirname, '..', 'messages.json');

function init() {
  const raw = fs.readFileSync(MESSAGES_FILE, 'utf8');
  const jobs = JSON.parse(raw);

  const enabled = jobs.filter((j) => j.enabled);

  // Validate all env vars up front — fail fast before registering any jobs
  const missing = enabled
    .filter((j) => !process.env[j.webhookRef])
    .map((j) => j.webhookRef);

  if (missing.length > 0) {
    const unique = [...new Set(missing)];
    console.error(`ERROR: Missing environment variables: ${unique.join(', ')}`);
    console.error('Set them in your .env file (see .env.example) and restart.');
    process.exit(1);
  }

  for (const job of enabled) {
    if (!cron.validate(job.cron)) {
      console.error(`ERROR: Invalid cron expression for job "${job.id}": "${job.cron}"`);
      process.exit(1);
    }

    cron.schedule(job.cron, () => {
      logger.info(`[${job.id}] Triggered by cron: ${job.cron}`);
      sender.send(job).catch((err) => {
        logger.error(`[${job.id}] Unhandled send error: ${err.message}`);
      });
    });

    logger.info(`[${job.id}] Scheduled: ${job.cron} → ${job.webhookRef}`);
  }

  return { total: jobs.length, enabled: enabled.length };
}

module.exports = { init };
