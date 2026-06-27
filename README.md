# Next.js + Prisma + PostgreSQL Backend Template

A production-ready backend template using Next.js App Router, TypeScript, Prisma ORM, and PostgreSQL with WASM integration.

## Features

- **Next.js 14+ App Router** - Modern API routes using the App Router paradigm
- **TypeScript** - Full type safety throughout the codebase
- **Prisma ORM** - Type-safe database access with PostgreSQL
- **Authentication** - JWT-based auth with bcrypt password hashing
- **RBAC** - Role-based access control (Admin, User, Guest)
- **WASM Integration** - Native WebAssembly module support for heavy computations
- **Audit Logging** - Comprehensive logging of all actions
- **Scoring System** - Configurable scoring logic with WASM support

## Prerequisites

- Node.js 18+
- PostgreSQL 14+
- pnpm / npm / yarn

## Quick Start

### 1. Clone and Install

```bash
cd /home/deploy/squad/build-worker/JOB-20260627203000-000114
npm install
```

### 2. Environment Setup

Copy the example environment file:

```bash
cp .env.example .env
```

Edit `.env` with your configuration:

```env
DATABASE_URL="postgresql://user:password@localhost:5432/mydb?schema=public"
NEXTAUTH_SECRET="your-secret-key-here-min-32-chars"
WASM_PATH="./modules/scoring.wasm"
NODE_ENV="development"
```

### 3. Database Setup

```bash
# Generate Prisma Client
npx prisma generate

# Run migrations
npx prisma migrate deploy

# Or for development (creates and applies)
npx prisma migrate dev
```

### 4. Run the Development Server

```bash
npm run dev
```

The API will be available at `http://localhost:3000`

## API Endpoints

### Authentication

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/v1/auth/register` | Register a new user |
| POST | `/api/v1/auth/login` | Login and get JWT token |

### Projects

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/v1/projects` | List all projects |
| POST | `/api/v1/projects` | Create a new project |
| GET | `/api/v1/projects/:id` | Get project by ID |
| PUT | `/api/v1/projects/:id` | Update project |
| DELETE | `/api/v1/projects/:id` | Delete project |

### Scoring

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/v1/scoring?projectId=X` | List scoring logics for a project |
| POST | `/api/v1/scoring` | Calculate score |

### Audit

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/v1/audit` | List audit logs |

## Authentication

All protected endpoints require a JWT token in the Authorization header:

```
Authorization: Bearer <your-jwt-token>
```

### User Roles

- **ADMIN** - Full access to all resources
- **USER** - Access to own resources
- **GUEST** - Limited read-only access

## WASM Integration

Place your WASM modules in the configured `WASM_PATH` directory. The system supports:

1. Native WASM modules (WebAssembly.instantiate)
2. wasm-bindgen generated modules

Example WASM function invocation:

```typescript
import { invokeWasmFunction } from '@/services/wasm-bridge';

const result = await invokeWasmFunction(
  './modules/scoring.wasm',
  'calculate_score',
  { data: 42 }
);
```

## Project Structure

```
├── prisma/
│   ├── migrations/           # Database migrations
│   └── schema.prisma         # Database schema
├── src/
│   ├── app/
│   │   └── api/v1/          # API routes
│   │       ├── auth/
│   │       ├── projects/
│   │       ├── scoring/
│   │       └── audit/
│   ├── lib/
│   │   ├── auth.ts          # Authentication & RBAC
│   │   └── prisma.ts        # Prisma client singleton
│   └── services/
│       ├── score.ts          # Scoring logic
│       └── wasm-bridge.ts    # WASM integration
├── .env.example
├── README.md
└── SPEC.md
```

## Scripts

```bash
# Development
npm run dev

# Build
npm run build

# Start production server
npm start

# Database
npx prisma studio          # Open Prisma Studio
npx prisma migrate dev     # Run migrations (dev)
npx prisma migrate deploy  # Deploy migrations (production)
npx prisma generate        # Generate Prisma Client

# Type checking
npm run typecheck

# Linting
npm run lint
```

## Testing

```bash
npm test
```

## License

MIT
