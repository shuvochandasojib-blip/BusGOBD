const express = require('express');
const router = express.Router();
const { getOperators, getOperator, createOperator, updateOperator, getReviews, addReview } = require('../controllers/operatorController');
const { protect, authorize } = require('../middleware/auth');

router.get('/', getOperators);
router.get('/:id', getOperator);
router.get('/:id/reviews', getReviews);
router.post('/:id/reviews', protect, addReview);

router.post('/', protect, authorize('admin'), createOperator);
router.put('/:id', protect, authorize('admin'), updateOperator);

module.exports = router;
