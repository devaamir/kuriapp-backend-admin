const { Pool } = require('pg');

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 30000,
    idleTimeoutMillis: 30000,
    max: 3
});

pool.on('error', (err) => {
    console.error('Unexpected DB pool error:', err.message);
});

const warmUp = (attemptsLeft = 4) => {
    pool.query('SELECT 1')
        .then(() => console.log('DB connected successfully'))
        .catch(err => {
            if (attemptsLeft > 1) {
                console.warn(`DB not ready, retrying in 5s... (${attemptsLeft - 1} left)`);
                setTimeout(() => warmUp(attemptsLeft - 1), 5000);
            } else {
                console.error('DB connection failed. Check https://console.neon.tech');
            }
        });
};

warmUp();

module.exports = pool;
