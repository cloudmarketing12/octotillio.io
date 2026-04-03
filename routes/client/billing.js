const express = require('express');

function billingRoutes(db) {
  const router = express.Router();

  // GET /api/client/billing/wire-instructions — static wire transfer info
  router.get('/wire-instructions', (req, res) => {
    const memoFormat = (process.env.WIRE_MEMO_FORMAT || 'OCOTILLIO-{client_id}-{month}')
      .replace('{client_id}', req.user.id)
      .replace('{month}', new Date().toISOString().slice(0, 7)); // YYYY-MM

    res.json({
      bank_name: process.env.WIRE_BANK_NAME || '',
      routing_number: process.env.WIRE_ROUTING || '',
      account_number: process.env.WIRE_ACCOUNT || '',
      account_name: process.env.WIRE_ACCOUNT_NAME || '',
      memo: memoFormat,
      instructions: 'Please include the memo reference exactly as shown so your payment is correctly applied to your account.',
    });
  });

  return router;
}

module.exports = billingRoutes;
