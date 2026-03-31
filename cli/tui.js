#!/usr/bin/env node
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const { main } = require('./lib/menus/main');

main().catch((err) => {
  if (err.name === 'ExitPromptError') process.exit(0);
  console.error(err.message);
  process.exit(1);
});
