const https = require('https');
const logger = require('./logger');

function send(job) {
  return new Promise((resolve, reject) => {
    const webhookUrl = process.env[job.webhookRef];
    if (!webhookUrl) {
      const err = new Error(`Env var "${job.webhookRef}" is not set`);
      logger.error(`[${job.id}] ${err.message}`);
      return reject(err);
    }

    // Deep-clone to avoid mutating the in-memory job object
    const body = JSON.parse(JSON.stringify(job.message));

    // Resolve "auto" timestamps in embeds
    if (Array.isArray(body.embeds)) {
      for (const embed of body.embeds) {
        if (embed.timestamp === 'auto') {
          embed.timestamp = new Date().toISOString();
        }
      }
    }

    // Strip custom_id from link buttons (style 5) — Discord rejects it
    if (Array.isArray(body.components)) {
      for (const row of body.components) {
        if (Array.isArray(row.components)) {
          for (const btn of row.components) {
            if (btn.type === 2 && btn.style === 5) delete btn.custom_id;
          }
        }
      }
    }

    const payload = JSON.stringify(body);
    const url = new URL(webhookUrl + '?wait=true');

    const options = {
      hostname: url.hostname,
      path: url.pathname + url.search,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload),
      },
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        if (res.statusCode === 429) {
          try {
            const parsed = JSON.parse(data);
            logger.warn(`[${job.id}] Rate limited by Discord. Retry after ${parsed.retry_after}s`);
          } catch {
            logger.warn(`[${job.id}] Rate limited by Discord (HTTP 429)`);
          }
          return resolve();
        }

        if (res.statusCode < 200 || res.statusCode >= 300) {
          logger.error(`[${job.id}] Discord returned HTTP ${res.statusCode}: ${data}`);
          return resolve();
        }

        logger.info(`[${job.id}] Message sent successfully`);
        resolve();
      });
    });

    req.on('error', (err) => {
      logger.error(`[${job.id}] Request failed: ${err.message}`);
      reject(err);
    });

    req.write(payload);
    req.end();
  });
}

module.exports = { send };
