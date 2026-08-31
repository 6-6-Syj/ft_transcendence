// Seeds ready-to-use, already-verified test accounts so developers can log in
// right after `make dev`, without going through the email-verification flow.
// Idempotent (upsert on the unique email), so it is safe to run on every boot.
//
// Credentials come from USER1_*..USER10_* in .env (checked by
// scripts/check-seed-users.js before the dev stack even starts).
//
// Written in plain CommonJS and run with `node` (no ts-node needed) to keep the
// `make dev` boot fast and dependency-free.
const { PrismaPg } = require('@prisma/adapter-pg');
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

// Same construction as PrismaService: Prisma 7 requires an explicit driver adapter.
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

const NUM_USERS = 10;

const TEST_USERS = Array.from({ length: NUM_USERS }, (_, i) => {
  const n = i + 1;
  return {
    username: process.env[`USER${n}_USERNAME`],
    email: process.env[`USER${n}_EMAIL`],
    password: process.env[`USER${n}_PASSWORD`],
  };
});

async function main() {
  for (const user of TEST_USERS) {
    const passwordHash = await bcrypt.hash(user.password, 12);

    const created = await prisma.user.upsert({
      where: { email: user.email },
    // Re-assert the dev-friendly state in case a previous run changed it.
      update: { passwordHash, emailVerified: true },
      create: {
        username: user.username,
        email: user.email,
        passwordHash,
        emailVerified: true,
      },
    });

    console.log(
      `Seed OK: test user #${created.id} — login with ${user.email} / ${user.password}`,
    );
  }
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());