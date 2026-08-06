const express = require('express');
const router = express.Router();
const pool = require('../db');

// GET all users (with pagination)
router.get('/', async (req, res) => {
    const { includeInactive, page = 1, limit = 20 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    
    try {
        let query, countQuery;
        
        if (includeInactive === 'true') {
            query = `SELECT id, name, email, phone, role, status, unique_code, avatar, is_dummy, last_login 
                     FROM users WHERE role != 'admin' 
                     ORDER BY created_at DESC LIMIT $1 OFFSET $2`;
            countQuery = `SELECT COUNT(*) FROM users WHERE role != 'admin'`;
        } else {
            query = `SELECT id, name, email, phone, role, status, unique_code, avatar, is_dummy, last_login 
                     FROM users WHERE role != 'admin' AND status != 'inactive' 
                     ORDER BY created_at DESC LIMIT $1 OFFSET $2`;
            countQuery = `SELECT COUNT(*) FROM users WHERE role != 'admin' AND status != 'inactive'`;
        }
        
        const result = await pool.query(query, [parseInt(limit), offset]);
        const totalResult = await pool.query(countQuery);
        
        const total = parseInt(totalResult.rows[0].count);
        const totalPages = Math.ceil(total / parseInt(limit));
        const hasMore = parseInt(page) < totalPages;
        
        res.json({
            data: result.rows.map(u => ({ ...u, uniqueCode: u.unique_code, isDummy: u.is_dummy })),
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total,
                totalPages,
                hasMore
            }
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, error: 'Server error' });
    }
});

// CREATE user
router.post('/', async (req, res) => {
    const { name, email, phone, password, role, isDummy } = req.body;
    if (!name || !phone)
        return res.status(400).json({ success: false, error: 'Name and phone are required' });

    try {
        // Check phone uniqueness
        const existingPhone = await pool.query(`SELECT id FROM users WHERE phone=$1`, [phone]);
        if (existingPhone.rows.length > 0)
            return res.status(400).json({ success: false, error: 'A user with this phone number already exists' });

        // Check email uniqueness only if email provided
        if (email) {
            const existingEmail = await pool.query(`SELECT id FROM users WHERE email=$1`, [email]);
            if (existingEmail.rows.length > 0)
                return res.status(400).json({ success: false, error: 'A user with this email already exists' });
        }

        const id = 'u_' + Date.now();
        const uniqueCode = '#' + Math.random().toString(36).substr(2, 6).toUpperCase();
        const avatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=random&color=fff`;
        // Generate dummy email if not provided (needed for unique constraint)
        const resolvedEmail = email || `${id}@dummy.local`;

        const result = await pool.query(
            `INSERT INTO users (id, name, email, phone, password, role, status, unique_code, avatar, is_dummy, last_login)
             VALUES ($1,$2,$3,$4,$5,$6,'active',$7,$8,$9,'Never')
             RETURNING *`,
            [id, name, resolvedEmail, phone, password || null, role || 'member', uniqueCode, avatar, isDummy || false]
        );
        const u = result.rows[0];
        res.status(201).json({ ...u, uniqueCode: u.unique_code, isDummy: u.is_dummy });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, error: 'Server error' });
    }
});

// UPDATE user
router.put('/:id', async (req, res) => {
    const { id } = req.params;
    const { name, email, phone, password, role, status } = req.body;
    try {
        // Check phone uniqueness if being updated
        if (phone) {
            const existingPhone = await pool.query(`SELECT id FROM users WHERE phone=$1 AND id!=$2`, [phone, id]);
            if (existingPhone.rows.length > 0)
                return res.status(400).json({ success: false, error: 'A user with this phone number already exists' });
        }

        const result = await pool.query(
            `UPDATE users SET
               name = COALESCE($1, name),
               email = COALESCE($2, email),
               phone = COALESCE($3, phone),
               password = COALESCE($4, password),
               role = COALESCE($5, role),
               status = COALESCE($6, status)
             WHERE id = $7 RETURNING *`,
            [name, email, phone, password, role, status, id]
        );
        if (result.rows.length === 0)
            return res.status(404).json({ success: false, error: 'User not found' });
        const u = result.rows[0];
        res.json({ ...u, uniqueCode: u.unique_code, isDummy: u.is_dummy });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, error: 'Server error' });
    }
});

// DELETE user (soft delete)
router.delete('/:id', async (req, res) => {
    const { id } = req.params;
    try {
        const userCheck = await pool.query(`SELECT id FROM users WHERE id=$1`, [id]);
        if (userCheck.rows.length === 0)
            return res.status(404).json({ success: false, error: 'User not found' });

        // Check active kuris
        const kuriCheck = await pool.query(
            `SELECT id, name, status FROM kuris WHERE (status='active' OR status='pending') AND (member_ids @> $1 OR admin_id=$2)`,
            [JSON.stringify([id]), id]
        );
        if (kuriCheck.rows.length > 0) {
            return res.status(400).json({
                success: false,
                error: 'You are an active Kuri member. Please contact the administrator to proceed.',
                activeKuris: kuriCheck.rows
            });
        }

        await pool.query(
            `UPDATE users SET status='inactive', deactivated_at=$1 WHERE id=$2`,
            [new Date().toISOString(), id]
        );
        res.json({ success: true, message: 'Account deactivated successfully' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, error: 'Server error' });
    }
});

module.exports = router;
