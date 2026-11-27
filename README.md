# Final QMS — Unified Central Super Admin Portal

**Final QMS** is a standalone, centralized Super Admin administration portal for two independent products:
1. **MediScan (QMS)** — Healthcare quality and compliance management system
2. **RedCarpet** — Enterprise experience and tenant membership platform

This portal operates strictly on a single **Super Admin** role with independent external product integration adapters and a local PostgreSQL database for portal administrators and audit logs.

---

## Technology Stack

- **Frontend:** React.js 18 + Vite (JavaScript / `.jsx` only, Vanilla CSS Design System)
- **Backend:** Node.js + Express.js (`.js` only)
- **Database:** PostgreSQL
- **ORM / Integration:** Prisma ORM (`@prisma/client`)
- **Security:** JWT (JSON Web Tokens), `bcryptjs`, `helmet`, `express-rate-limit`, HTTP-only secure cookies
- **Language Policy:** Strict **JavaScript ONLY** (No TypeScript, No Next.js, No MongoDB/Mongoose)

---

## Directory Structure

```text
Final QMS/
├── client/                               # React + Vite Frontend (JavaScript only)
│   ├── index.html                        # HTML entry point with Inter typography
│   ├── package.json                      # Client dependencies & scripts
│   ├── vite.config.js                    # Vite configuration with backend API proxy
│   └── src/
│       ├── main.jsx                      # React DOM render entry
│       ├── App.jsx                       # Authenticated route orchestrator
│       ├── index.css                     # Modern enterprise SaaS design system
│       ├── context/
│       │   ├── AuthContext.jsx           # Single Super Admin auth state
│       │   └── ToastContext.jsx          # Toast notification system
│       ├── services/
│       │   ├── api.js                    # Centralized fetch wrapper & error interceptor
│       │   ├── authService.js            # Login, session, logout client service
│       │   ├── dashboardService.js       # Operational metrics client service
│       │   ├── mediscanService.js        # MediScan client operations
│       │   ├── redcarpetService.js       # RedCarpet client operations
│       │   ├── subscriptionService.js    # Multi-product subscription client service
│       │   └── accountService.js         # Profile, avatar, password client service
│       ├── components/
│       │   ├── common/
│       │   │   ├── Badge.jsx             # Status badge component
│       │   │   ├── IntegrationNotice.jsx # Pending API documentation banner
│       │   │   ├── Modal.jsx             # Accessible modal dialog
│       │   │   ├── Navbar.jsx            # Top bar with user status & breadcrumb
│       │   │   ├── Sidebar.jsx           # Collapsible enterprise navigation
│       │   │   └── Skeleton.jsx          # Shimmer loading skeleton
│       │   └── layout/
│       │       └── DashboardLayout.jsx   # Layout wrapper
│       └── pages/
│           ├── Login.jsx                 # Super Admin login (direct entry point)
│           ├── Dashboard.jsx             # Main dashboard & product selection cards
│           ├── MediScan.jsx              # Dedicated MediScan management area
│           ├── RedCarpet.jsx             # Dedicated RedCarpet management area
│           ├── SubscriptionPlans.jsx     # Subscription plans management
│           └── AccountSettings.jsx       # Profile, initials avatar & password change
├── server/                               # Node.js + Express Backend
│   ├── package.json                      # Backend dependencies & scripts
│   ├── prisma/
│   │   └── schema.prisma                 # PostgreSQL schema for Super Admin & audit
│   ├── scripts/
│   │   └── bootstrap-admin.js            # Secure Super Admin bootstrap initialization
│   ├── uploads/
│   │   └── avatars/                      # Uploaded custom avatar storage
│   └── src/
│       ├── index.js                      # Express server entry point
│       ├── config/
│       │   ├── env.js                    # Environment loading & validation
│       │   └── prisma.js                 # Prisma client singleton & connection tester
│       ├── middleware/
│       │   ├── auth.js                   # Super Admin JWT verification middleware
│       │   ├── errorHandler.js           # Centralized safe error handler
│       │   ├── rateLimiter.js            # Brute-force & general API rate limiting
│       │   └── validate.js               # Express-validator result parser
│       ├── routes/
│       │   ├── authRoutes.js             # /api/auth (login, logout, me)
│       │   ├── accountRoutes.js          # /api/account (profile, avatar, password)
│       │   ├── dashboardRoutes.js        # /api/dashboard (summary & stats)
│       │   ├── mediscanRoutes.js         # /api/mediscan (organizations & subscriptions)
│       │   ├── redcarpetRoutes.js        # /api/redcarpet (organizations & accounts)
│       │   └── subscriptionRoutes.js     # /api/subscriptions (product plans)
│       ├── services/
│       │   ├── authService.js            # Auth, account, password business logic
│       │   ├── mediscanService.js        # Isolated MediScan API adapter
│       │   └── redcarpetService.js       # Isolated RedCarpet API adapter
│       └── utils/
│           └── password.js               # Bcrypt password hashing & comparison
├── .env.example                          # Environment variable template
├── .gitignore                            # Version control exclusion rules
├── package.json                          # Root orchestration scripts
└── README.md                             # Documentation
```

---

## Getting Started

### 1. Prerequisites
- **Node.js** v18+ (tested on v22)
- **PostgreSQL** instance running locally or remotely

### 2. Install Dependencies

Install root, backend, and frontend dependencies:
```bash
# In the root 'Final QMS' directory:
npm run install:all
```
Or individually:
```bash
npm install
cd server && npm install
cd ../client && npm install
```

---

## Database Configuration & Super Admin Initialization

### Step 1: Create `.env`
Copy `.env.example` to `.env` in the root (or inside `server/.env`):
```bash
cp .env.example .env
```

Edit `.env` with your PostgreSQL database URL and initial admin credentials:
```env
DATABASE_URL="postgresql://postgres:password@localhost:5432/final_qms?schema=public"
JWT_SECRET="replace_with_a_secure_jwt_secret_at_least_32_chars_long"

# Super Admin Bootstrap Credentials
BOOTSTRAP_ADMIN_EMAIL=superadmin@finalqms.local
BOOTSTRAP_ADMIN_PASSWORD=SuperAdmin@Secure2026!
BOOTSTRAP_ADMIN_NAME="Super Administrator"
```

### Step 2: Push Database Schema
Generate the Prisma client and synchronize the PostgreSQL schema:
```bash
npm run prisma:generate
npm run prisma:push
```

### Step 3: Initialize the First Super Admin Account
Run the secure bootstrap script to seed the first Super Admin account reading credentials from your environment variables (never hardcoded):
```bash
npm run bootstrap:admin
```

---

## Running Development Servers

### Option A: Run Both Concurrently (Single Terminal)
```bash
npm run dev
```

### Option B: Run in Separate Terminals

**Terminal 1 — Backend (Express API on Port 5000):**
```bash
npm run dev:server
```

**Terminal 2 — Frontend (Vite React on Port 5173):**
```bash
npm run dev:client
```

Open your browser to:
👉 **`http://localhost:5173`**

You will be greeted directly by the Super Admin Login screen.

---

## Product API Integration Status

MediScan and RedCarpet communicate exclusively through isolated server-side service modules:
- `server/src/services/mediscanService.js`
- `server/src/services/redcarpetService.js`

External credentials and API keys are stored solely on the server and are never exposed to browser client environment variables.

### Pending Integrations:
1. **MediScan (QMS):**
   - Required `.env`: `MEDISCAN_API_BASE_URL`, `MEDISCAN_API_KEY`
   - Pending Documentation: Required organization creation fields, validation schema, subscription assignment payload.
2. **RedCarpet:**
   - Required `.env`: `REDCARPET_API_BASE_URL`, `REDCARPET_API_KEY`
   - Pending Documentation: Enterprise tenant schema, subscription billing structures, token exchange mechanism.

Until actual API documentation and credentials are provided, the portal safely indicates an **"Integration not configured"** status and prohibits fake data.
