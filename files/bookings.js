const express = require('express');
const router = express.Router();
const {
  createBooking, confirmPayment, getMyBookings, getBooking,
  getByPnr, cancelBooking, getAllBookings,
} = require('../controllers/bookingController');
const { protect, authorize } = require('../middleware/auth');

router.get('/pnr/:pnr', getByPnr);              // public PNR lookup
router.get('/my', protect, getMyBookings);
router.post('/', protect, createBooking);
router.get('/:id', protect, getBooking);
router.post('/:id/confirm-payment', protect, confirmPayment);
router.post('/:id/cancel', protect, cancelBooking);

// Admin only
router.get('/', protect, authorize('admin'), getAllBookings);

module.exports = router;
