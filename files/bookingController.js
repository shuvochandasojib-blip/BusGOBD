const Booking = require('../models/Booking');
const Schedule = require('../models/Schedule');
const User = require('../models/User');
const { asyncHandler } = require('../middleware/error');
const { sendBookingConfirmationEmail } = require('../utils/email');

const CONVENIENCE_FEE_PER_SEAT = 30; // BDT

// @route  POST /api/bookings
// @desc   Create a new booking
// @access Private
exports.createBooking = asyncHandler(async (req, res) => {
  const {
    scheduleId, passengers, seats, contactPhone, contactEmail,
    paymentMethod, boardingPoint, droppingPoint, couponCode,
  } = req.body;

  // --- Validate schedule ---
  const schedule = await Schedule.findById(scheduleId).populate('operator');
  if (!schedule || !schedule.isActive) {
    return res.status(404).json({ success: false, message: 'Schedule not found or inactive.' });
  }

  // --- Validate seats ---
  const unavailableSeats = [];
  for (const seatNum of seats) {
    const seat = schedule.seats.find(s => s.seatNumber === seatNum);
    if (!seat) { unavailableSeats.push(seatNum); continue; }
    if (seat.isBooked) { unavailableSeats.push(seatNum); }
  }
  if (unavailableSeats.length > 0) {
    return res.status(409).json({
      success: false,
      message: `Seats already booked: ${unavailableSeats.join(', ')}`,
    });
  }

  // --- Pricing ---
  const seatCount = seats.length;
  const baseFare = schedule.price * seatCount;
  const convenienceFee = CONVENIENCE_FEE_PER_SEAT * seatCount;

  // Coupon logic (extend as needed)
  let discount = 0;
  if (couponCode === 'EID2025') discount = Math.round(baseFare * 0.15);

  const totalAmount = baseFare + convenienceFee - discount;

  // --- Create booking ---
  const booking = await Booking.create({
    user: req.user.id,
    schedule: scheduleId,
    operator: schedule.operator._id,
    passengers,
    seats,
    contactPhone,
    contactEmail,
    paymentMethod,
    boardingPoint: boardingPoint || (schedule.boardingPoints[0]?.name || ''),
    droppingPoint: droppingPoint || (schedule.droppingPoints[0]?.name || ''),
    baseFare,
    convenienceFee,
    discount,
    totalAmount,
    from: schedule.from,
    to: schedule.to,
    journeyDate: schedule.date,
    departureTime: schedule.departureTime,
    arrivalTime: schedule.arrivalTime,
    paymentStatus: 'Pending',
    couponCode,
  });

  // --- Mark seats as booked ---
  for (const seatNum of seats) {
    const seat = schedule.seats.find(s => s.seatNumber === seatNum);
    if (seat) {
      seat.isBooked = true;
      seat.bookedBy = req.user.id;
      seat.bookingId = booking._id;
      seat.isLocked = false;
      // Set gender from matching passenger
      const passenger = passengers.find(p => p.seatNumber === seatNum);
      if (passenger) seat.gender = passenger.gender;
    }
  }
  schedule.availableSeats = Math.max(0, schedule.availableSeats - seatCount);
  await schedule.save();

  // --- Add booking to user ---
  await User.findByIdAndUpdate(req.user.id, { $push: { bookings: booking._id } });

  // --- Send confirmation email (non-blocking) ---
  if (contactEmail) {
    sendBookingConfirmationEmail(contactEmail, booking).catch(err =>
      console.error('Email error:', err.message)
    );
  }

  res.status(201).json({
    success: true,
    message: 'Booking created. Awaiting payment confirmation.',
    data: booking,
  });
});

// @route  POST /api/bookings/:id/confirm-payment
// @desc   Confirm payment after gateway callback
// @access Private
exports.confirmPayment = asyncHandler(async (req, res) => {
  const { transactionId, paymentStatus } = req.body;

  const booking = await Booking.findById(req.params.id);
  if (!booking) return res.status(404).json({ success: false, message: 'Booking not found.' });
  if (booking.user.toString() !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Access denied.' });
  }

  booking.transactionId = transactionId;
  booking.paymentStatus = paymentStatus === 'success' ? 'Paid' : 'Failed';
  booking.status = paymentStatus === 'success' ? 'Confirmed' : 'Cancelled';
  booking.paymentTime = new Date();
  await booking.save();

  if (paymentStatus !== 'success') {
    // Release seats
    const schedule = await Schedule.findById(booking.schedule);
    if (schedule) {
      for (const seatNum of booking.seats) {
        const seat = schedule.seats.find(s => s.seatNumber === seatNum);
        if (seat) { seat.isBooked = false; seat.bookedBy = null; seat.bookingId = null; }
      }
      schedule.availableSeats += booking.seats.length;
      await schedule.save();
    }
  }

  res.json({ success: true, message: `Payment ${paymentStatus}.`, data: booking });
});

// @route  GET /api/bookings/my
// @desc   Get all bookings of logged-in user
// @access Private
exports.getMyBookings = asyncHandler(async (req, res) => {
  const { status, page = 1, limit = 10 } = req.query;
  const query = { user: req.user.id };
  if (status) query.status = status;

  const bookings = await Booking.find(query)
    .populate('operator', 'name shortCode color')
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(Number(limit));

  const total = await Booking.countDocuments(query);

  res.json({
    success: true,
    count: bookings.length,
    total,
    page: Number(page),
    pages: Math.ceil(total / limit),
    data: bookings,
  });
});

// @route  GET /api/bookings/:id
// @desc   Get a specific booking (own or admin)
// @access Private
exports.getBooking = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id)
    .populate('operator', 'name shortCode color contact')
    .populate('user', 'name phone email');

  if (!booking) return res.status(404).json({ success: false, message: 'Booking not found.' });
  if (booking.user._id.toString() !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Access denied.' });
  }

  res.json({ success: true, data: booking });
});

// @route  GET /api/bookings/pnr/:pnr
// @desc   Get booking by PNR (public ticket lookup)
// @access Public
exports.getByPnr = asyncHandler(async (req, res) => {
  const booking = await Booking.findOne({ pnr: req.params.pnr.toUpperCase() })
    .populate('operator', 'name shortCode color');

  if (!booking) return res.status(404).json({ success: false, message: 'No booking found for this PNR.' });

  // Return limited info for public lookup
  res.json({
    success: true,
    data: {
      pnr: booking.pnr,
      bookingId: booking.bookingId,
      from: booking.from,
      to: booking.to,
      journeyDate: booking.journeyDate,
      departureTime: booking.departureTime,
      seats: booking.seats,
      status: booking.status,
      paymentStatus: booking.paymentStatus,
      operator: booking.operator,
      totalAmount: booking.totalAmount,
    },
  });
});

// @route  POST /api/bookings/:id/cancel
// @desc   Cancel a booking
// @access Private
exports.cancelBooking = asyncHandler(async (req, res) => {
  const { reason } = req.body;
  const booking = await Booking.findById(req.params.id);

  if (!booking) return res.status(404).json({ success: false, message: 'Booking not found.' });
  if (booking.user.toString() !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Access denied.' });
  }
  if (['Cancelled', 'Completed'].includes(booking.status)) {
    return res.status(400).json({ success: false, message: `Booking is already ${booking.status}.` });
  }

  // Check cancellation window (4 hours before departure)
  const journeyDateTime = new Date(booking.journeyDate);
  const [hours, minutes] = (booking.departureTime || '00:00').split(':');
  journeyDateTime.setHours(Number(hours), Number(minutes));
  const hoursUntilDeparture = (journeyDateTime - new Date()) / (1000 * 60 * 60);

  if (hoursUntilDeparture < 4) {
    return res.status(400).json({
      success: false,
      message: 'Cannot cancel within 4 hours of departure.',
    });
  }

  // Refund: 90% if 24h+ before, 50% if 4–24h before
  const refundPercent = hoursUntilDeparture >= 24 ? 0.9 : 0.5;
  const refundAmount = Math.round(booking.baseFare * refundPercent);

  booking.status = 'Cancelled';
  booking.cancelledAt = new Date();
  booking.cancelReason = reason || 'User requested';
  booking.refundAmount = refundAmount;
  booking.refundStatus = 'Pending';
  await booking.save();

  // Release seats
  const schedule = await Schedule.findById(booking.schedule);
  if (schedule) {
    for (const seatNum of booking.seats) {
      const seat = schedule.seats.find(s => s.seatNumber === seatNum);
      if (seat) { seat.isBooked = false; seat.bookedBy = null; seat.bookingId = null; seat.gender = null; }
    }
    schedule.availableSeats += booking.seats.length;
    await schedule.save();
  }

  // Add refund to wallet
  await User.findByIdAndUpdate(req.user.id, { $inc: { walletBalance: refundAmount } });

  res.json({
    success: true,
    message: `Booking cancelled. ৳${refundAmount} refunded to your wallet.`,
    data: { refundAmount, refundStatus: 'Pending' },
  });
});

// @route  GET /api/bookings  (Admin)
// @desc   Get all bookings
// @access Private/Admin
exports.getAllBookings = asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, status, from, to, date } = req.query;
  const query = {};
  if (status) query.status = status;
  if (from) query.from = { $regex: from, $options: 'i' };
  if (to) query.to = { $regex: to, $options: 'i' };
  if (date) {
    const d = new Date(date);
    const next = new Date(d); next.setDate(next.getDate() + 1);
    query.journeyDate = { $gte: d, $lt: next };
  }

  const bookings = await Booking.find(query)
    .populate('user', 'name phone')
    .populate('operator', 'name shortCode')
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(Number(limit));

  const total = await Booking.countDocuments(query);

  res.json({ success: true, count: bookings.length, total, data: bookings });
});
