/**
 * Prisma Client Singleton
 * Ensures only one instance of Prisma Client is created across the application
 * This is crucial for Next.js hot-reloading in development
 */

import { PrismaClient } from '@prisma/client';

declare global {
  // Allow global variable to be typed
  // eslint-disable-next-line no-var
  var prisma: PrismaClient | undefined;
}

const prismaClientSingleton = (): PrismaClient => {
  return new PrismaClient({
    log: process.env.NODE_ENV === 'development' 
      ? ['query', 'error', 'warn'] 
      : ['error'],
  });
};

export const prisma = globalThis.prisma ?? prismaClientSingleton();

// In development, persist the client instance to avoid multiple connections
if (process.env.NODE_ENV !== 'production') {
  globalThis.prisma = prisma;
}

export default prisma;
