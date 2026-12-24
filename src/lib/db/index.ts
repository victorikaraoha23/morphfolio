import "server-only";

import { createRequire } from "node:module";
import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";
import * as cmsSchema from "./cms-schema";

type NeonPool = InstanceType<typeof Pool>;
type ClosablePool = { end(): Promise<void> };
const require = createRequire(`${process.cwd()}/package.json`);

const globalForMorphFolio = globalThis as typeof globalThis & {
  morphfolioNeonPool?: NeonPool;
  morphfolioE2ePool?: ClosablePool;
};

function getPool(): NeonPool {
  const connectionString = process.env.DATABASE_URL?.trim();

  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured.");
  }

  if (!connectionString.startsWith("postgres://") && !connectionString.startsWith("postgresql://")) {
    throw new Error("DATABASE_URL must be a PostgreSQL connection string.");
  }

  globalForMorphFolio.morphfolioNeonPool ??= new Pool({
    connectionString,
    max: 1,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000
  });

  return globalForMorphFolio.morphfolioNeonPool;
}

const databaseSchema = { ...schema, ...cmsSchema };

export function getDatabase() {
  if (process.env.MORPHFOLIO_E2E_DATABASE_DRIVER === "pg") {
    if (process.env.NODE_ENV === "production") {
      throw new Error("The E2E PostgreSQL driver cannot be enabled in production.");
    }
    const connectionString = process.env.DATABASE_URL?.trim();
    if (!connectionString) throw new Error("DATABASE_URL is not configured.");

    if (!globalForMorphFolio.morphfolioE2ePool) {
      const { Pool: PgPool } = require("pg") as {
        Pool: new (options: {
          connectionString: string;
          max: number;
          idleTimeoutMillis: number;
          connectionTimeoutMillis: number;
        }) => ClosablePool;
      };
      globalForMorphFolio.morphfolioE2ePool = new PgPool({
        connectionString,
        max: 4,
        idleTimeoutMillis: 10_000,
        connectionTimeoutMillis: 10_000
      });
    }

    const { drizzle: pgDrizzle } = require("drizzle-orm/node-postgres") as {
      drizzle: (client: unknown, config: { schema: typeof databaseSchema }) => unknown;
    };
    return pgDrizzle(globalForMorphFolio.morphfolioE2ePool, {
      schema: databaseSchema
    }) as ReturnType<typeof drizzle>;
  }

  return drizzle(getPool(), { schema: databaseSchema });
}

export async function closeDatabasePool() {
  const neonPool = globalForMorphFolio.morphfolioNeonPool;
  const e2ePool = globalForMorphFolio.morphfolioE2ePool;

  globalForMorphFolio.morphfolioNeonPool = undefined;
  globalForMorphFolio.morphfolioE2ePool = undefined;
  await Promise.all([neonPool?.end(), e2ePool?.end()]);
}

export type Database = ReturnType<typeof getDatabase>;
