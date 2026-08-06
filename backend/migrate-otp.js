require('dotenv').config();
const pool = require('./db');

async function migrate() {
    const client = await pool.connect();
    try {
        // Add phone column to users if not exists
        await client.query(`
            ALTER TABLE users
            ADD COLUMN IF NOT EXISTS phone TEXT;
        `);
        console.log('✓ phone column added to users');

        // Add unique index on phone (only for non-null values)
        await client.query(`
            CREATE UNIQUE INDEX IF NOT EXISTS users_phone_unique
            ON users (phone)
            WHERE phone IS NOT NULL;
        `);
        console.log('✓ unique index on users.phone created');

        // Create otps table
        await client.query(`
            CREATE TABLE IF NOT EXISTS otps (
                id SERIAL PRIMARY KEY,
                phone TEXT NOT NULL,
                otp TEXT NOT NULL,
                expires_at TIMESTAMPTZ NOT NULL,
                used BOOLEAN DEFAULT false,
                created_at TIMESTAMPTZ DEFAULT NOW()
            );
        `);
        console.log('✓ otps table created');

        console.log('\nMigration complete!');
    } catch (err) {
        console.error('Migration failed:', err);
        process.exit(1);
    } finally {
        client.release();
        await pool.end();
    }
}

migrate();
