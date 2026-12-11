# Stockroom

A Day 1 inventory-management application for learning how a complete web system works. The Angular browser client calls a NestJS REST API; NestJS validates each request, Prisma maps domain operations to PostgreSQL, and PostgreSQL enforces data relationships and transaction boundaries.

## Stack

- Angular 22 standalone frontend
- NestJS 12 REST API
- PostgreSQL 17 with Prisma ORM
- Docker Compose for the local database

## Run Locally

Prerequisites: Node.js 20.19 or newer, npm, and Docker Desktop.

1. Start PostgreSQL from the project root:

   ```powershell
   docker compose up -d
   ```

2. Install backend dependencies and create the database schema:

   ```powershell
   cd backend
   npm install
   npm run db:generate
   npm run db:migrate -- --name init
   npm run db:seed
   npm run start:dev
   ```

   The API listens at `http://localhost:3000/api`. The local connection is in `backend/.env`; `.env.example` documents the variables.

3. In a second terminal, install and start Angular:

   ```powershell
   cd frontend
   npm install
   npm start
   ```

   Open `http://localhost:4200`. Angular's dev-server proxy forwards `/api` requests to NestJS.

To recreate a local schema without recording a migration during early experimentation, use `npm run db:push` instead of `db:migrate`. Prefer migrations once schema changes need to be reviewed and shared.

## Accounts and Login

On first launch, select **Create account** and register with your name, email, and a password of at least 7 characters. After registration, the inventory APIs require a valid session. Use the profile button in the header to update your name/email, change your password, or sign out.

Passwords are stored as salted scrypt hashes. The API keeps the signed session token in an HttpOnly, SameSite cookie (Secure in production); it is not exposed to browser JavaScript. Set a long, unique `JWT_SECRET` in `backend/.env` before deployment. The checked-in `.env.example` value is only a placeholder.

## Features

- Product create, list/search/filter, edit, and delete
- Category create, list, edit, and delete; PostgreSQL prevents deleting a category that still has products
- Stock increases and decreases with a reason and before/after audit values
- Input validation, duplicate-key handling, friendly API errors, and prevention of negative inventory
- Dashboard summary with product counts, low-stock count, inventory value, and recent adjustments

## Verification

```powershell
cd backend
npm run build
npm test -- --runInBand
```

In another terminal:

```powershell
cd frontend
npm run build
```

See [docs/architecture.md](docs/architecture.md) for the architecture diagram, request lifecycle, endpoint list, and concept walkthrough.# Inventory-Management਍ഀ
