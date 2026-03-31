const select = require('@inquirer/select').default;
const { Separator } = require('@inquirer/select');
const input = require('@inquirer/input').default;
const confirm = require('@inquirer/confirm').default;
const nodeCron = require('node-cron');

const { readMessages, writeMessages } = require('../messages');
const { getWebhooks } = require('../env');
const { embedsMenu } = require('./embeds');
const { editJson, pasteJson } = require('../editor');
const sender = require('../../../src/sender');

// ── Edit job fields ───────────────────────────────────────────────────────────

async function editJobMenu(job, allJobs) {
  let dirty = false;

  while (true) {
    const hasComponents = Array.isArray(job.message.components) && job.message.components.length > 0;

    const action = await select({
      message: `Edit Job: ${job.id}`,
      choices: [
        { name: `ID:          ${job.id}`, value: 'id' },
        { name: `Cron:        ${job.cron}`, value: 'cron' },
        { name: `Webhook ref: ${job.webhookRef}`, value: 'webhookRef' },
        { name: `Content:     ${job.message.content ? job.message.content.slice(0, 40) : '(none)'}`, value: 'content' },
        { name: `Username:    ${job.message.username || '(none)'}`, value: 'username' },
        { name: `Embeds (${(job.message.embeds || []).length})`, value: 'embeds' },
        new Separator(),
        { name: `Edit message JSON in editor${hasComponents ? '  [has components/buttons]' : ''}`, value: 'json' },
        { name: 'Paste message JSON directly', value: 'paste' },
        { name: 'Back', value: 'back' },
      ],
    });

    if (action === 'back') {
      if (dirty) writeMessages(allJobs);
      return;
    }

    if (action === 'id') {
      const newId = await input({
        message: 'New ID:',
        default: job.id,
        validate: (v) => {
          if (!v.trim()) return 'ID cannot be empty';
          if (v.trim() !== job.id && allJobs.find((j) => j.id === v.trim())) return 'ID already exists';
          return true;
        },
      });
      job.id = newId.trim();
      dirty = true;
    } else if (action === 'cron') {
      const val = await input({
        message: 'Cron expression (e.g. "0 9 * * 1" = Mon 9am):',
        default: job.cron,
        validate: (v) => nodeCron.validate(v.trim()) || 'Invalid cron expression',
      });
      job.cron = val.trim();
      dirty = true;
    } else if (action === 'webhookRef') {
      const webhooks = getWebhooks();
      if (webhooks.length === 0) {
        console.log('\nNo webhooks configured. Go to Manage Webhooks to add one.\n');
        continue;
      }
      const ref = await select({
        message: 'Webhook:',
        choices: webhooks.map((w) => ({ name: w.name, value: w.name })),
      });
      job.webhookRef = ref;
      dirty = true;
    } else if (action === 'content') {
      const val = await input({
        message: 'Message content (empty to remove):',
        default: job.message.content || '',
      });
      if (val.trim()) job.message.content = val.trim();
      else delete job.message.content;
      dirty = true;
    } else if (action === 'username') {
      const val = await input({
        message: 'Bot username override (empty to remove):',
        default: job.message.username || '',
      });
      if (val.trim()) job.message.username = val.trim();
      else delete job.message.username;
      dirty = true;
    } else if (action === 'embeds') {
      await embedsMenu(job.message);
      dirty = true;
    } else if (action === 'json') {
      console.log('\nOpening message body in editor. Save and close to apply changes.\n');
      const updated = editJson(job.message, job.id);
      if (updated) {
        job.message = updated;
        dirty = true;
        console.log('Message updated.');
      } else {
        console.log('No changes applied.');
      }
    } else if (action === 'paste') {
      const updated = await pasteJson();
      if (updated) {
        job.message = updated;
        dirty = true;
        console.log('Message updated.');
      } else {
        console.log('No changes applied.');
      }
    }
  }
}

// ── Job actions ───────────────────────────────────────────────────────────────

async function jobActionsMenu(job) {
  while (true) {
    const allJobs = readMessages();
    const liveJob = allJobs.find((j) => j.id === job.id) || job;

    const action = await select({
      message: `Job: ${liveJob.id}  [${liveJob.enabled ? 'ENABLED' : 'DISABLED'}]`,
      choices: [
        { name: liveJob.enabled ? 'Disable' : 'Enable', value: 'toggle' },
        { name: 'Edit', value: 'edit' },
        { name: 'Test Send (send now)', value: 'run' },
        new Separator(),
        { name: 'Delete job', value: 'delete' },
        { name: 'Back', value: 'back' },
      ],
    });

    if (action === 'back') return;

    if (action === 'toggle') {
      liveJob.enabled = !liveJob.enabled;
      writeMessages(allJobs);
      console.log(`Job "${liveJob.id}" ${liveJob.enabled ? 'enabled' : 'disabled'}. Restart scheduler to apply.`);
      job = liveJob;
      continue;
    }

    if (action === 'edit') {
      await editJobMenu(liveJob, allJobs);
      job = liveJob;
      continue;
    }

    if (action === 'run') {
      console.log(`Sending "${liveJob.id}"...`);
      try {
        await sender.send(liveJob);
      } catch (err) {
        console.error(`Failed: ${err.message}`);
      }
      continue;
    }

    if (action === 'delete') {
      const ok = await confirm({ message: `Delete job "${liveJob.id}"?`, default: false });
      if (ok) {
        const updated = allJobs.filter((j) => j.id !== liveJob.id);
        writeMessages(updated);
        console.log(`Job "${liveJob.id}" deleted.`);
        return;
      }
    }
  }
}

// ── Add new job ───────────────────────────────────────────────────────────────

async function addJobMenu() {
  const allJobs = readMessages();
  const webhooks = getWebhooks();

  const id = await input({
    message: 'Job ID (unique, no spaces):',
    validate: (v) => {
      if (!v.trim()) return 'ID cannot be empty';
      if (/\s/.test(v.trim())) return 'No spaces allowed';
      if (allJobs.find((j) => j.id === v.trim())) return `"${v.trim()}" already exists`;
      return true;
    },
  });

  const cron = await input({
    message: 'Cron expression (e.g. "0 9 * * 1" = Mon 9am):',
    validate: (v) => nodeCron.validate(v.trim()) || 'Invalid cron expression',
  });

  let webhookRef;
  if (webhooks.length === 0) {
    console.log('\nNo webhooks configured. Go to Manage Webhooks first, then add a job.\n');
    return;
  } else {
    webhookRef = await select({
      message: 'Webhook:',
      choices: webhooks.map((w) => ({ name: w.name, value: w.name })),
    });
  }

  // Choose how to create the message body
  const mode = await select({
    message: 'How do you want to create the message?',
    choices: [
      { name: 'Form (simple: text + basic embed)', value: 'form' },
      { name: 'Paste JSON directly in terminal', value: 'paste' },
      { name: 'Open JSON template in editor ($EDITOR)', value: 'json' },
    ],
  });

  let message = {};

  if (mode === 'paste') {
    const result = await pasteJson();
    if (!result) {
      console.log('Cancelled.');
      return;
    }
    message = result;
  } else if (mode === 'json') {
    console.log('\nOpening editor with a template. Fill in your Discord webhook JSON body.\n');
    const template = {
      content: '',
      embeds: [
        {
          title: '',
          description: '',
          color: 5814783,
          image: { url: '' },
          footer: { text: '' },
          timestamp: 'auto',
        },
      ],
      components: [],
    };
    const result = editJson(template, id.trim());
    if (!result) {
      console.log('Cancelled.');
      return;
    }
    message = result;
  } else {
    const content = await input({ message: 'Message content (press Enter to skip):' });
    const hasEmbed = await confirm({ message: 'Add an embed?', default: false });

    if (content.trim()) message.content = content.trim();

    if (hasEmbed) {
      const title = await input({ message: '  Embed title:' });
      const description = await input({ message: '  Embed description:' });
      const colorHex = await input({
        message: '  Color hex (e.g. #5865F2, or Enter to skip):',
        validate: (v) => !v.trim() || /^#?[0-9a-fA-F]{6}$/.test(v.trim()) || 'Invalid hex color',
      });

      const embed = {};
      if (title.trim()) embed.title = title.trim();
      if (description.trim()) embed.description = description.trim();
      if (colorHex.trim()) embed.color = parseInt(colorHex.trim().replace('#', ''), 16);
      embed.timestamp = 'auto';

      message.embeds = [embed];
    }

    if (!message.content && !message.embeds) {
      console.log('Cancelled: a message must have content or an embed.');
      return;
    }
  }

  const job = { id: id.trim(), enabled: true, cron: cron.trim(), webhookRef, message };
  allJobs.push(job);
  writeMessages(allJobs);
  console.log(`Job "${job.id}" added. Restart scheduler to activate.`);
}

// ── Messages list menu ────────────────────────────────────────────────────────

async function messagesMenu() {
  while (true) {
    const jobs = readMessages();

    const choices = jobs.map((j) => ({
      name: `${j.enabled ? '●' : '○'} ${j.id.padEnd(28)} ${j.cron.padEnd(16)} ${j.webhookRef}`,
      value: j.id,
    }));

    choices.push(new Separator());
    choices.push({ name: '+ Add new job', value: '__add__' });
    choices.push({ name: 'Back', value: '__back__' });

    const label = jobs.length === 0
      ? 'Manage Messages — (no messages yet)'
      : `Manage Messages — ${jobs.filter((j) => j.enabled).length}/${jobs.length} enabled`;

    const action = await select({ message: label, choices });

    if (action === '__back__') return;
    if (action === '__add__') { await addJobMenu(); continue; }

    const job = jobs.find((j) => j.id === action);
    if (job) await jobActionsMenu(job);
  }
}

module.exports = { messagesMenu };
