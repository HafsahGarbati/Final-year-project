# BUK Pay Backend API

A Node.js/Express REST API for the BUK Pay campus digital wallet system.

## 🚀 Quick Start

### Prerequisites
- Node.js 20+
- PostgreSQL database

### Setup

1. **Install dependencies:**
```bash
npm install
```

2. **Configure environment:**
Copy `.env.example` to `.env`, then fill in your database credentials and a `JWT_SECRET`
(the server won't start without one).

3. **Create PostgreSQL database:**
```sql
CREATE DATABASE campus_wallet;
```

4. **Seed the database:**
```bash
npm run seed
```
This is the only way an admin account gets created. It erases the database, so it refuses to
run once users exist; `npm run seed -- --force` overrides that.

With Docker, run it once after the first `docker compose up`:
```bash
docker compose exec backend npm run seed
```

5. **Start the server:**
```bash
npm run dev    # Development with nodemon
npm start      # Production
```

Server runs at `http://localhost:5000`

### Tests

The tests need PostgreSQL and a separate database, which they wipe on every run:
```bash
createdb campus_wallet_test
npm test
```

## 📋 Demo Credentials

| Role | ID | PIN |
|------|-----|------|
| Student | STU001-STU005 | 1234 |
| Merchant | MER001-MER004 | 1234 |
| Admin | ADM001 | 1234 |

## 🛣️ API Endpoints

### Authentication
- `POST /api/auth/register` - Register a student, or a merchant (suspended until an admin activates it)
- `POST /api/auth/login` - Login
- `GET /api/auth/me` - Get current user
- `PUT /api/auth/change-pin` - Change PIN

### Wallet
- `GET /api/wallet/balance` - Get balance
- `POST /api/wallet/load` - Load funds (disabled unless `ALLOW_SELF_TOPUP=true`)
- `GET /api/wallet/summary` - Get wallet summary

### Transactions
- `POST /api/transactions/send` - Send money
- `GET /api/transactions/recipients?q=` - Find someone to send money to
- `GET /api/transactions/history` - Transaction history (`direction`, `search`, `type`, `status`, `page`, `limit`)
- `GET /api/transactions/recent` - Recent transactions
- `GET /api/transactions/:id` - Get transaction details

### Merchants (Merchant only)
- `POST /api/merchants/process-payment` - Process payment (needs the student's `pin` as approval)
- `GET /api/merchants/students/:studentId` - Look up a student before charging
- `GET /api/merchants/sales` - Get sales data
- `GET /api/merchants/stats` - Get merchant stats

### Admin (Admin only)
- `GET /api/admin/users` - List all users
- `GET /api/admin/users/:id` - Get user details
- `PUT /api/admin/users/:id/status` - Update user status
- `POST /api/admin/users/:id/add-funds` - Record a cash deposit (needs `amount` and `reason`; `receiptNumber` is optional)
- `GET /api/admin/transactions` - All transactions
- `GET /api/admin/stats` - System statistics
- `GET /api/admin/settings` - Get system settings
- `PUT /api/admin/settings` - Change system settings

## 🔐 Authentication

Use Bearer token in Authorization header:
```
Authorization: Bearer <your_jwt_token>
```

## 📁 Project Structure

```
src/
├── config/         # Database & constants
├── controllers/    # Route handlers
├── middleware/     # Auth, validation, errors
├── models/         # Sequelize models
├── routes/         # Express routes
├── utils/          # Helpers & seed script
└── server.js       # Entry point
```
