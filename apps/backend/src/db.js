const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL ? { rejectUnauthorized: false } : false
});

async function initDB() {
  if (!process.env.DATABASE_URL) {
    console.log('⚠️ DATABASE_URL not set. Running in in-memory mode.');
    return;
  }

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS connected_accounts (
        id SERIAL PRIMARY KEY,
        owner_id TEXT NOT NULL DEFAULT 'legacy',
        provider TEXT NOT NULL DEFAULT 'gmail',
        email TEXT NOT NULL,
        tokens JSONB NOT NULL,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // Migrate existing table safely if owner_id column was missing
    await pool.query(`
      ALTER TABLE connected_accounts
      ADD COLUMN IF NOT EXISTS owner_id TEXT NOT NULL DEFAULT 'legacy';
    `);

    // Drop old single-column unique constraint on email (if it exists)
    await pool.query(`
      ALTER TABLE connected_accounts
      DROP CONSTRAINT IF EXISTS connected_accounts_email_key;
    `);

    // Ensure unique constraint is per (owner_id, email)
    await pool.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_connected_accounts_owner_email
      ON connected_accounts (owner_id, email);
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS email_ai_cache (
        email_id TEXT PRIMARY KEY,
        account_email TEXT,
        urgency TEXT,
        summary JSONB,
        action_items JSONB,
        suggestions JSONB,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS access_requests (
        id SERIAL PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        status TEXT DEFAULT 'pending',
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    console.log('✅ PostgreSQL (Neon) connected & tables ready (with session isolation).');
  } catch (err) {
    console.error('❌ Database Init Error:', err.message);
  }
}

module.exports = { pool, initDB };
