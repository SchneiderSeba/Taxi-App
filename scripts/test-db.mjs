import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const directory = new URL('../supabase/', import.meta.url);
const migrations = (await readdir(new URL('migrations/', directory))).filter(name => name.endsWith('.sql')).sort();
const checkpoint = '20261220025139_secure_reservations_and_payments.sql';
if (!migrations.includes(checkpoint) || !migrations.some(name => name > checkpoint)) {
  throw new Error('Missing security or later migration checkpoint');
}
const db = new PGlite();
const run = async (file) => {
  try {
    await db.exec(await readFile(new URL(file, directory), 'utf8'));
    console.log(`OK ${file}`);
  } catch (error) {
    throw new Error(`Failed ${file}: ${error.message}`, { cause: error });
  }
};
try {
  await run('tests/local-auth-fixture.sql');
  for (const migration of migrations) {
    await run(`migrations/${migration}`);
    if (migration === checkpoint) await run('tests/mvp-security.sql');
  }
  await run('tests/mvp-lifecycle.sql');
  await run('tests/driver-onboarding.sql');
  await run('tests/trip-model.sql');
  await run('tests/expense-read-models.sql');
  await run('tests/fuel-expense-idempotency.sql');
  await run('tests/myadmin-telemetry.sql');
} finally {
  await db.close();
}
