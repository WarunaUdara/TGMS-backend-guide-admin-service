/**
 * Standalone Express Server
 * For local development without Azure Functions
 *
 * Usage: bun run dev:express or npm run dev:express
 */

import { createApp } from './app.js';
import { logger, disconnectPrisma, checkDatabaseConnection } from './lib/index.js';

// Validate required environment variables
function validateEnv(): void {
  const required = ['DATABASE_URL'];
  const missing = required.filter((key) => !process.env[key]);

  if (missing.length > 0) {
    console.error('='.repeat(60));
    console.error('ERROR: Missing required environment variables:');
    missing.forEach((key) => console.error(`  - ${key}`));
    console.error('');
    console.error('Please ensure your .env file contains:');
    console.error(
      '  DATABASE_URL=postgresql://user:password@host:5432/dbname?sslmode=require'
    );
    console.error('='.repeat(60));
    process.exit(1);
  }
}

// Startup function
async function startServer(): Promise<void> {
  // Validate environment
  validateEnv();

  const PORT = process.env.PORT || 3000;
  const app = createApp();

  // Test database connection before starting
  console.log('Testing database connection...');
  const dbConnected = await checkDatabaseConnection();

  if (!dbConnected) {
    console.error('='.repeat(60));
    console.error('ERROR: Cannot connect to database');
    console.error('');
    console.error(
      'Current DATABASE_URL pattern: postgresql://...@' +
        (process.env.DATABASE_URL?.split('@')[1]?.split('/')[0] || 'unknown')
    );
    console.error('');
    console.error('Please check:');
    console.error('  1. Database server is running');
    console.error('  2. DATABASE_URL in .env is correct');
    console.error('  3. Network/firewall allows connection');
    console.error('  4. SSL settings match your database');
    console.error('='.repeat(60));
    process.exit(1);
  }

  console.log('Database connection successful!');

  // Start the server
  const server = app.listen(PORT, () => {
    console.log('='.repeat(60));
    logger.info(`TGMS Guide Service started on port ${PORT}`);
    console.log('');
    console.log(`  API Documentation: http://localhost:${PORT}/api/docs`);
    console.log(`  API Spec (JSON):   http://localhost:${PORT}/api/docs.json`);
    console.log(`  Health Check:      http://localhost:${PORT}/api/health`);
    console.log('');
    console.log('='.repeat(60));
  });

  // Graceful shutdown
  const shutdown = async (signal: string) => {
    logger.info(`${signal} received, shutting down gracefully`);

    server.close(async () => {
      logger.info('HTTP server closed');
      await disconnectPrisma();
      logger.info('Database connection closed');
      process.exit(0);
    });

    // Force shutdown after 10 seconds
    setTimeout(() => {
      logger.error('Forced shutdown after timeout');
      process.exit(1);
    }, 10000);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

// Start the server
startServer().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
