const Booking = require('../models/Booking');
const { asyncHandler } = require('../middleware/error');
const axios = require('axios');

// ============================================================
// bKash Payment Gateway (Tokenized)
// Docs: https://developer.bka.sh/docs
// ============================================================

let bkashToken = null;
let bkashTokenExpiry = null;

const getBkashToken = async () => {
  if (bkashToken && bkashTokenExpiry > Date.now()) return bkashToken;

  const { data } = await axios.post(
    `${process.env.BKASH_BASE_URL}/tokenized/checkout/token/grant`,
    {
      app_key: process.env.BKASH_APP_KEY,
      app_secret: process.env.BKASH_APP_SECRET,
    },
    {
      headers: {
        username: process.env.BKASH_USERNAME,
        password: process.env.BKASH_PASSWORD,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
    }
  );

  bkashToken = data.id_token;
  bkashTokenExpiry = Date.now() + (data.expires_in - 60) * 1000;
  return bkashToken;
};

// @route  POST /api/payments/bkash/create
// @desc   Create bKash payment
// @access Private
exports.bkashCreate = asyncHandler(async (req, res) => {
  const { bookingId, amount, callbackURL } = req.body;

  const token = await getBkashToken();

  const { data } = await axios.post(
    `${process.env.BKASH_BASE_URL}/tokenized/checkout/create`,
    {
      mode: '0011',
      payerReference: req.user.phone,
      callbackURL: callbackURL || `${process.env.FRONTEND_URL}/payment/bkash/callback`,
      amount: String(amount),
      currency: 'BDT',
      intent: 'sale',
      merchantInvoiceNumber: bookingId,
    },
    {
      headers: {
        Authorization: token,
        'X-APP-Key': process.env.BKASH_APP_KEY,
        'Content-Type': 'application/json',
      },
    }
  );

  if (data.statusCode !== '0000') {
    return res.status(400).json({ success: false, message: data.statusMessage });
  }

  res.json({
    success: true,
    bkashURL: data.bkashURL,
    paymentID: data.paymentID,
  });
});

// @route  POST /api/payments/bkash/execute
// @desc   Execute bKash payment after user confirms
// @access Private
exports.bkashExecute = asyncHandler(async (req, res) => {
  const { paymentID, bookingId } = req.body;

  const token = await getBkashToken();
  const { data } = await axios.post(
    `${process.env.BKASH_BASE_URL}/tokenized/checkout/execute`,
    { paymentID },
    {
      headers: {
        Authorization: token,
        'X-APP-Key': process.env.BKASH_APP_KEY,
        'Content-Type': 'application/json',
      },
    }
  );

  if (data.statusCode !== '0000') {
    return res.status(400).json({ success: false, message: data.statusMessage });
  }

  // Update booking
  await Booking.findByIdAndUpdate(bookingId, {
    paymentStatus: 'Paid',
    status: 'Confirmed',
    transactionId: data.trxID,
    paymentTime: new Date(),
  });

  res.json({
    success: true,
    message: 'Payment successful via bKash.',
    transactionId: data.trxID,
  });
});

// ============================================================
// Nagad Payment Gateway
// Docs: https://nagad.com.bd/developer
// ============================================================

// @route  POST /api/payments/nagad/initiate
// @desc   Initiate Nagad payment
// @access Private
exports.nagadInitiate = asyncHandler(async (req, res) => {
  const { bookingId, amount } = req.body;

  // In production: implement proper Nagad request signature (RSA encryption)
  // Reference: https://nagad.com.bd/developer
  const { data } = await axios.post(
    `${process.env.NAGAD_BASE_URL}/api/dfs/check-out/initialize/${process.env.NAGAD_MERCHANT_ID}/${bookingId}`,
    {
      dateTime: new Date().toISOString(),
      sensitiveData: Buffer.from(
        JSON.stringify({ merchantId: process.env.NAGAD_MERCHANT_ID, orderId: bookingId, amount, currencyCode: '050' })
      ).toString('base64'),
      signature: 'SIGNATURE_PLACEHOLDER', // implement RSA signing
    }
  );

  res.json({ success: true, callBackUrl: data.callBackUrl, paymentReferenceId: data.paymentReferenceId });
});

// ============================================================
// SSL Commerz (popular Bangladeshi payment gateway)
// ============================================================

// @route  POST /api/payments/sslcommerz/init
// @desc   Initiate SSLCommerz payment
// @access Private
exports.sslcommerzInit = asyncHandler(async (req, res) => {
  const { bookingId, amount, customerName, customerPhone, customerEmail } = req.body;

  const params = new URLSearchParams({
    store_id: process.env.SSLCOMMERZ_STORE_ID,
    store_passwd: process.env.SSLCOMMERZ_STORE_PASS,
    total_amount: amount,
    currency: 'BDT',
    tran_id: bookingId,
    success_url: `${process.env.FRONTEND_URL}/payment/success`,
    fail_url: `${process.env.FRONTEND_URL}/payment/fail`,
    cancel_url: `${process.env.FRONTEND_URL}/payment/cancel`,
    cus_name: customerName,
    cus_phone: customerPhone,
    cus_email: customerEmail || 'noemail@busgobd.com',
    cus_add1: 'Bangladesh',
    cus_city: 'Dhaka',
    cus_country: 'Bangladesh',
    product_name: 'Bus Ticket',
    product_category: 'Travel',
    product_profile: 'non-physical-goods',
    shipping_method: 'NO',
  });

  const { data } = await axios.post(
    'https://sandbox.sslcommerz.com/gwprocess/v4/api.php',
    params.toString(),
    { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
  );

  if (data.status !== 'SUCCESS') {
    return res.status(400).json({ success: false, message: data.failedreason });
  }

  res.json({ success: true, GatewayPageURL: data.GatewayPageURL, sessionkey: data.sessionkey });
});

// @route  POST /api/payments/sslcommerz/ipn
// @desc   SSL Commerz IPN (Instant Payment Notification) callback
// @access Public (called by SSLCommerz)
exports.sslcommerzIpn = asyncHandler(async (req, res) => {
  const { tran_id, status, val_id, amount, store_amount } = req.body;

  if (status === 'VALID' || status === 'VALIDATED') {
    await Booking.findByIdAndUpdate(tran_id, {
      paymentStatus: 'Paid',
      status: 'Confirmed',
      transactionId: val_id,
      paymentTime: new Date(),
    });
    return res.json({ success: true });
  }

  await Booking.findByIdAndUpdate(tran_id, { paymentStatus: 'Failed', status: 'Cancelled' });
  res.json({ success: false });
});

// @route  POST /api/payments/mock
// @desc   Mock payment for development/testing
// @access Private
exports.mockPayment = asyncHandler(async (req, res) => {
  const { bookingId, method } = req.body;

  if (process.env.NODE_ENV === 'production') {
    return res.status(403).json({ success: false, message: 'Mock payment not available in production.' });
  }

  const transactionId = 'MOCK-' + Date.now();
  const booking = await Booking.findByIdAndUpdate(bookingId, {
    paymentStatus: 'Paid',
    status: 'Confirmed',
    transactionId,
    paymentMethod: method || 'bKash',
    paymentTime: new Date(),
  }, { new: true });

  if (!booking) return res.status(404).json({ success: false, message: 'Booking not found.' });

  res.json({
    success: true,
    message: 'Mock payment successful.',
    transactionId,
    booking: { pnr: booking.pnr, bookingId: booking.bookingId, status: booking.status },
  });
});
