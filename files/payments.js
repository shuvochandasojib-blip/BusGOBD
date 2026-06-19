const express = require('express');
const router = express.Router();
const {
  bkashCreate, bkashExecute,
  nagadInitiate,
  sslcommerzInit, sslcommerzIpn,
  mockPayment,
} = require('../controllers/paymentController');
const { protect } = require('../middleware/auth');

// bKash
router.post('/bkash/create', protect, bkashCreate);
router.post('/bkash/execute', protect, bkashExecute);

// Nagad
router.post('/nagad/initiate', protect, nagadInitiate);

// SSLCommerz
router.post('/sslcommerz/init', protect, sslcommerzInit);
router.post('/sslcommerz/ipn', sslcommerzIpn); // no auth – callback from gateway

// Dev mock
router.post('/mock', protect, mockPayment);

module.exports = router;
