const express = require('express');
const sql = require('mssql');
const recordTransactionPayment = require('./recordTransactionPayment');

module.exports = (pool) => {
  const router = express.Router();

  // Get all transactions
  router.get('/', async (req, res) => {
    try {
      const result = await pool.request()
        .query(`
             SELECT th.*,
               th.Invoice_Date AS Transaction_Date,
               (SELECT COALESCE(SUM(td.Unit_Price), 0) FROM TRANSACTION_DETAILS td WHERE td.Transaction_Header_ID = th.Transaction_Header_ID) AS Total_Amount,
              CASE WHEN s.Status_Name = 'Completed' THEN (SELECT COALESCE(SUM(td.Unit_Price), 0) FROM TRANSACTION_DETAILS td WHERE td.Transaction_Header_ID = th.Transaction_Header_ID) ELSE 0 END AS Paid_Amount,
               (SELECT Payment_Method FROM PAYMENTS pm WHERE pm.Payment_ID = th.Payment_ID) AS Payment_Method,
                 a.Appointment_Date, c.First_Name, c.Last_Name, p.Pet_Name,
                 u.First_Name AS Processed_By_First, u.Last_Name AS Processed_By_Last,
                s.Status_Name
          FROM TRANSACTION_HEADER th
          LEFT JOIN Appointments a ON th.Appointment_ID = a.Appointment_ID
          LEFT JOIN Customers c ON a.Customer_ID = c.Customer_ID
          LEFT JOIN Pets p ON a.Pet_ID = p.Pet_ID
          LEFT JOIN Users u ON th.Processed_By = u.User_ID
          LEFT JOIN Status s ON th.Status_ID = s.Status_ID
          ORDER BY th.Transaction_Header_ID DESC
        `);
      const detailsResult = await pool.request().query(`
        SELECT td.Transaction_Header_ID, td.Transaction_Detail_ID, td.Service_ID,
               td.Unit_Price, srv.Service_Name
        FROM TRANSACTION_DETAILS td
        LEFT JOIN SERVICES srv ON srv.Service_ID = td.Service_ID
        ORDER BY td.Transaction_Header_ID DESC, td.Transaction_Detail_ID
      `);
      const detailsByTransaction = new Map();
      for (const detail of detailsResult.recordset) {
        const details = detailsByTransaction.get(detail.Transaction_Header_ID) || [];
        details.push(detail);
        detailsByTransaction.set(detail.Transaction_Header_ID, details);
      }
      res.json(result.recordset.map(transaction => ({
        ...transaction,
        Details: detailsByTransaction.get(transaction.Transaction_Header_ID) || []
      })));
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // Get transaction by ID
  router.get('/:id', async (req, res) => {
    try {
      const result = await pool.request()
        .input('id', sql.Int, req.params.id)
        .query(`
             SELECT th.*,
               th.Invoice_Date AS Transaction_Date,
               (SELECT COALESCE(SUM(td.Unit_Price), 0) FROM TRANSACTION_DETAILS td WHERE td.Transaction_Header_ID = th.Transaction_Header_ID) AS Total_Amount,
               CASE WHEN s.Status_Name = 'Completed' THEN (SELECT COALESCE(SUM(td.Unit_Price), 0) FROM TRANSACTION_DETAILS td WHERE td.Transaction_Header_ID = th.Transaction_Header_ID) ELSE 0 END AS Paid_Amount,
               (SELECT Payment_Method FROM PAYMENTS pm WHERE pm.Payment_ID = th.Payment_ID) AS Payment_Method,
                 a.Appointment_Date, c.First_Name, c.Last_Name, p.Pet_Name,
                 u.First_Name AS Processed_By_First, u.Last_Name AS Processed_By_Last,
                 s.Status_Name
          FROM TRANSACTION_HEADER th
          LEFT JOIN Appointments a ON th.Appointment_ID = a.Appointment_ID
          LEFT JOIN Customers c ON a.Customer_ID = c.Customer_ID
          LEFT JOIN Pets p ON a.Pet_ID = p.Pet_ID
          LEFT JOIN Users u ON th.Processed_By = u.User_ID
          LEFT JOIN Status s ON th.Status_ID = s.Status_ID
          WHERE th.Transaction_Header_ID = @id
        `);
      
      if (result.recordset.length === 0) {
        return res.status(404).json({ error: 'Transaction not found' });
      }

      // Get transaction details
      const detailsResult = await pool.request()
        .input('id', sql.Int, req.params.id)
        .query(`
          SELECT td.*, srv.Service_Name
          FROM TRANSACTION_DETAILS td
          LEFT JOIN Services srv ON td.Service_ID = srv.Service_ID
          WHERE td.Transaction_Header_ID = @id
        `);

      const transaction = result.recordset[0];
      transaction.Details = detailsResult.recordset;

      res.json(transaction);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // Compatibility endpoint used by existing cashier clients.
  router.get('/:id/payments', async (req, res) => {
    try {
      const result = await pool.request()
        .input('id', sql.Int, req.params.id)
        .query(`
          SELECT th.Status_ID, th.Reference_Num,
                 (SELECT Payment_Method FROM PAYMENTS pm WHERE pm.Payment_ID = th.Payment_ID) AS Payment_Method,
                 CASE WHEN s.Status_Name = 'Completed'
                   THEN (SELECT COALESCE(SUM(td.Unit_Price), 0)
                         FROM TRANSACTION_DETAILS td
                         WHERE td.Transaction_Header_ID = th.Transaction_Header_ID)
                   ELSE 0
                 END AS Amount,
                 th.Amount_Tendered, th.Change_Due, s.Status_Name
          FROM TRANSACTION_HEADER th
          LEFT JOIN STATUS s ON s.Status_ID = th.Status_ID
          WHERE th.Transaction_Header_ID = @id
        `);
      if (result.recordset.length === 0) {
        return res.status(404).json({ error: 'Transaction not found' });
      }

      const transaction = result.recordset[0];
      if (transaction.Status_Name !== 'Completed') return res.json([]);
      res.json([{
        Payment_Method: transaction.Payment_Method,
        Amount: transaction.Amount,
        Amount_Tendered: transaction.Amount_Tendered ?? transaction.Amount,
        Change_Due: transaction.Change_Due ?? 0,
        Reference_Num: transaction.Reference_Num || null
      }]);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // Get transaction by appointment ID
  router.get('/appointment/:appointmentId', async (req, res) => {
    try {
      const result = await pool.request()
        .input('appointmentId', sql.Int, req.params.appointmentId)
        .query(`
             SELECT th.*,
               th.Invoice_Date AS Transaction_Date,
               (SELECT COALESCE(SUM(td.Unit_Price), 0) FROM TRANSACTION_DETAILS td WHERE td.Transaction_Header_ID = th.Transaction_Header_ID) AS Total_Amount,
               CASE WHEN s.Status_Name = 'Completed' THEN (SELECT COALESCE(SUM(td.Unit_Price), 0) FROM TRANSACTION_DETAILS td WHERE td.Transaction_Header_ID = th.Transaction_Header_ID) ELSE 0 END AS Paid_Amount,
               (SELECT Payment_Method FROM PAYMENTS pm WHERE pm.Payment_ID = th.Payment_ID) AS Payment_Method,
                 a.Appointment_Date, c.First_Name, c.Last_Name, p.Pet_Name,
                 u.First_Name AS Processed_By_First, u.Last_Name AS Processed_By_Last,
                 s.Status_Name
          FROM TRANSACTION_HEADER th
          LEFT JOIN Appointments a ON th.Appointment_ID = a.Appointment_ID
          LEFT JOIN Customers c ON a.Customer_ID = c.Customer_ID
          LEFT JOIN Pets p ON a.Pet_ID = p.Pet_ID
          LEFT JOIN Users u ON th.Processed_By = u.User_ID
          LEFT JOIN Status s ON th.Status_ID = s.Status_ID
          WHERE th.Appointment_ID = @appointmentId
        `);
      
      if (result.recordset.length === 0) {
        return res.status(404).json({ error: 'Transaction not found' });
      }

      res.json(result.recordset[0]);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // Create transaction (invoice)
  router.post('/', async (req, res) => {
    try {
      const { appointmentId, processedBy } = req.body;
      if (!appointmentId || !processedBy) {
        return res.status(400).json({ error: 'Appointment ID and processed by are required' });
      }
      const cashMethod = await pool.request()
        .query("SELECT Payment_ID FROM PAYMENTS WHERE Payment_Method = 'Cash'");
      if (cashMethod.recordset.length === 0) {
        return res.status(500).json({ error: 'Cash payment method is missing from the database.' });
      }
      const created = await pool.request()
        .input('Appointment_ID', sql.Int, appointmentId)
        .input('Processed_By', sql.Int, processedBy)
        .input('Payment_ID', sql.Int, cashMethod.recordset[0].Payment_ID)
        .execute('sp_Transaction_Create');
      const header = created.recordset[0];
      const pending = await pool.request().query("SELECT Status_ID FROM STATUS WHERE Status_Name = 'Pending'");
      res.status(201).json({
        Transaction_Header_ID: header.Transaction_Header_ID,
        Service_Invoice_Number: header.Service_Invoice_Number,
        Status_ID: pending.recordset[0].Status_ID
      });
    } catch (error) {
      if (/UQ_TH_APPOINTMENT/i.test(error.message)) {
        return res.status(409).json({ error: 'This appointment already has an invoice.' });
      }
      res.status(error.number === 50000 ? 400 : 500).json({ error: error.message });
    }
  });

  // Update transaction status
  router.put('/:id', async (req, res) => {
    try {
      const { statusId, statusName, paymentId } = req.body;
      const numericStatusId = Number(statusId);
      const numericPaymentId = Number(paymentId);
      let requestedStatusName = String(statusName || '').trim();
      if (!requestedStatusName && Number.isInteger(numericStatusId)) {
        const status = await pool.request()
          .input('statusId', sql.Int, numericStatusId)
          .query('SELECT Status_Name FROM STATUS WHERE Status_ID = @statusId');
        requestedStatusName = status.recordset[0]?.Status_Name || '';
      }
      if (requestedStatusName === 'Completed') {
        const paymentResult = await recordTransactionPayment(
          pool,
          req.params.id,
          numericPaymentId,
          req.body.amountTendered,
          req.body.Reference_Num ?? req.body.referenceNumber
        );
        if (paymentResult.error) {
          return res.status(paymentResult.statusCode).json({ error: paymentResult.error });
        }
        return res.status(paymentResult.statusCode).json(paymentResult.result);
      }

      if (!requestedStatusName) {
        return res.status(400).json({ error: 'A valid transaction status is required.' });
      }
      await pool.request()
        .input('id', sql.Int, req.params.id)
        .input('statusName', sql.VarChar(20), requestedStatusName)
        .input('paymentId', sql.Int, numericPaymentId || null)
        .query(`
          UPDATE TRANSACTION_HEADER
          SET Status_ID = (SELECT Status_ID FROM STATUS WHERE Status_Name = @statusName),
              Payment_ID = COALESCE(@paymentId, Payment_ID),
              Payment_Date = CASE WHEN @statusName = 'Completed' THEN GETDATE() ELSE Payment_Date END
          WHERE Transaction_Header_ID = @id
        `);

      res.json({ success: true, message: 'Transaction updated' });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  return router;
};
