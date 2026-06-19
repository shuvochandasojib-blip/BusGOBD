const Schedule = require('../models/Schedule');
const { asyncHandler } = require('../middleware/error');

// @route  GET /api/schedules/search
// @desc   Search available buses
// @access Public
// @query  from, to, date, busType, minPrice, maxPrice, operator, sortBy
exports.searchSchedules = asyncHandler(async (req, res) => {
  const { from, to, date, busType, minPrice, maxPrice, operator, sortBy = 'departureTime' } = req.query;

  if (!from || !to || !date) {
    return res.status(400).json({ success: false, message: 'from, to, and date are required.' });
  }

  const searchDate = new Date(date);
  const nextDay = new Date(searchDate);
  nextDay.setDate(nextDay.getDate() + 1);

  const query = {
    from: { $regex: new RegExp(`^${from}$`, 'i') },
    to: { $regex: new RegExp(`^${to}$`, 'i') },
    date: { $gte: searchDate, $lt: nextDay },
    isActive: true,
    availableSeats: { $gt: 0 },
  };

  if (busType) query.busType = busType;
  if (minPrice || maxPrice) {
    query.price = {};
    if (minPrice) query.price.$gte = Number(minPrice);
    if (maxPrice) query.price.$lte = Number(maxPrice);
  }
  if (operator) query.operator = operator;

  const sortOptions = {
    departureTime: { departureTime: 1 },
    priceAsc: { price: 1 },
    priceDesc: { price: -1 },
    rating: { rating: -1 },
  };
  const sort = sortOptions[sortBy] || { departureTime: 1 };

  const schedules = await Schedule.find(query)
    .populate('operator', 'name shortCode color logo rating')
    .populate('bus', 'name busType amenities')
    .sort(sort)
    .lean();

  // Strip seat booking details from public response
  const sanitized = schedules.map(s => ({
    ...s,
    seats: s.seats.map(seat => ({
      seatNumber: seat.seatNumber,
      row: seat.row,
      column: seat.column,
      isBooked: seat.isBooked || (seat.isLocked && seat.lockExpiry > new Date()),
      gender: seat.gender,
    })),
  }));

  res.json({
    success: true,
    count: sanitized.length,
    data: sanitized,
  });
});

// @route  GET /api/schedules/:id
// @desc   Get a single schedule with full seat map
// @access Public
exports.getSchedule = asyncHandler(async (req, res) => {
  const schedule = await Schedule.findById(req.params.id)
    .populate('operator', 'name shortCode color logo rating contact')
    .populate('bus', 'name busType amenities seatLayout registrationNumber');

  if (!schedule) {
    return res.status(404).json({ success: false, message: 'Schedule not found.' });
  }

  const seats = schedule.seats.map(seat => ({
    seatNumber: seat.seatNumber,
    row: seat.row,
    column: seat.column,
    isBooked: seat.isBooked || (seat.isLocked && seat.lockExpiry > new Date()),
    gender: seat.gender,
  }));

  res.json({ success: true, data: { ...schedule.toObject(), seats } });
});

// @route  POST /api/schedules/:id/lock-seats
// @desc   Temporarily lock seats during checkout (5 min)
// @access Private
exports.lockSeats = asyncHandler(async (req, res) => {
  const { seats } = req.body; // ["A1", "A2"]
  const schedule = await Schedule.findById(req.params.id);

  if (!schedule) {
    return res.status(404).json({ success: false, message: 'Schedule not found.' });
  }

  const lockExpiry = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes
  const unavailable = [];

  for (const seatNum of seats) {
    const seat = schedule.seats.find(s => s.seatNumber === seatNum);
    if (!seat) { unavailable.push(`${seatNum} (not found)`); continue; }
    if (seat.isBooked) { unavailable.push(`${seatNum} (booked)`); continue; }
    if (seat.isLocked && seat.lockExpiry > new Date()) {
      unavailable.push(`${seatNum} (temporarily held)`);
    }
  }

  if (unavailable.length > 0) {
    return res.status(409).json({
      success: false,
      message: `Seats not available: ${unavailable.join(', ')}`,
    });
  }

  // Lock the seats
  for (const seatNum of seats) {
    const seat = schedule.seats.find(s => s.seatNumber === seatNum);
    seat.isLocked = true;
    seat.lockExpiry = lockExpiry;
  }
  await schedule.save();

  res.json({ success: true, message: 'Seats locked for 5 minutes. Complete your booking.', lockExpiry });
});

// @route  GET /api/schedules/cities
// @desc   Get list of all cities served
// @access Public
exports.getCities = asyncHandler(async (req, res) => {
  const fromCities = await Schedule.distinct('from');
  const toCities = await Schedule.distinct('to');
  const cities = [...new Set([...fromCities, ...toCities])].sort();
  res.json({ success: true, data: cities });
});

// @route  POST /api/schedules  (Admin)
// @desc   Create a new schedule
// @access Private/Admin
exports.createSchedule = asyncHandler(async (req, res) => {
  const schedule = await Schedule.create(req.body);
  res.status(201).json({ success: true, data: schedule });
});

// @route  PUT /api/schedules/:id  (Admin)
exports.updateSchedule = asyncHandler(async (req, res) => {
  const schedule = await Schedule.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
  if (!schedule) return res.status(404).json({ success: false, message: 'Schedule not found.' });
  res.json({ success: true, data: schedule });
});

// @route  DELETE /api/schedules/:id  (Admin)
exports.deleteSchedule = asyncHandler(async (req, res) => {
  const schedule = await Schedule.findByIdAndUpdate(req.params.id, { isActive: false }, { new: true });
  if (!schedule) return res.status(404).json({ success: false, message: 'Schedule not found.' });
  res.json({ success: true, message: 'Schedule deactivated.' });
});
