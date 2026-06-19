/**
 * Seed script — run with: node utils/seed.js
 * Populates operators, buses, and schedules for today and the next 7 days.
 */

require('dotenv').config({ path: '../.env' });
const mongoose = require('mongoose');
const Operator = require('../models/Operator');
const Bus = require('../models/Bus');
const Schedule = require('../models/Schedule');
const User = require('../models/User');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/busgobd';

const operators = [
  { name: 'Green Express', shortCode: 'GE', color: '#c0392b', rating: 4.7, description: 'Premium AC service across Bangladesh.' },
  { name: 'Shyamoli Paribahan', shortCode: 'SL', color: '#1a7a3c', rating: 4.5, description: 'Nationwide coach services since 1972.' },
  { name: 'Hanif Enterprise', shortCode: 'HC', color: '#2471a3', rating: 4.8, description: 'Luxury sleeper coaches for long routes.' },
  { name: 'SA Paribahan', shortCode: 'SA', color: '#e67e22', rating: 4.2, description: 'Economy and AC services.' },
  { name: 'National Travel', shortCode: 'NA', color: '#7d3c98', rating: 4.9, description: 'Business class night coaches.' },
  { name: 'TK Travel', shortCode: 'TK', color: '#17a589', rating: 4.0, description: 'Affordable inter-city travel.' },
];

const routes = [
  { from: 'Dhaka', to: 'Chittagong', duration: '4h 30m', basePrice: 450 },
  { from: 'Dhaka', to: 'Sylhet', duration: '4h', basePrice: 420 },
  { from: 'Dhaka', to: "Cox's Bazar", duration: '9h', basePrice: 900 },
  { from: 'Dhaka', to: 'Rajshahi', duration: '5h', basePrice: 400 },
  { from: 'Dhaka', to: 'Khulna', duration: '6h', basePrice: 500 },
  { from: 'Dhaka', to: 'Barisal', duration: '5h', basePrice: 420 },
  { from: 'Chittagong', to: 'Sylhet', duration: '6h', basePrice: 480 },
  { from: 'Chittagong', to: "Cox's Bazar", duration: '3h', basePrice: 300 },
  { from: 'Dhaka', to: 'Comilla', duration: '2h', basePrice: 200 },
  { from: 'Dhaka', to: 'Mymensingh', duration: '2h 30m', basePrice: 180 },
];

const departureTimes = ['05:00', '06:00', '07:00', '08:30', '10:00', '12:00', '14:00', '16:00', '20:00', '22:00', '23:00'];
const busTypes = ['AC', 'Non-AC', 'Semi-AC', 'AC Sleeper'];

function addHours(timeStr, hours) {
  const [h, m] = timeStr.split(':').map(Number);
  const total = h * 60 + m + Math.round(hours * 60);
  return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function parseDuration(dur) {
  const match = dur.match(/(\d+)h\s*(\d+)?m?/);
  return parseInt(match[1]) + (parseInt(match[2] || 0) / 60);
}

function generateSeats(rows = 9, cols = 4) {
  const seats = [];
  const colLabels = [1, 2, null, 3, 4]; // null = aisle
  let seatIndex = 0;

  for (let r = 0; r < rows; r++) {
    const rowLetter = String.fromCharCode(65 + r);
    let colNum = 0;
    for (let c = 0; c < colLabels.length; c++) {
      if (colLabels[c] === null) continue;
      colNum++;
      seats.push({
        seatNumber: `${rowLetter}${colLabels[c]}`,
        row: r + 1,
        column: colNum,
        isBooked: Math.random() < 0.25, // 25% pre-booked
      });
    }
  }
  return seats;
}

async function seed() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Clear existing data
    await Promise.all([
      Operator.deleteMany({}),
      Bus.deleteMany({}),
      Schedule.deleteMany({}),
    ]);
    console.log('🗑️  Cleared existing data');

    // Create operators
    const createdOperators = await Operator.insertMany(operators);
    console.log(`✅ Created ${createdOperators.length} operators`);

    // Create buses
    const buses = createdOperators.flatMap(op => [
      { operator: op._id, name: `${op.name} Coach 1`, registrationNumber: `BD-${op.shortCode}-001`, busType: 'AC', totalSeats: 36, seatLayout: { rows: 9, columns: 4, aisleAfterColumn: 2 }, amenities: ['AC', 'WiFi', 'Charging Port'] },
      { operator: op._id, name: `${op.name} Coach 2`, registrationNumber: `BD-${op.shortCode}-002`, busType: 'Non-AC', totalSeats: 44, seatLayout: { rows: 11, columns: 4, aisleAfterColumn: 2 }, amenities: [] },
    ]);
    const createdBuses = await Bus.insertMany(buses);
    console.log(`✅ Created ${createdBuses.length} buses`);

    // Create schedules for next 7 days
    const schedules = [];
    const today = new Date();

    for (let day = 0; day < 7; day++) {
      const date = new Date(today);
      date.setDate(today.getDate() + day);
      date.setHours(0, 0, 0, 0);

      for (const route of routes) {
        const durationHours = parseDuration(route.duration);

        // 3–5 buses per route per day
        const count = 3 + Math.floor(Math.random() * 3);
        for (let i = 0; i < count; i++) {
          const op = createdOperators[Math.floor(Math.random() * createdOperators.length)];
          const bus = createdBuses.find(b => b.operator.toString() === op._id.toString());
          const depTime = departureTimes[Math.floor(Math.random() * departureTimes.length)];
          const arrTime = addHours(depTime, durationHours);
          const type = busTypes[Math.floor(Math.random() * busTypes.length)];
          const priceMultiplier = type === 'AC Sleeper' ? 2.2 : type === 'AC' ? 1.8 : type === 'Semi-AC' ? 1.3 : 1;
          const price = Math.round(route.basePrice * priceMultiplier / 10) * 10;
          const seats = generateSeats(9, 4);
          const booked = seats.filter(s => s.isBooked).length;

          schedules.push({
            bus: bus._id,
            operator: op._id,
            from: route.from,
            to: route.to,
            departureTime: depTime,
            arrivalTime: arrTime,
            duration: route.duration,
            date,
            price,
            totalSeats: seats.length,
            availableSeats: seats.length - booked,
            seats,
            boardingPoints: [
              { name: `${route.from} Central Terminal`, time: depTime },
              { name: `${route.from} Station Road`, time: addHours(depTime, 0.25) },
            ],
            droppingPoints: [
              { name: `${route.to} City Terminal`, time: arrTime },
            ],
            rating: (3.8 + Math.random() * 1.2).toFixed(1),
            description: type.includes('Sleeper') ? 'Night Sleeper · Direct' : i === 0 ? 'Express · Non-Stop' : 'Regular · 1 Stop',
          });
        }
      }
    }

    await Schedule.insertMany(schedules);
    console.log(`✅ Created ${schedules.length} schedules across 7 days`);

    // Create admin user
    const admin = await User.create({
      name: 'Admin User',
      phone: '01700000000',
      email: 'admin@busgobd.com',
      password: 'Admin@1234',
      role: 'admin',
      isVerified: true,
    });
    console.log(`✅ Created admin user: ${admin.phone} / Admin@1234`);

    console.log('\n🎉 Database seeded successfully!\n');
    process.exit(0);
  } catch (err) {
    console.error('❌ Seed error:', err.message);
    process.exit(1);
  }
}

seed();
