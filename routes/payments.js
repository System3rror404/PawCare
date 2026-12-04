const express = require('express');
const sql = require('mssql');
const recordTransactionPayment = require('./recordTransactionPayment');

module.exports = (pool) => {
  const router = express.Router();

  router.post('/', async (req, res) => {
    try {
      const transactionId = req.body.Transaction_Header_ID ?? req.body.transactionId;
      const amount = req.body.Amount ?? req.body.amount;
      const paymentMethod = String(req.body.Payment_Method ?? req.body.paymentMethod ?? '').trim();
      const referenceNumber = req.body.Reference_Num ?? req.body.referenceNumber;
      if (!paymentMethod) {
        return res.status(400).json({ error: 'Payment method is required.' });
      }

      const methodResult = await pool.request()
        .input('method', sql.VarChar(30), paymentMethod)
        .query('SELECT Payment_ID FROM PAYMENTS WHERE Payment_Method = @method');
      if (methodResult.recordset.length === 0) {
        return res.status(400).json({ error: 'Unsupported payment method.' });
      }

      const paymentResult = await recordTransactionPayment(
        pool,
        transactionId,
        methodResult.recordset[0].Payment_ID,
        amount,
        referenceNumber
      );
      if (paymentResult.error) {
        return res.status(paymentResult.statusCode).json({ error: paymentResult.error });
      }
      res.status(paymentResult.statusCode).json(paymentResult.result);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  return router;
};
