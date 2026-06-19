const Operator = require('../models/Operator');
const Review = require('../models/Review');
const Booking = require('../models/Booking');
const { asyncHandler } = require('../middleware/error');

// ======================== OPERATORS ========================

// @route  GET /api/operators
exports.getOperators = asyncHandler(async (req, res) => {
  const operators = await Operator.find({ isActive: true }).sort({ rating: -1 });
  res.json({ success: true, count: operators.length, data: operators });
});

// @route  GET /api/operators/:id
exports.getOperator = asyncHandler(async (req, res) => {
  const operator = await Operator.findById(req.params.id);
  if (!operator) return res.status(404).json({ success: false, message: 'Operator not found.' });
  res.json({ success: true, data: operator });
});

// @route  POST /api/operators  (Admin)
exports.createOperator = asyncHandler(async (req, res) => {
  const operator = await Operator.create(req.body);
  res.status(201).json({ success: true, data: operator });
});

// @route  PUT /api/operators/:id  (Admin)
exports.updateOperator = asyncHandler(async (req, res) => {
  const operator = await Operator.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
  if (!operator) return res.status(404).json({ success: false, message: 'Operator not found.' });
  res.json({ success: true, data: operator });
});

// ======================== REVIEWS ========================

// @route  GET /api/operators/:id/reviews
exports.getReviews = asyncHandler(async (req, res) => {
  const { page = 1, limit = 10 } = req.query;
  const reviews = await Review.find({ operator: req.params.id })
    .populate('user', 'name')
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(Number(limit));

  const total = await Review.countDocuments({ operator: req.params.id });
  res.json({ success: true, count: reviews.length, total, data: reviews });
});

// @route  POST /api/operators/:id/reviews
exports.addReview = asyncHandler(async (req, res) => {
  const { bookingId, rating, comment, aspects } = req.body;

  // Verify user completed this journey
  const booking = await Booking.findOne({
    _id: bookingId,
    user: req.user.id,
    operator: req.params.id,
    status: 'Completed',
  });
  if (!booking) {
    return res.status(403).json({ success: false, message: 'You can only review completed journeys.' });
  }

  const review = await Review.create({
    user: req.user.id,
    operator: req.params.id,
    booking: bookingId,
    rating,
    comment,
    aspects,
  });

  // Update operator average rating
  const allReviews = await Review.find({ operator: req.params.id });
  const avgRating = allReviews.reduce((sum, r) => sum + r.rating, 0) / allReviews.length;
  await Operator.findByIdAndUpdate(req.params.id, {
    rating: Math.round(avgRating * 10) / 10,
    totalReviews: allReviews.length,
  });

  res.status(201).json({ success: true, data: review });
});
