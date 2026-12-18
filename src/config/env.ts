import dotenv from 'dotenv';

dotenv.config();

const parseBoolean = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined || value === '') return fallback;
  return ['true', '1', 'yes', 'on'].includes(value.trim().toLowerCase());
};

const parseNumber = (value: string | undefined, fallback: number): number => {
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  port: parseNumber(process.env.PORT, 3031),
  apiUrl: process.env.API_URL || 'http://localhost:3031',
  corsOrigin: process.env.CORS_ORIGIN || '*',

  pg: {
    host: process.env.PGHOST || 'localhost',
    port: parseNumber(process.env.PGPORT, 5432),
    user: process.env.PGUSER || 'postgres',
    password: process.env.PGPASSWORD || '',
    database: process.env.PGDATABASE || 'sunnychat',
    ssl: parseBoolean(process.env.PGSSL, false),
    max: parseNumber(process.env.PG_POOL_MAX, 20),
    runMigrationsOnStartup: parseBoolean(process.env.RUN_MIGRATIONS_ON_STARTUP, true),
  },

  jwt: {
    secret: process.env.JWT_SECRET || 'sunny-workspace-dev-secret',
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },

  storage: {
    enabled: parseBoolean(process.env.STORAGE_ENABLED, true),
    endpoint: process.env.S3_ENDPOINT || 'http://localhost:9000',
    region: process.env.S3_REGION || 'us-east-1',
    bucket: process.env.S3_BUCKET || 'sunny-workspace',
    accessKeyId: process.env.S3_ACCESS_KEY || 'rustfsadmin',
    secretAccessKey: process.env.S3_SECRET_KEY || 'rustfsadmin',
    forcePathStyle: parseBoolean(process.env.S3_FORCE_PATH_STYLE, true),
  },

  mongo: {
    uri: process.env.MONGO_URI || '',
  },
} as const;
