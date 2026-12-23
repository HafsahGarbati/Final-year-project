# BUK Pay Web App

The web interface of the BUK Pay campus wallet, built with React and Tailwind CSS. All data comes from
the [backend API](../campus-wallet-backend/README.md).

## 🚀 Demo Credentials

| Role | ID | PIN | Description |
|------|-----|------|-------------|
| Student | STU001 | 1234 | Amatullah Isah (₦25,000) |
| Student | STU002 | 1234 | Chidinma Okonkwo (₦15,500) |
| Merchant | MER001 | 1234 | Campus Cafeteria |
| Merchant | MER002 | 1234 | Campus Bookstore |
| Admin | ADM001 | 1234 | System Administrator |

## 📋 Features

### Student Features
- ✅ View wallet balance and transaction history
- ✅ Send money to other students and merchants
- ✅ Generate QR code for receiving payments
- ✅ Track daily spending limits
- ✅ Profile management with PIN change

### Merchant Features
- ✅ Dashboard with sales analytics
- ✅ QR scanner simulation to accept payments
- ✅ Sales reports with date filtering
- ✅ Transaction history

### Admin Features
- ✅ System overview dashboard
- ✅ User management (activate/suspend accounts)
- ✅ Transaction monitoring
- ✅ System settings configuration
- ✅ Transaction export (CSV)

## 🛠️ Tech Stack

- **React 18** - UI Library
- **Vite** - Build Tool
- **Tailwind CSS + shadcn/ui** - Styling
- **React Router v6** - Routing
- **Lucide React** - Icons

## 🏃 Getting Started

### Prerequisites
- Node.js 20.19+ installed

### Installation

```bash
# Navigate to project folder
cd campus-wallet-demo

# Install dependencies
npm install

# Start the backend first (see its README), then the development server
npm run dev
```

The app will be available at `http://localhost:5173`. It forwards `/api` to `http://localhost:5000`; set
`API_PROXY` to use another address.

## 📁 Project Structure

```
src/
├── components/
│   ├── ui/           # shadcn/ui components
│   ├── student/      # Student-specific components
│   ├── merchant/     # Merchant-specific components
│   ├── admin/        # Admin-specific components
│   └── shared/       # Shared UI components
├── context/          # React Context providers
├── hooks/           # Data-loading hooks
├── lib/             # API client, shadcn utilities
├── utils/           # Utility functions
├── App.jsx          # Main app with routing
├── main.jsx         # Entry point
└── index.css        # Tailwind styles
```

## 🔐 Authentication Flow

1. Select user type (Student/Merchant/Admin)
2. Enter ID (e.g., STU001)
3. Enter 4-digit PIN (default: 1234)
4. Redirects to role-specific dashboard

## 💾 Data Persistence

- All data is stored in PostgreSQL by the backend; the browser keeps only the session token
- To restore the demo data, run `npm run seed -- --force` in the backend

## 📱 Responsive Design

The application is fully responsive and works on:
- Desktop (1024px+)
- Tablet (768px - 1023px)
- Mobile (< 768px)

## 🎨 UI Features

- Modern shadcn/ui design system
- Smooth animations and transitions
- Toast notifications for feedback
- Loading states and skeletons
- Mobile-friendly navigation

## ⚡ Quick Test Scenarios

1. **Send Money**: Login as STU001 → Send Money → Select STU002 → Enter amount → Confirm
2. **Merchant Payment**: Login as MER001 → Scan & Pay → Simulate scan → Enter amount → Student enters PIN (1234) → Confirm
3. **User Management**: Login as ADM001 → Users → Suspend/Activate a user
4. **View Reports**: Login as MER001 → Reports → Filter by date range

## 📄 License

This is a demo project for educational purposes.
