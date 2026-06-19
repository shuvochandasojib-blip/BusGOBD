# BusGo BD — Backend API

Node.js + Express + MongoDB REST API for the Bangladesh bus ticket booking platform.

---

## Quick Start

```bash
cd backend
cp .env.example .env        # fill in your values
npm install
npm run seed                 # seed DB with sample data
npm run dev                  # start with nodemon (hot reload)
# or
npm start                    # production start
```

Server runs at `http://localhost:5000`

---

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js 18+ |
| Framework | Express 4 |
| Database | MongoDB + Mongoose |
| Auth | JWT (jsonwebtoken) |
| Password | bcryptjs |
| Email | Nodemailer |
| Security | helmet, cors, express-rate-limit |
| Payments | bKash, Nagad, SSLCommerz |

---

## Project Structure

```
backend/
├── server.js               # Entry point
├── config/
│   └── db.js               # MongoDB connection
├── models/
│   ├── User.js             # Users & auth
│   ├── Operator.js         # Bus operators
│   ├── Bus.js              # Bus vehicles
│   ├── Schedule.js         # Trips/schedules + seat map
│   ├── Booking.js          # Bookings & tickets
│   └── Review.js           # Operator reviews
├── controllers/
│   ├── authController.js
│   ├── scheduleController.js
│   ├── bookingController.js
│   ├── paymentController.js
│   └── operatorController.js
├── routes/
│   ├── auth.js
│   ├── schedules.js
│   ├── bookings.js
│   ├── payments.js
│   └── operators.js
├── middleware/
│   ├── auth.js             # JWT protect + role authorize
│   └── error.js            # Global error handler + asyncHandler
└── utils/
    ├── email.js            # Nodemailer email sender
    └── seed.js             # DB seed script
```

---

## API Reference

Base URL: `http://localhost:5000/api`

### Authentication

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/auth/register` | — | Register new user |
| POST | `/auth/login` | — | Login (phone + password) |
| POST | `/auth/send-otp` | — | Send OTP to phone |
| POST | `/auth/verify-otp` | — | Verify OTP |
| GET | `/auth/me` | ✅ JWT | Get current user |
| PUT | `/auth/update-profile` | ✅ JWT | Update profile |
| PUT | `/auth/change-password` | ✅ JWT | Change password |

**Register**
```json
POST /api/auth/register
{
  "name": "Rahim Uddin",
  "phone": "01712345678",
  "email": "rahim@email.com",
  "password": "Pass@1234"
}
```

**Login**
```json
POST /api/auth/login
{
  "phone": "01712345678",
  "password": "Pass@1234"
}
// Returns: { token, user }
```

---

### Schedules (Bus Search)

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/schedules/search` | — | Search buses |
| GET | `/schedules/cities` | — | All available cities |
| GET | `/schedules/:id` | — | Schedule detail + seat map |
| POST | `/schedules/:id/lock-seats` | ✅ | Lock seats (5 min checkout hold) |
| POST | `/schedules` | ✅ Admin | Create schedule |
| PUT | `/schedules/:id` | ✅ Admin | Update schedule |
| DELETE | `/schedules/:id` | ✅ Admin | Deactivate schedule |

**Search example**
```
GET /api/schedules/search?from=Dhaka&to=Chittagong&date=2025-06-20
    &busType=AC&minPrice=400&maxPrice=1500&sortBy=priceAsc
```

**Lock seats**
```json
POST /api/schedules/:id/lock-seats
Authorization: Bearer <token>
{ "seats": ["A1", "A2"] }
```

---

### Bookings

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/bookings` | ✅ | Create booking |
| GET | `/bookings/my` | ✅ | My bookings |
| GET | `/bookings/pnr/:pnr` | — | Lookup by PNR |
| GET | `/bookings/:id` | ✅ | Get booking detail |
| POST | `/bookings/:id/confirm-payment` | ✅ | Confirm after gateway callback |
| POST | `/bookings/:id/cancel` | ✅ | Cancel booking |
| GET | `/bookings` | ✅ Admin | All bookings |

**Create booking**
```json
POST /api/bookings
Authorization: Bearer <token>
{
  "scheduleId": "6...",
  "passengers": [
    { "name": "Rahim Uddin", "gender": "Male", "seatNumber": "A1" },
    { "name": "Fatema Begum", "gender": "Female", "seatNumber": "A2" }
  ],
  "seats": ["A1", "A2"],
  "contactPhone": "01712345678",
  "contactEmail": "rahim@email.com",
  "paymentMethod": "bKash",
  "boardingPoint": "Mohakhali, Dhaka",
  "couponCode": "EID2025"
}
```

**Cancel booking**
```json
POST /api/bookings/:id/cancel
{ "reason": "Change of plans" }
// Refund: 90% if 24h+ before, 50% if 4–24h before departure
```

---

### Payments

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/payments/bkash/create` | ✅ | Initiate bKash payment |
| POST | `/payments/bkash/execute` | ✅ | Execute after user confirms |
| POST | `/payments/nagad/initiate` | ✅ | Initiate Nagad |
| POST | `/payments/sslcommerz/init` | ✅ | SSLCommerz payment page |
| POST | `/payments/sslcommerz/ipn` | — | Gateway IPN callback |
| POST | `/payments/mock` | ✅ | Mock payment (dev only) |

**Mock payment (dev)**
```json
POST /api/payments/mock
{ "bookingId": "6...", "method": "bKash" }
```

---

### Operators

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/operators` | — | List all operators |
| GET | `/operators/:id` | — | Operator detail |
| GET | `/operators/:id/reviews` | — | Reviews with pagination |
| POST | `/operators/:id/reviews` | ✅ | Add review (completed journey only) |
| POST | `/operators` | ✅ Admin | Create operator |
| PUT | `/operators/:id` | ✅ Admin | Update operator |

---

## JWT Usage

Include the token in all protected requests:
```
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

---

## Payment Gateway Setup

### bKash
1. Register at https://developer.bka.sh
2. Get sandbox credentials
3. Add to `.env`: `BKASH_APP_KEY`, `BKASH_APP_SECRET`, `BKASH_USERNAME`, `BKASH_PASSWORD`

### Nagad
1. Register at https://nagad.com.bd/developer
2. Generate RSA key pair for request signing
3. Add `NAGAD_MERCHANT_ID`, `NAGAD_PUBLIC_KEY`, `NAGAD_PRIVATE_KEY`

### SSLCommerz
1. Register at https://developer.sslcommerz.com
2. Add `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASS`

---

## Seeded Admin Credentials
- Phone: `01700000000`
- Password: `Admin@1234`

---

## Error Response Format

All errors return:
```json
{ "success": false, "message": "Descriptive error message" }
```

## Success Response Format

```json
{ "success": true, "data": { ... } }
// or with pagination:
{ "success": true, "count": 10, "total": 120, "page": 1, "pages": 12, "data": [...] }
```
