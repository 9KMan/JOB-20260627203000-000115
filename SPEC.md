# Next.js + Prisma + PostgreSQL Backend Template Specification

## Overview

This template provides a production-ready backend infrastructure using Next.js App Router, TypeScript, Prisma ORM, PostgreSQL, and WebAssembly integration.

## Technology Stack

| Component | Technology | Version |
|-----------|------------|---------|
| Framework | Next.js | 14+ |
| Language | TypeScript | 5.x |
| Database | PostgreSQL | 14+ |
| ORM | Prisma | 5.x |
| Auth | JWT + bcrypt | - |
| WASM | Native WebAssembly | - |

## Architecture

### 1. Database Schema

#### User Model (Auth + RBAC)
```
User {
  id: String (cuid) - Primary Key
  email: String - Unique, indexed
  name: String? - Optional
  password: String - Hashed
  role: Enum (ADMIN, USER, GUEST) - Default: USER
  createdAt: DateTime - Auto
  updatedAt: DateTime - Auto
}
```

#### Project Model
```
Project {
  id: String (cuid) - Primary Key
  name: String - Required
  description: String?
  status: Enum (ACTIVE, INACTIVE, ARCHIVED) - Default: ACTIVE
  ownerId: String - Foreign Key -> User
  createdAt: DateTime - Auto
  updatedAt: DateTime - Auto
}
```

#### ApiRoute Model
```
ApiRoute {
  id: String (cuid) - Primary Key
  path: String - Required
  method: String - GET, POST, PUT, DELETE
  description: String?
  projectId: String - Foreign Key -> Project
  userId: String - Foreign Key -> User
  createdAt: DateTime - Auto
  updatedAt: DateTime - Auto
  @@unique([projectId, path, method])
}
```

#### ScoringLogic Model
```
ScoringLogic {
  id: String (cuid) - Primary Key
  name: String - Required
  description: String?
  inputSchema: String - JSON
  outputSchema: String - JSON
  wasmModule: String? - Path to WASM file
  projectId: String - Foreign Key -> Project
  createdAt: DateTime - Auto
  updatedAt: DateTime - Auto
}
```

#### AuditLog Model
```
AuditLog {
  id: String (cuid) - Primary Key
  action: Enum (CREATE, READ, UPDATE, DELETE, LOGIN, LOGOUT, SCORE_CALCULATE, WASM_EXECUTE)
  entityType: String - e.g., "Project", "User"
  entityId: String?
  details: String? - JSON payload
  ipAddress: String?
  userAgent: String?
  userId: String? - Foreign Key -> User
  projectId: String? - Foreign Key -> Project
  routeId: String? - Foreign Key -> ApiRoute
  scoringId: String? - Foreign Key -> ScoringLogic
  createdAt: DateTime - Auto
}
```

### 2. API Routes

#### Authentication Routes (`/api/v1/auth/*`)
- `POST /register` - User registration
- `POST /login` - User login (returns JWT)

#### Project Routes (`/api/v1/projects/*`)
- `GET /` - List projects (paginated, filtered by role)
- `POST /` - Create project
- `GET /:id` - Get project by ID
- `PUT /:id` - Update project
- `DELETE /:id` - Delete project

#### Scoring Routes (`/api/v1/scoring`)
- `GET /?projectId=X` - List scoring logics
- `POST /` - Calculate score

#### Audit Routes (`/api/v1/audit`)
- `GET /` - List audit logs (paginated, filtered)

### 3. Authentication & Authorization

#### JWT Token Structure
```json
{
  "userId": "cuid",
  "email": "user@example.com",
  "role": "USER | ADMIN | GUEST",
  "iat": 1234567890,
  "exp": 1235236290
}
```

#### RBAC Middleware
- **Admin**: Full access to all resources
- **User**: Access to own resources (filtered by ownerId)
- **Guest**: Read-only access to public resources

### 4. WASM Integration

#### Loading Flow
1. Read WASM binary file from configured path
2. Compile with `WebAssembly.compile()`
3. Instantiate with import objects
4. Cache compiled module and instance

#### Invocation Pattern
```typescript
// Input: JSON serialized data
// Output: JSON serialized result
const result = await invokeWasmFunction(
  wasmPath,
  functionName,
  { key: value }
);
```

#### Memory Management
- Allocate memory in WASM linear memory
- Write input data to memory
- Pass pointer and length to WASM function
- Read result from memory

### 5. Services

#### Score Service
- Fetches scoring logic configuration
- Validates input data against schema
- Delegates to WASM or JavaScript calculation
- Logs all scoring operations

#### WASM Bridge Service
- Module loading and caching
- Memory allocation and management
- wasm-bindgen compatibility
- Error handling and logging

### 6. Security Considerations

1. **Password Hashing**: bcrypt with 12 salt rounds
2. **JWT Expiry**: 7 days
3. **RBAC**: Role-based access control on all protected routes
4. **Audit Logging**: All significant actions are logged
5. **SQL Injection**: Prisma parameterized queries
6. **Input Validation**: Request body validation on all endpoints

### 7. Error Handling

Standard error response format:
```json
{
  "error": "Human-readable error message",
  "code": "ERROR_CODE"
}
```

Error codes:
- `VALIDATION_ERROR` - Invalid input
- `UNAUTHORIZED` - Missing or invalid token
- `INVALID_TOKEN` - Token expired or malformed
- `FORBIDDEN` - Insufficient permissions
- `NOT_FOUND` - Resource not found
- `USER_EXISTS` - Email already registered
- `INVALID_CREDENTIALS` - Wrong email/password
- `INTERNAL_ERROR` - Server error

### 8. Database Indexes

| Table | Indexes |
|-------|---------|
| User | email, role |
| Project | ownerId, status |
| ApiRoute | projectId, userId, unique(projectId, path, method) |
| ScoringLogic | projectId |
| AuditLog | action, entityType, userId, projectId, createdAt |

### 9. Migrations

SQL-based migrations with:
- Auto `updatedAt` triggers
- Cascade foreign key deletes
- Proper constraint naming

### 10. Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| DATABASE_URL | PostgreSQL connection string | Yes |
| NEXTAUTH_SECRET | JWT signing secret (min 32 chars) | Yes |
| WASM_PATH | Path to WASM modules | Yes |
| NODE_ENV | Environment (development/production) | No |

## Acceptance Criteria

- [x] Prisma schema with all 5 models and proper relations
- [x] Real migration SQL with indexes and triggers
- [x] JWT authentication with password hashing
- [x] RBAC middleware with role checking
- [x] All CRUD API routes for projects
- [x] Scoring service with WASM integration
- [x] WASM bridge with memory management
- [x] Audit logging on all operations
- [x] Environment configuration example
- [x] README with setup instructions
- [x] Full specification document
