import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';

// Prisma Client singleton — prevents multiple instances in dev (hot reload)
const globalForPrisma = globalThis as unknown as { prisma: PrismaClient | undefined };

function parseDbUrl(urlStr?: string) {
    if (!urlStr) return {};
    try {
        const u = new URL(urlStr);
        return {
            host: u.hostname || undefined,
            port: u.port ? Number(u.port) : undefined,
            user: u.username ? decodeURIComponent(u.username) : undefined,
            password: u.password ? decodeURIComponent(u.password) : undefined,
            database: u.pathname ? u.pathname.replace(/^\//, '') : undefined,
        };
    } catch {
        return {};
    }
}

function createPrismaClient() {
    const dbUrlConfig = parseDbUrl(process.env.DATABASE_URL);
    const adapter = new PrismaMariaDb({
        host: process.env.MYSQL_HOST || dbUrlConfig.host || 'localhost',
        port: Number(process.env.MYSQL_PORT) || dbUrlConfig.port || 3306,
        user: process.env.MYSQL_USER || dbUrlConfig.user || 'root',
        password: process.env.MYSQL_PASSWORD || dbUrlConfig.password || '',
        database: process.env.MYSQL_DATABASE || dbUrlConfig.database || 'livechatnemark',
        connectionLimit: 50,
        connectTimeout: 30000,       // 30s — wait longer for remote DB
        acquireTimeout: 30000,       // 30s — pool acquisition timeout
        idleTimeout: 60000,          // 60s — close idle connections
        resetAfterUse: false,        // reuse connections without reset
    });

    return new PrismaClient({
        adapter,
        log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

export default prisma;
