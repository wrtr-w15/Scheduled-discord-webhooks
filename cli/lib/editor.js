const { spawnSync } = require('child_process');
const os = require('os');
const fs = require('fs');
const path = require('path');

/**
 * Opens the given object in the system editor ($EDITOR / nano / vim / vi).
 * Returns the parsed JSON after the editor closes, or null if cancelled/invalid.
 */
function editJson(obj, filename = 'message') {
  const tmpFile = path.join(os.tmpdir(), `discord-${filename}-${Date.now()}.json`);
  fs.writeFileSync(tmpFile, JSON.stringify(obj, null, 2), 'utf8');

  const editors = [
    process.env.EDITOR,
    process.env.VISUAL,
    'nano',
    'vim',
    'vi',
  ].filter(Boolean);

  let opened = false;
  for (const editor of editors) {
    const result = spawnSync(editor, [tmpFile], { stdio: 'inherit' });
    if (!result.error) { opened = true; break; }
  }

  if (!opened) {
    console.error('No editor found. Set $EDITOR environment variable (e.g. export EDITOR=nano).');
    try { fs.unlinkSync(tmpFile); } catch {}
    return null;
  }

  const content = fs.readFileSync(tmpFile, 'utf8');
  try { fs.unlinkSync(tmpFile); } catch {}

  try {
    return JSON.parse(content);
  } catch (err) {
    console.error(`Invalid JSON: ${err.message}`);
    return null;
  }
}

/**
 * Collects multiline JSON pasted directly into the terminal.
 * User pastes JSON and types "---" on a new line to finish, or "cancel" to abort.
 * Returns the parsed object, or null if cancelled/invalid.
 */
function pasteJson() {
  return new Promise((resolve) => {
    const readline = require('readline');

    console.log('\nPaste your JSON below.');
    console.log('Type  ---  on a new line when done, or  cancel  to abort:\n');

    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const lines = [];

    rl.on('line', (line) => {
      if (line.trim() === 'cancel') {
        rl.close();
        resolve(null);
        return;
      }
      if (line.trim() === '---') {
        rl.close();
        return;
      }
      lines.push(line);
    });

    rl.on('close', () => {
      const raw = lines.join('\n').trim();
      if (!raw) { resolve(null); return; }
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        console.error(`\nInvalid JSON: ${err.message}`);
        resolve(null);
      }
    });
  });
}

module.exports = { editJson, pasteJson };
