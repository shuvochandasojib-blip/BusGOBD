const mongoose = require('mongoose');
const { v4: uuidv4 } = require('uuid');

const passengerSchema = new mongoose.Schema({
  name: { type: String, required: true },
  gender: { type: String, enum: ['Male', 'Female', 'Other'], required: true },
  age: Number,
  nid: String,
  seatNumber: { type: String, required: true },
}, { _id: false });

const bookingSchema = new mongoose.Schema({
  bookingId: {
    type: String,
    unique: true,
    default: () => 'BGD-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
  },
  pnr: {
    type: String,
    unique: true,
    default: () => 'BD' + Math.floor(10000000 + Math.random() * 90000000),
  },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  schedule: { type: mongoose.Schema.Types.ObjectId, ref: 'Schedule', required: true },
  operator: { type: mongoose.Schema.Types.ObjectId, ref: 'Operator', required: true },
  passengers: [passengerSchema],
  seats: [String], // ["A1", "A2"]
  contactPhone: { type: String, required: true },
  contactEmail: String,
  // Pricing
  baseFare: { type: Number, required: true },
  convenienceFee: { type: Number, default: 0 },
  discount: { type: Number, default: 0 },
  totalAmount: { type: Number, required: true },
  // Journey
  from: { type: String, required: true },
  to: { type: String, required: true },
  journeyDate: { type: Date, required: true },
  departureTime: String,
  arrivalTime: String,
  boardingPoint: String,
  droppingPoint: String,
  // Payment
  paymentMethod: {
    type: String,
    enum: ['bKash', 'Nagad', 'Rocket', 'Card', 'Net Banking', 'Wallet'],
    required: true,
  },
  paymentStatus: {
    type: String,
    enum: ['Pending', 'Paid', 'Failed', 'Refunded'],
    default: 'Pending',
  },
  transactionId: String,
  paymentTime: Date,
  // Status
  status: {
    type: String,
    enum: ['Confirmed', 'Cancelled', 'Completed', 'No-Show'],
    default: 'Confirmed',
  },
  cancelledAt: Date,
  cancelReason: String,
  refundAmount: Number,
  refundStatus: {
    type: String,
    enum: ['Not Applicable', 'Pending', 'Processed'],
    default: 'Not Applicable',
  },
  couponCode: String,
}, { timestamps: true });

module.exports = mongoose.model('Booking', bookingSchema);
