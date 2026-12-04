const sql = require('mssql');

module.exports = async (pool, transactionId, paymentId, amount, referenceNumber) => {
  const parsedTransactionId = Number(transactionId);
  const parsedPaymentId = Number(paymentId);
  const parsedAmount = Number(amount);
  const reference = String(referenceNumber || '').trim();

  if (!Number.isInteger(parsedTransactionId) || !Number.isInteger(parsedPaymentId)) {
    return { statusCode: 400, error: 'Transaction and payment method are required.' };
  }
  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
    return { statusCode: 400, error: 'A valid payment amount is required.' };
  }

  const totalResult = await pool.request()
    .input('id', sql.Int, parsedTransactionId)
    .query(`
      SELECT COALESCE(SUM(td.Unit_Price), 0) AS Total_Amount, s.Status_Name
      FROM TRANSACTION_HEADER th
      LEFT JOIN TRANSACTION_DETAILS td ON td.Transaction_Header_ID = th.Transaction_Header_ID
      LEFT JOIN STATUS s ON s.Status_ID = th.Status_ID
      WHERE th.Transaction_Header_ID = @id
      GROUP BY th.Transaction_Header_ID, s.Status_Name
    `);
  if (totalResult.recordset.length === 0) {
    return { statusCode: 404, error: 'Transaction not found.' };
  }
  if (totalResult.recordset[0].Status_Name === 'Completed') {
    return { statusCode: 409, error: 'This invoice has already been paid.' };
  }

  const tenderedCents = Math.round(parsedAmount * 100);
  const totalCents = Math.round(Number(totalResult.recordset[0].Total_Amount) * 100);
  if (tenderedCents < totalCents) {
    return { statusCode: 400, error: 'Payment must cover the full amount due.' };
  }
  const paymentMethodResult = await pool.request()
    .input('paymentId', sql.Int, parsedPaymentId)
    .query('SELECT Payment_Method FROM PAYMENTS WHERE Payment_ID = @paymentId');
  if (paymentMethodResult.recordset.length === 0) {
    return { statusCode: 400, error: 'Unsupported payment method.' };
  }
  const isCash = paymentMethodResult.recordset[0].Payment_Method === 'Cash';
  if (!isCash && !reference) {
    return { statusCode: 400, error: 'A reference number is required for non-cash payments.' };
  }
  if (reference.length > 100) {
    return { statusCode: 400, error: 'Reference number cannot exceed 100 characters.' };
  }
  if (!isCash && tenderedCents > totalCents) {
    return { statusCode: 400, error: 'Non-cash payments cannot exceed the amount due.' };
  }

  const completedStatusResult = await pool.request()
    .query("SELECT Status_ID FROM STATUS WHERE Status_Name = 'Completed'");
  if (completedStatusResult.recordset.length === 0) {
    return { statusCode: 500, error: 'Completed status is missing from the database.' };
  }
  const changeDue = isCash ? (tenderedCents - totalCents) / 100 : 0;
  const updateResult = await pool.request()
    .input('id', sql.Int, parsedTransactionId)
    .input('statusId', sql.Int, completedStatusResult.recordset[0].Status_ID)
    .input('paymentId', sql.Int, parsedPaymentId)
    .input('referenceNum', sql.VarChar(100), reference || null)
    .input('amountTendered', sql.Decimal(12, 2), tenderedCents / 100)
    .input('changeDue', sql.Decimal(12, 2), changeDue)
    .query(`
      UPDATE TRANSACTION_HEADER
      SET Status_ID = @statusId,
          Payment_ID = @paymentId,
      Reference_Num = @referenceNum,
          Payment_Date = GETDATE(),
          Amount_Tendered = @amountTendered,
          Change_Due = @changeDue
      OUTPUT INSERTED.Transaction_Header_ID
      WHERE Transaction_Header_ID = @id AND Status_ID <> @statusId
    `);
  if (updateResult.recordset.length === 0) {
    return { statusCode: 409, error: 'This invoice has already been paid.' };
  }

  return {
    statusCode: 200,
    result: {
      success: true,
      message: 'Payment recorded',
      Amount: tenderedCents / 100,
      Balance: 0,
      Change_Due: changeDue,
      Reference_Num: reference || null
    }
  };
};
