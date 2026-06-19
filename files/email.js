const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST,
  port: Number(process.env.EMAIL_PORT) || 587,
  secure: false,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

exports.sendBookingConfirmationEmail = async (to, booking) => {
  const passengerList = booking.passengers
    .map((p, i) => `<tr><td>${i + 1}</td><td>${p.name}</td><td>${p.gender}</td><td>${p.seatNumber}</td></tr>`)
    .join('');

  const html = `
  <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;">
    <div style="background:#1a7a3c;padding:20px 24px;border-radius:12px 12px 0 0;">
      <h1 style="color:#fff;margin:0;font-size:22px;">🚌 BusGo BD — Booking Confirmed!</h1>
    </div>
    <div style="background:#fff;padding:24px;border:1px solid #eee;border-radius:0 0 12px 12px;">
      <p style="color:#333;">Dear ${booking.passengers[0]?.name || 'Passenger'},</p>
      <p>Your booking is confirmed. Here are your journey details:</p>

      <table style="width:100%;border-collapse:collapse;margin:16px 0;">
        <tr><td style="padding:8px;background:#f5f5f5;font-weight:bold;width:40%;">PNR</td><td style="padding:8px;">${booking.pnr}</td></tr>
        <tr><td style="padding:8px;font-weight:bold;">Booking ID</td><td style="padding:8px;">${booking.bookingId}</td></tr>
        <tr><td style="padding:8px;background:#f5f5f5;font-weight:bold;">Route</td><td style="padding:8px;">${booking.from} → ${booking.to}</td></tr>
        <tr><td style="padding:8px;font-weight:bold;">Journey Date</td><td style="padding:8px;">${new Date(booking.journeyDate).toDateString()}</td></tr>
        <tr><td style="padding:8px;background:#f5f5f5;font-weight:bold;">Departure</td><td style="padding:8px;">${booking.departureTime}</td></tr>
        <tr><td style="padding:8px;font-weight:bold;">Boarding Point</td><td style="padding:8px;">${booking.boardingPoint}</td></tr>
        <tr><td style="padding:8px;background:#f5f5f5;font-weight:bold;">Seats</td><td style="padding:8px;">${booking.seats.join(', ')}</td></tr>
        <tr><td style="padding:8px;font-weight:bold;">Amount Paid</td><td style="padding:8px;color:#1a7a3c;font-weight:bold;">৳${booking.totalAmount}</td></tr>
      </table>

      <h3>Passenger Details</h3>
      <table style="width:100%;border-collapse:collapse;">
        <thead>
          <tr style="background:#1a7a3c;color:#fff;">
            <th style="padding:8px;">#</th><th style="padding:8px;">Name</th><th style="padding:8px;">Gender</th><th style="padding:8px;">Seat</th>
          </tr>
        </thead>
        <tbody>${passengerList}</tbody>
      </table>

      <div style="background:#e8f5ed;border-radius:8px;padding:14px;margin-top:20px;">
        <p style="margin:0;color:#1a7a3c;font-weight:bold;">📌 Important Reminders</p>
        <ul style="color:#333;margin-top:8px;">
          <li>Please arrive at the boarding point 15 minutes before departure.</li>
          <li>Carry your PNR number or show this email at boarding.</li>
          <li>Cancellation available up to 4 hours before departure.</li>
        </ul>
      </div>

      <p style="margin-top:20px;color:#888;font-size:13px;">Thank you for travelling with BusGo BD. Have a safe journey! 🇧🇩</p>
      <p style="color:#888;font-size:12px;">Helpline: 16XXX | support@busgobd.com</p>
    </div>
  </div>
  `;

  await transporter.sendMail({
    from: `"BusGo BD" <${process.env.EMAIL_USER}>`,
    to,
    subject: `Booking Confirmed — PNR: ${booking.pnr} | BusGo BD`,
    html,
  });
};

exports.sendOtpEmail = async (to, otp) => {
  await transporter.sendMail({
    from: `"BusGo BD" <${process.env.EMAIL_USER}>`,
    to,
    subject: 'Your OTP — BusGo BD',
    html: `<p>Your OTP is <strong style="font-size:24px;color:#1a7a3c;">${otp}</strong>. Valid for 10 minutes.</p>`,
  });
};
