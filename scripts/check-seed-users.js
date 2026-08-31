#!/usr/bin/env node
// Validates the 10 dev seed users (USER1_*..USER10_*) read from .env against
// the same rules enforced by RegisterRequestDTO (backend/src/auth/dto/register-req.dto.ts),
// so an account that could never legally register isn't seeded straight into the DB.
// Runs on the host, before any dev container starts.
const fs = require('fs');
const path = require('path');

const ENV_PATH = path.join(__dirname, '..', '.env');
const NUM_USERS = 10;
const USERNAME_RE = /^[A-Za-z0-9_-]+$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) {
    console.error(`Missing ${filePath}. Copy .env.example to .env and fill it in.`);
    process.exit(1);
  }
  const env = {};
  for (const rawLine of fs.readFileSync(filePath, 'utf8').split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    const [, key, rawValue] = match;
    env[key] = rawValue.trim().replace(/^(['"])(.*)\1$/, '$2');
  }
  return env;
}

function validateUser(n, env) {
  const prefix = `USER${n}`;
  const username = env[`${prefix}_USERNAME`];
  const email = env[`${prefix}_EMAIL`];
  const password = env[`${prefix}_PASSWORD`];
  const errors = [];

  if (!username) {
    errors.push(`${prefix}_USERNAME is not set`);
  } else if (username.length < 3 || username.length > 20) {
    errors.push(`${prefix}_USERNAME "${username}" must be 3-20 characters (got ${username.length})`);
  } else if (!USERNAME_RE.test(username)) {
    errors.push(`${prefix}_USERNAME "${username}" can only contain letters, numbers, "_" and "-"`);
  }

  if (!email) {
    errors.push(`${prefix}_EMAIL is not set`);
  } else if (email.length > 254) {
    errors.push(`${prefix}_EMAIL "${email}" exceeds 254 characters`);
  } else if (!EMAIL_RE.test(email)) {
    errors.push(`${prefix}_EMAIL "${email}" is not a valid email address`);
  }

  if (!password) {
    errors.push(`${prefix}_PASSWORD is not set`);
  } else if (password.length < 12 || password.length > 128) {
    errors.push(`${prefix}_PASSWORD must be 12-128 characters (got ${password.length})`);
  }

  return { username, email, errors };
}

function main() {
  const env = parseEnvFile(ENV_PATH);
  const errors = [];
  const usernamesSeen = new Map();
  const emailsSeen = new Map();

  for (let n = 1; n <= NUM_USERS; n++) {
    const { username, email, errors: userErrors } = validateUser(n, env);
    errors.push(...userErrors);

    if (username) {
      const key = username.toLowerCase();
      if (usernamesSeen.has(key)) {
        errors.push(`USER${n}_USERNAME "${username}" duplicates USER${usernamesSeen.get(key)}_USERNAME`);
      } else {
        usernamesSeen.set(key, n);
      }
    }
    if (email) {
      const key = email.toLowerCase();
      if (emailsSeen.has(key)) {
        errors.push(`USER${n}_EMAIL "${email}" duplicates USER${emailsSeen.get(key)}_EMAIL`);
      } else {
        emailsSeen.set(key, n);
      }
    }
  }

  if (errors.length > 0) {
    console.error(`\nInvalid seed users in .env — review these before running "make dev":\n`);
    for (const err of errors) console.error(`  - ${err}`);
    console.error('');
    process.exit(1);
  }

  console.log(`All ${NUM_USERS} seed users in .env are valid.`);
}

main();
