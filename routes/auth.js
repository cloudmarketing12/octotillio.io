const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

function authRoutes(db) {
  const router = express.Router();

  router.post('/login', async (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required' });
    }

    const client = db.prepare('SELECT * FROM clients WHERE email = ?').get(email);
    if (!client) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const valid = await bcrypt.compare(password, client.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    if (client.status === 'suspended' || client.status === 'cancelled') {
      return res.status(403).json({ error: `Account ${client.status}` });
    }

    const token = jwt.sign(
      { id: client.id, role: client.role },
      process.env.JWT_SECRET,
      { expiresIn: '7d', algorithm: 'HS256' }
    );

    res.json({
      token,
      user: {
        id: client.id,
        email: client.email,
        company_name: client.company_name,
        role: client.role,
        trades: JSON.parse(client.trades),
        status: client.status,
      },
    });
  });

  return router;
}

module.exports = authRoutes;
