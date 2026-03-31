const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const select = require('@inquirer/select').default;

const ROOT = path.join(__dirname, '..', '..', '..');
const ECOSYSTEM = path.join(ROOT, 'ecosystem.config.js');
const APP_NAME = 'discord-scheduler';
const LOG_FILE = path.join(ROOT, 'logs', 'out.log');

function pm2Available() {
  const r = spawnSync('pm2', ['--version'], { stdio: 'pipe' });
  return !r.error;
}

function pm2IsRunning() {
  const r = spawnSync('pm2', ['describe', APP_NAME], { stdio: 'pipe', encoding: 'utf8' });
  if (r.error || r.status !== 0) return false;
  return r.stdout.includes('online') || r.stdout.includes('launched');
}

function pm2Run(...args) {
  spawnSync('pm2', args, { stdio: 'inherit' });
}

function pressEnter() {
  return new Promise((resolve) => {
    const readline = require('readline');
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question('\nPress Enter to continue...', () => { rl.close(); resolve(); });
  });
}

async function deployMenu() {
  if (!pm2Available()) {
    console.log('\n  PM2 is not installed.');
    console.log('  Install it with:  npm install -g pm2\n');
    await pressEnter();
    return;
  }

  while (true) {
    const running = pm2IsRunning();
    const statusLabel = running ? 'online' : 'stopped';

    const action = await select({
      message: `Deploy / PM2  [${APP_NAME}: ${statusLabel}]`,
      choices: [
        { name: 'Status — show process details', value: 'status' },
        { name: running ? 'Reload — apply changes without downtime' : 'Start — launch scheduler', value: 'start' },
        { name: 'Stop', value: 'stop', disabled: !running },
        { name: 'Save PM2 config — persist across reboots', value: 'save' },
        { name: 'Enable autostart — survive server reboots', value: 'startup' },
        { name: 'View recent logs', value: 'logs' },
        { name: 'Back', value: 'back' },
      ],
    });

    if (action === 'back') return;

    if (action === 'status') {
      console.log('');
      pm2Run('describe', APP_NAME);
      await pressEnter();
    } else if (action === 'start') {
      console.log('');
      if (pm2IsRunning()) {
        pm2Run('reload', APP_NAME, '--update-env');
      } else {
        pm2Run('start', ECOSYSTEM);
      }
      await pressEnter();
    } else if (action === 'stop') {
      console.log('');
      pm2Run('stop', APP_NAME);
      await pressEnter();
    } else if (action === 'save') {
      console.log('');
      pm2Run('save');
      console.log('\nPM2 process list saved. The scheduler will restart automatically after a reboot once autostart is enabled.');
      await pressEnter();
    } else if (action === 'startup') {
      console.log('');
      console.log('Running: pm2 startup\n');
      pm2Run('startup');
      console.log('\n--- Copy and run the command above (starts with "sudo env PATH=...") ---');
      console.log('Then run:  npm run tui  → Deploy / PM2 → Save PM2 config');
      await pressEnter();
    } else if (action === 'logs') {
      console.log('');
      if (!fs.existsSync(LOG_FILE)) {
        console.log('No log file found at logs/out.log');
        console.log('Logs are created after the scheduler is started with PM2.');
      } else {
        const content = fs.readFileSync(LOG_FILE, 'utf8');
        const lines = content.trim().split('\n');
        const last = lines.slice(-50).join('\n');
        console.log(`--- Last ${Math.min(50, lines.length)} lines of logs/out.log ---\n`);
        console.log(last);
      }
      await pressEnter();
    }
  }
}

module.exports = { deployMenu };
