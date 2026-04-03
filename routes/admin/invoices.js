const express = require('express');

function invoiceRoutes(db) {
  const router = express.Router();

  // POST /api/admin/invoices — create invoice
  router.post('/', (req, res) => {
    const { client_id, amount_cents, due_date, notes } = req.body;

    if (!client_id || !amount_cents || !due_date) {
      return res.status(400).json({ error: 'client_id, amount_cents, and due_date are required' });
    }
    if (!Number.isInteger(amount_cents) || amount_cents <= 0) {
      return res.status(400).json({ error: 'amount_cents must be a positive integer' });
    }

    const client = db.prepare("SELECT id FROM clients WHERE id = ? AND role = 'client'").get(client_id);
    if (!client) {
      return res.status(404).json({ error: 'Client not found' });
    }

    const result = db.prepare(
      `INSERT INTO invoices (client_id, amount_cents, due_date, notes, status)
       VALUES (?, ?, ?, ?, 'pending')`
    ).run(client_id, amount_cents, due_date, notes || null);

    const invoice = db.prepare('SELECT * FROM invoices WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(invoice);
  });

  // GET /api/admin/invoices — list all invoices with optional filters
  router.get('/', (req, res) => {
    const { client_id, status } = req.query;

    const validStatuses = ['pending', 'paid', 'overdue'];
    if (status && !validStatuses.includes(status)) {
      return res.status(400).json({ error: 'status must be pending, paid, or overdue' });
    }

    let sql = `
      SELECT i.*, c.company_name, c.email AS client_email
      FROM invoices i
      JOIN clients c ON c.id = i.client_id
      WHERE 1=1
    `;
    const params = [];

    if (client_id) {
      sql += ' AND i.client_id = ?';
      params.push(client_id);
    }
    if (status) {
      sql += ' AND i.status = ?';
      params.push(status);
    }

    sql += ' ORDER BY i.created_at DESC';

    const invoices = db.prepare(sql).all(...params);
    res.json(invoices);
  });

  // PATCH /api/admin/invoices/:id — update invoice
  router.patch('/:id', (req, res) => {
    const invoice = db.prepare('SELECT * FROM invoices WHERE id = ?').get(req.params.id);
    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' });
    }

    const { status, due_date, notes, paid_date } = req.body;

    const updates = {};

    if (status !== undefined) {
      const validStatuses = ['pending', 'paid', 'overdue'];
      if (!validStatuses.includes(status)) {
        return res.status(400).json({ error: 'status must be pending, paid, or overdue' });
      }
      updates.status = status;

      // Auto-set paid_date when marking as paid
      if (status === 'paid' && !paid_date) {
        updates.paid_date = new Date().toISOString().split('T')[0];
      }
    }

    if (paid_date !== undefined) updates.paid_date = paid_date;
    if (due_date !== undefined) updates.due_date = due_date;
    if (notes !== undefined) updates.notes = notes;

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    const setClauses = Object.keys(updates).map(k => `${k} = ?`).join(', ');
    const values = [...Object.values(updates), req.params.id];
    db.prepare(`UPDATE invoices SET ${setClauses} WHERE id = ?`).run(...values);

    const updated = db.prepare('SELECT * FROM invoices WHERE id = ?').get(req.params.id);
    res.json(updated);
  });

  // DELETE /api/admin/invoices/:id — delete (pending only)
  router.delete('/:id', (req, res) => {
    const invoice = db.prepare('SELECT * FROM invoices WHERE id = ?').get(req.params.id);
    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' });
    }
    if (invoice.status !== 'pending') {
      return res.status(400).json({ error: 'Only pending invoices can be deleted' });
    }

    db.prepare('DELETE FROM invoices WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  });

  return router;
}

module.exports = invoiceRoutes;
