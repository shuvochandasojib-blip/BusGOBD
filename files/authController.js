const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { asyncHandler } = require('../middleware/error');

// Generate JWT token
const generateToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRE || '7d' });

// Generate 6-digit OTP
const generateOtp = () => Math.floor(100000 + Math.random() * 900000).toString();

// @route  POST /api/auth/register
// @desc   Register a new user
// @access Public
exports.register = asyncHandler(async (req, res) => {
  const { name, phone, email, password } = req.body;

  const existing = await User.findOne({ phone });
  if (existing) {
    return res.status(400).json({ success: false, message: 'Phone number already registered.' });
  }

  const user = await User.create({ name, phone, email, password });

  const token = generateToken(user._id);

  res.status(201).json({
    success: true,
    message: 'Registration successful.',
    token,
    user: {
      id: user._id,
      name: user.name,
      phone: user.phone,
      email: user.email,
      role: user.role,
      walletBalance: user.walletBalance,
    },
  });
});

// @route  POST /api/auth/login
// @desc   Login with phone + password
// @access Public
exports.login = asyncHandler(async (req, res) => {
  const { phone, password } = req.body;

  if (!phone || !password) {
    return res.status(400).json({ success: false, message: 'Phone and password are required.' });
  }

  const user = await User.findOne({ phone }).select('+password');
  if (!user || !(await user.comparePassword(password))) {
    return res.status(401).json({ success: false, message: 'Invalid phone number or password.' });
  }

  const token = generateToken(user._id);

  res.json({
    success: true,
    message: 'Login successful.',
    token,
    user: {
      id: user._id,
      name: user.name,
      phone: user.phone,
      email: user.email,
      role: user.role,
      walletBalance: user.walletBalance,
    },
  });
});

// @route  POST /api/auth/send-otp
// @desc   Send OTP to phone for verification
// @access Public
exports.sendOtp = asyncHandler(async (req, res) => {
  const { phone } = req.body;
  const otp = generateOtp();
  const otpExpiry = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

  let user = await User.findOne({ phone });
  if (!user) {
    user = new User({ phone, otp, otpExpiry, name: 'Unverified', password: 'temp' });
  } else {
    user.otp = otp;
    user.otpExpiry = otpExpiry;
  }
  await user.save();

  // In production: integrate SMS gateway (e.g. SSL Commerz SMS, Infobip, Twilio)
  console.log(`[OTP] Phone: ${phone} | OTP: ${otp}`);

  res.json({ success: true, message: `OTP sent to ${phone}. Valid for 10 minutes.` });
});

// @route  POST /api/auth/verify-otp
// @desc   Verify OTP
// @access Public
exports.verifyOtp = asyncHandler(async (req, res) => {
  const { phone, otp } = req.body;

  const user = await User.findOne({ phone });
  if (!user || user.otp !== otp || user.otpExpiry < new Date()) {
    return res.status(400).json({ success: false, message: 'Invalid or expired OTP.' });
  }

  user.isVerified = true;
  user.otp = undefined;
  user.otpExpiry = undefined;
  await user.save();

  const token = generateToken(user._id);
  res.json({ success: true, message: 'Phone verified successfully.', token });
});

// @route  GET /api/auth/me
// @desc   Get current logged-in user
// @access Private
exports.getMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id).populate('bookings', 'bookingId status journeyDate totalAmount');
  res.json({ success: true, user });
});

// @route  PUT /api/auth/update-profile
// @desc   Update user profile
// @access Private
exports.updateProfile = asyncHandler(async (req, res) => {
  const { name, email, gender, dateOfBirth } = req.body;
  const user = await User.findByIdAndUpdate(
    req.user.id,
    { name, email, gender, dateOfBirth },
    { new: true, runValidators: true }
  );
  res.json({ success: true, message: 'Profile updated.', user });
});

// @route  PUT /api/auth/change-password
// @desc   Change password
// @access Private
exports.changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user.id).select('+password');

  if (!(await user.comparePassword(currentPassword))) {
    return res.status(401).json({ success: false, message: 'Current password is incorrect.' });
  }

  user.password = newPassword;
  await user.save();
  res.json({ success: true, message: 'Password changed successfully.' });
});
