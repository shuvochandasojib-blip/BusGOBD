const express = require('express');
const router = express.Router();
const {
  searchSchedules, getSchedule, lockSeats, getCities,
  createSchedule, updateSchedule, deleteSchedule,
} = require('../controllers/scheduleController');
const { protect, authorize } = require('../middleware/auth');

router.get('/search', searchSchedules);
router.get('/cities', getCities);
router.get('/:id', getSchedule);
router.post('/:id/lock-seats', protect, lockSeats);

// Admin only
router.post('/', protect, authorize('admin'), createSchedule);
router.put('/:id', protect, authorize('admin'), updateSchedule);
router.delete('/:id', protect, authorize('admin'), deleteSchedule);

module.exports = router;
