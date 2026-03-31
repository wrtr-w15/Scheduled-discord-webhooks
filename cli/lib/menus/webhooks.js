const select = require('@inquirer/select').default;
const { Separator } = require('@inquirer/select');
const input = require('@inquirer/input').default;
const confirm = require('@inquirer/confirm').default;
const { getWebhooks, maskUrl, setWebhook, deleteWebhook } = require('../env');
const { readMessages } = require('../messages');

async function webhookActionsMenu(webhook) {
  const messages = readMessages();
  const usedBy = messages.filter((j) => j.webhookRef === webhook.name).map((j) => j.id);

  const infoChoices = [
    { name: `Name: ${webhook.name}`, value: 'info', disabled: true },
    { name: `URL:  ${maskUrl(webhook.url)}`, value: 'info2', disabled: true },
    new Separator(),
  ];

  if (usedBy.length > 0) {
    infoChoices.push({ name: `Used by: ${usedBy.join(', ')}`, value: 'used', disabled: true });
    infoChoices.push(new Separator());
  }

  while (true) {
    const action = await select({
      message: `Webhook: ${webhook.name}`,
      choices: [
        ...infoChoices,
        { name: 'Delete webhook', value: 'delete' },
        { name: 'Back', value: 'back' },
      ],
    });

    if (action === 'back') return;

    if (action === 'delete') {
      if (usedBy.length > 0) {
        console.log(`\nWarning: this webhook is used by: ${usedBy.join(', ')}`);
        console.log('These jobs will fail to send until you update their webhookRef.\n');
      }
      const ok = await confirm({ message: `Delete "${webhook.name}"?`, default: false });
      if (ok) {
        deleteWebhook(webhook.name);
        console.log(`Webhook "${webhook.name}" deleted.`);
        return;
      }
    }
  }
}

async function webhooksMenu() {
  while (true) {
    const webhooks = getWebhooks();

    const choices = webhooks.map((w) => ({
      name: `${w.name.padEnd(30)} ${maskUrl(w.url)}`,
      value: w.name,
    }));

    choices.push(new Separator());
    choices.push({ name: '+ Add new webhook', value: '__add__' });
    choices.push({ name: 'Back', value: '__back__' });

    const message = webhooks.length === 0
      ? 'Manage Webhooks — (no webhooks yet)'
      : `Manage Webhooks — ${webhooks.length} configured`;

    const action = await select({ message, choices });

    if (action === '__back__') return;

    if (action === '__add__') {
      const name = await input({
        message: 'Webhook variable name (e.g. WEBHOOK_GENERAL):',
        validate: (v) => {
          const key = v.trim().toUpperCase().replace(/\s+/g, '_');
          if (!key) return 'Name cannot be empty';
          if (!/^WEBHOOK_[A-Z0-9_]+$/.test(key)) return 'Must start with WEBHOOK_ and contain only letters/numbers/underscores';
          if (getWebhooks().find((w) => w.name === key)) return `"${key}" already exists`;
          return true;
        },
        transformer: (v) => v.toUpperCase().replace(/\s+/g, '_'),
      });

      const url = await input({
        message: 'Discord webhook URL:',
        validate: (v) => {
          if (!v.trim()) return 'URL cannot be empty';
          if (!v.trim().startsWith('https://discord.com/api/webhooks/')) return 'Must be a Discord webhook URL';
          return true;
        },
      });

      const key = name.trim().toUpperCase().replace(/\s+/g, '_');
      setWebhook(key, url.trim());
      console.log(`Webhook "${key}" saved to .env`);
      continue;
    }

    const webhook = getWebhooks().find((w) => w.name === action);
    if (webhook) await webhookActionsMenu(webhook);
  }
}

module.exports = { webhooksMenu };
