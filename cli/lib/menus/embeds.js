const select = require('@inquirer/select').default;
const { Separator } = require('@inquirer/select');
const input = require('@inquirer/input').default;
const confirm = require('@inquirer/confirm').default;

// ── Field editor ──────────────────────────────────────────────────────────────

async function fieldActionsMenu(embed, fieldIdx) {
  const field = embed.fields[fieldIdx];
  while (true) {
    const action = await select({
      message: `Field: "${field.name}"`,
      choices: [
        { name: `name:   ${field.name}`, value: 'name' },
        { name: `value:  ${field.value}`, value: 'value' },
        { name: `inline: ${field.inline ? 'yes' : 'no'}`, value: 'inline' },
        new Separator(),
        { name: 'Delete field', value: 'delete' },
        { name: 'Back', value: 'back' },
      ],
    });

    if (action === 'back') return;
    if (action === 'name') {
      field.name = await input({ message: 'Field name:', default: field.name });
    } else if (action === 'value') {
      field.value = await input({ message: 'Field value:', default: field.value });
    } else if (action === 'inline') {
      field.inline = await confirm({ message: 'Inline?', default: field.inline ?? false });
    } else if (action === 'delete') {
      const ok = await confirm({ message: 'Delete this field?', default: false });
      if (ok) { embed.fields.splice(fieldIdx, 1); return; }
    }
  }
}

async function fieldsMenu(embed) {
  if (!Array.isArray(embed.fields)) embed.fields = [];

  while (true) {
    const choices = embed.fields.map((f, i) => ({
      name: `${f.name}: ${String(f.value).slice(0, 40)}${f.value?.length > 40 ? '…' : ''} (inline: ${f.inline ? 'yes' : 'no'})`,
      value: i,
    }));

    choices.push(new Separator());
    choices.push({ name: '+ Add field', value: '__add__' });
    choices.push({ name: 'Back', value: '__back__' });

    const action = await select({
      message: `Embed fields (${embed.fields.length})`,
      choices,
    });

    if (action === '__back__') return;

    if (action === '__add__') {
      const name = await input({ message: 'Field name:' });
      const value = await input({ message: 'Field value:' });
      const inline = await confirm({ message: 'Inline?', default: false });
      embed.fields.push({ name, value, inline });
      continue;
    }

    await fieldActionsMenu(embed, action);
  }
}

// ── Single embed editor ───────────────────────────────────────────────────────

async function embedEditMenu(embed) {
  while (true) {
    const colorHex = embed.color != null ? '#' + embed.color.toString(16).padStart(6, '0') : '(none)';

    const action = await select({
      message: `Edit Embed: "${embed.title || '(no title)'}"`,
      choices: [
        { name: `title:       ${embed.title || '(none)'}`, value: 'title' },
        { name: `description: ${embed.description ? embed.description.slice(0, 40) + (embed.description.length > 40 ? '…' : '') : '(none)'}`, value: 'description' },
        { name: `color:       ${colorHex}`, value: 'color' },
        { name: `image:       ${embed.image?.url ? embed.image.url.slice(0, 50) + '…' : '(none)'}`, value: 'image' },
        { name: `footer:      ${embed.footer?.text || '(none)'}`, value: 'footer' },
        { name: `timestamp:   ${embed.timestamp || '(none)'}`, value: 'timestamp' },
        { name: `fields (${(embed.fields || []).length})`, value: 'fields' },
        new Separator(),
        { name: 'Delete this embed', value: 'delete' },
        { name: 'Back', value: 'back' },
      ],
    });

    if (action === 'back') return false;

    if (action === 'title') {
      embed.title = await input({ message: 'Title:', default: embed.title || '' }) || undefined;
    } else if (action === 'description') {
      embed.description = await input({ message: 'Description:', default: embed.description || '' }) || undefined;
    } else if (action === 'color') {
      const val = await input({
        message: 'Color hex (e.g. #5865F2 or empty to remove):',
        default: embed.color != null ? '#' + embed.color.toString(16).padStart(6, '0') : '',
        validate: (v) => {
          if (!v.trim()) return true;
          return /^#?[0-9a-fA-F]{6}$/.test(v.trim()) || 'Enter a valid hex color (e.g. #5865F2)';
        },
      });
      if (val.trim()) {
        embed.color = parseInt(val.trim().replace('#', ''), 16);
      } else {
        delete embed.color;
      }
    } else if (action === 'image') {
      const url = await input({
        message: 'Image URL (empty to remove):',
        default: embed.image?.url || '',
      });
      if (url.trim()) embed.image = { url: url.trim() };
      else delete embed.image;
    } else if (action === 'footer') {
      const text = await input({ message: 'Footer text (empty to remove):', default: embed.footer?.text || '' });
      if (text.trim()) {
        embed.footer = { text: text.trim() };
      } else {
        delete embed.footer;
      }
    } else if (action === 'timestamp') {
      const ts = await select({
        message: 'Timestamp:',
        choices: [
          { name: 'auto (current time when sending)', value: 'auto' },
          { name: 'none', value: '' },
        ],
      });
      if (ts) embed.timestamp = ts;
      else delete embed.timestamp;
    } else if (action === 'fields') {
      await fieldsMenu(embed);
    } else if (action === 'delete') {
      const ok = await confirm({ message: 'Delete this embed?', default: false });
      if (ok) return true; // signal: deleted
    }
  }
}

// ── Embed list ────────────────────────────────────────────────────────────────

async function embedsMenu(message) {
  if (!Array.isArray(message.embeds)) message.embeds = [];

  while (true) {
    const choices = message.embeds.map((e, i) => ({
      name: `Embed ${i + 1}: ${e.title || '(no title)'}`,
      value: i,
    }));

    choices.push(new Separator());
    choices.push({ name: '+ Add embed', value: '__add__' });
    choices.push({ name: 'Back', value: '__back__' });

    const action = await select({
      message: `Embeds (${message.embeds.length})`,
      choices,
    });

    if (action === '__back__') return;

    if (action === '__add__') {
      message.embeds.push({ title: '', timestamp: 'auto', fields: [] });
      await embedEditMenu(message.embeds[message.embeds.length - 1]);
      continue;
    }

    const deleted = await embedEditMenu(message.embeds[action]);
    if (deleted) message.embeds.splice(action, 1);
  }
}

module.exports = { embedsMenu };
