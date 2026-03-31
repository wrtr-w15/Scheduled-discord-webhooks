const select = require('@inquirer/select').default;
const { messagesMenu } = require('./messages');
const { webhooksMenu } = require('./webhooks');
const { deployMenu } = require('./deploy');

async function main() {
  console.log('\n  Discord Webhook Scheduler\n');

  while (true) {
    const action = await select({
      message: 'Main Menu',
      choices: [
        { name: 'Manage Messages', value: 'messages' },
        { name: 'Manage Webhooks', value: 'webhooks' },
        { name: 'Deploy / PM2', value: 'deploy' },
        { name: 'Exit', value: 'exit' },
      ],
    });

    if (action === 'exit') {
      console.log('Bye.');
      process.exit(0);
    }

    if (action === 'messages') await messagesMenu();
    if (action === 'webhooks') await webhooksMenu();
    if (action === 'deploy') await deployMenu();
  }
}

module.exports = { main };
