const mongoose = require('mongoose');

const seatSchema = new mongoose.Schema({
  seatNumber: { type: String, required: true }, // e.g. "A1", "B2"
  row: { type: Number, required: true },
  column: { type: Number, required: true },
  isBooked: { type: Boolean, default: false },
  bookedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  bookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', default: null },
  gender: { type: String, enum: ['Male', 'Female', null], default: null },
  isLocked: { type: Boolean, default: false }, // temp lock during checkout
  lockExpiry: { type: Date, default: null },
}, { _id: false });

const scheduleSchema = new mongoose.Schema({
  bus: { type: mongoose.Schema.Types.ObjectId, ref: 'Bus', required: true },
  operator: { type: mongoose.Schema.Types.ObjectId, ref: 'Operator', required: true },
  from: { type: String, required: true, trim: true },
  to: { type: String, required: true, trim: true },
  departureTime: { type: String, required: true }, // "07:00"
  arrivalTime: { type: String, required: true },   // "11:30"
  duration: { type: String, required: true },       // "4h 30m"
  date: { type: Date, required: true },
  price: { type: Number, required: true, min: 0 },
  boardingPoints: [{
    name: String,
    time: String,
    address: String,
  }],
  droppingPoints: [{
    name: String,
    time: String,
    address: String,
  }],
  seats: [seatSchema],
  totalSeats: { type: Number, required: true },
  availableSeats: { type: Number, required: true },
  description: { type: String, default: '' },
  isActive: { type: Boolean, default: true },
  rating: { type: Number, default: 0 },
}, { timestamps: true });

// Index for search queries
scheduleSchema.index({ from: 1, to: 1, date: 1 });
scheduleSchema.index({ operator: 1, date: 1 });

module.exports = mongoose.model('Schedule', scheduleSchema);
