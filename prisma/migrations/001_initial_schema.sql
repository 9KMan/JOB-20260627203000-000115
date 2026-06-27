-- Initial migration: Create all core tables for Next.js + Prisma + PostgreSQL backend
-- This migration creates the schema for User (auth+RBAC), Project, ApiRoute, ScoringLogic, and AuditLog

-- Create enum types
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'USER', 'GUEST');
CREATE TYPE "ProjectStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'ARCHIVED');
CREATE TYPE "AuditAction" AS ENUM ('CREATE', 'READ', 'UPDATE', 'DELETE', 'LOGIN', 'LOGOUT', 'SCORE_CALCULATE', 'WASM_EXECUTE');

-- ============================================
-- USER TABLE (Auth + RBAC)
-- ============================================
CREATE TABLE "User" (
    id        TEXT        NOT NULL DEFAULT cuid(),
    email     TEXT        NOT NULL UNIQUE,
    name      TEXT,
    password  TEXT        NOT NULL,
    role      "UserRole"  NOT NULL DEFAULT 'USER',
    createdAt TIMESTAMP   NOT NULL DEFAULT now(),
    updatedAt TIMESTAMP   NOT NULL DEFAULT now(),
    PRIMARY KEY (id)
);

CREATE INDEX "User_email_idx" ON "User"(email);
CREATE INDEX "User_role_idx" ON "User"(role);

-- ============================================
-- PROJECT TABLE
-- ============================================
CREATE TABLE "Project" (
    id          TEXT            NOT NULL DEFAULT cuid(),
    name        TEXT            NOT NULL,
    description TEXT,
    status      "ProjectStatus" NOT NULL DEFAULT 'ACTIVE',
    ownerId     TEXT            NOT NULL,
    createdAt   TIMESTAMP       NOT NULL DEFAULT now(),
    updatedAt   TIMESTAMP       NOT NULL DEFAULT now(),
    PRIMARY KEY (id),
    CONSTRAINT "Project_ownerId_fkey" FOREIGN KEY (ownerId) REFERENCES "User"(id) ON DELETE CASCADE
);

CREATE INDEX "Project_ownerId_idx" ON "Project"(ownerId);
CREATE INDEX "Project_status_idx" ON "Project"(status);

-- ============================================
-- API ROUTE TABLE
-- ============================================
CREATE TABLE "ApiRoute" (
    id          TEXT      NOT NULL DEFAULT cuid(),
    path        TEXT      NOT NULL,
    method      TEXT      NOT NULL,
    description TEXT,
    projectId   TEXT      NOT NULL,
    userId      TEXT      NOT NULL,
    createdAt   TIMESTAMP NOT NULL DEFAULT now(),
    updatedAt   TIMESTAMP NOT NULL DEFAULT now(),
    PRIMARY KEY (id),
    CONSTRAINT "ApiRoute_projectId_fkey" FOREIGN KEY (projectId) REFERENCES "Project"(id) ON DELETE CASCADE,
    CONSTRAINT "ApiRoute_userId_fkey" FOREIGN KEY (userId) REFERENCES "User"(id) ON DELETE CASCADE,
    UNIQUE("projectId", path, method)
);

CREATE INDEX "ApiRoute_projectId_idx" ON "ApiRoute"(projectId);
CREATE INDEX "ApiRoute_userId_idx" ON "ApiRoute"(userId);

-- ============================================
-- SCORING LOGIC TABLE
-- ============================================
CREATE TABLE "ScoringLogic" (
    id            TEXT      NOT NULL DEFAULT cuid(),
    name          TEXT      NOT NULL,
    description   TEXT,
    inputSchema   TEXT      NOT NULL,
    outputSchema  TEXT      NOT NULL,
    wasmModule    TEXT,
    projectId     TEXT      NOT NULL,
    createdAt     TIMESTAMP NOT NULL DEFAULT now(),
    updatedAt     TIMESTAMP NOT NULL DEFAULT now(),
    PRIMARY KEY (id),
    CONSTRAINT "ScoringLogic_projectId_fkey" FOREIGN KEY (projectId) REFERENCES "Project"(id) ON DELETE CASCADE
);

CREATE INDEX "ScoringLogic_projectId_idx" ON "ScoringLogic"(projectId);

-- ============================================
-- AUDIT LOG TABLE
-- ============================================
CREATE TABLE "AuditLog" (
    id          TEXT        NOT NULL DEFAULT cuid(),
    action      "AuditAction" NOT NULL,
    entityType  TEXT        NOT NULL,
    entityId    TEXT,
    details     TEXT,
    ipAddress   TEXT,
    userAgent   TEXT,
    userId      TEXT,
    projectId   TEXT,
    routeId     TEXT,
    scoringId   TEXT,
    createdAt   TIMESTAMP   NOT NULL DEFAULT now(),
    PRIMARY KEY (id),
    CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY (userId) REFERENCES "User"(id) ON DELETE SET NULL,
    CONSTRAINT "AuditLog_projectId_fkey" FOREIGN KEY (projectId) REFERENCES "Project"(id) ON DELETE SET NULL,
    CONSTRAINT "AuditLog_routeId_fkey" FOREIGN KEY (routeId) REFERENCES "ApiRoute"(id) ON DELETE SET NULL,
    CONSTRAINT "AuditLog_scoringId_fkey" FOREIGN KEY (scoringId) REFERENCES "ScoringLogic"(id) ON DELETE SET NULL
);

CREATE INDEX "AuditLog_action_idx" ON "AuditLog"(action);
CREATE INDEX "AuditLog_entityType_idx" ON "AuditLog"(entityType);
CREATE INDEX "AuditLog_userId_idx" ON "AuditLog"(userId);
CREATE INDEX "AuditLog_projectId_idx" ON "AuditLog"(projectId);
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"(createdAt);

-- ============================================
-- TRIGGER FOR updatedAt auto-update
-- ============================================
CREATE OR REPLACE FUNCTION update_updatedAt_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updatedAt = now();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_User_updatedAt
    BEFORE UPDATE ON "User"
    FOR EACH ROW EXECUTE FUNCTION update_updatedAt_column();

CREATE TRIGGER update_Project_updatedAt
    BEFORE UPDATE ON "Project"
    FOR EACH ROW EXECUTE FUNCTION update_updatedAt_column();

CREATE TRIGGER update_ApiRoute_updatedAt
    BEFORE UPDATE ON "ApiRoute"
    FOR EACH ROW EXECUTE FUNCTION update_updatedAt_column();

CREATE TRIGGER update_ScoringLogic_updatedAt
    BEFORE UPDATE ON "ScoringLogic"
    FOR EACH ROW EXECUTE FUNCTION update_updatedAt_column();
