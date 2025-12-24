/**
 * Azure Functions Entry Point
 * Registers HTTP triggers for the Express application
 */

import {
  app as azureApp,
  HttpRequest,
  HttpResponse,
  InvocationContext,
} from '@azure/functions';
import { createApp } from '../app.js';
import { logger, disconnectPrisma } from '../lib/index.js';

// Create Express app
const expressApp = createApp();

/**
 * Converts Azure HTTP Request to Express-compatible request
 */
async function convertRequest(request: HttpRequest): Promise<{
  method: string;
  url: string;
  headers: Record<string, string>;
  body: unknown;
}> {
  const headers: Record<string, string> = {};
  request.headers.forEach((value, key) => {
    headers[key] = value;
  });

  let body: unknown = undefined;
  if (request.body) {
    try {
      body = await request.json();
    } catch {
      try {
        body = await request.text();
      } catch {
        body = undefined;
      }
    }
  }

  return {
    method: request.method,
    url: request.url,
    headers,
    body,
  };
}

/**
 * Main HTTP trigger handler
 * Routes all requests through Express
 */
async function httpTrigger(
  request: HttpRequest,
  context: InvocationContext
): Promise<HttpResponse> {
  const startTime = Date.now();

  try {
    const req = await convertRequest(request);

    // Extract path from URL for Express routing
    const urlObj = new URL(request.url);
    const path = urlObj.pathname;

    logger.debug('Incoming Azure Function request', {
      invocationId: context.invocationId,
      method: req.method,
      path,
    });

    // Create a promise to handle the Express response
    return new Promise((resolve) => {
      // Create mock request/response objects for Express
      const mockReq = {
        method: req.method,
        url: path,
        path: path,
        originalUrl: path + urlObj.search,
        headers: req.headers,
        body: req.body,
        query: Object.fromEntries(urlObj.searchParams),
        params: {},
        get: (name: string) => req.headers[name.toLowerCase()],
        connection: { remoteAddress: req.headers['x-forwarded-for'] || 'unknown' },
        ip: req.headers['x-forwarded-for'] || 'unknown',
      };

      const responseHeaders: Record<string, string> = {};
      let responseStatus = 200;
      const responseChunks: Buffer[] = [];

      const mockRes = {
        statusCode: 200,
        status: (code: number) => {
          responseStatus = code;
          mockRes.statusCode = code;
          return mockRes;
        },
        setHeader: (name: string, value: string) => {
          responseHeaders[name.toLowerCase()] = value;
          return mockRes;
        },
        set: (name: string, value: string) => {
          responseHeaders[name.toLowerCase()] = value;
          return mockRes;
        },
        getHeader: (name: string) => responseHeaders[name.toLowerCase()],
        removeHeader: (name: string) => {
          delete responseHeaders[name.toLowerCase()];
        },
        write: (chunk: string | Buffer) => {
          if (typeof chunk === 'string') {
            responseChunks.push(Buffer.from(chunk));
          } else {
            responseChunks.push(chunk);
          }
          return true;
        },
        end: (chunk?: string | Buffer) => {
          if (chunk) {
            if (typeof chunk === 'string') {
              responseChunks.push(Buffer.from(chunk));
            } else {
              responseChunks.push(chunk);
            }
          }

          const body = Buffer.concat(responseChunks).toString();
          const duration = Date.now() - startTime;

          logger.debug('Azure Function response', {
            invocationId: context.invocationId,
            status: responseStatus,
            duration: `${duration}ms`,
          });

          resolve(
            new HttpResponse({
              status: responseStatus,
              headers: responseHeaders,
              body: body || undefined,
            })
          );
        },
        json: (data: unknown) => {
          responseHeaders['content-type'] = 'application/json';
          const jsonString = JSON.stringify(data);
          responseChunks.push(Buffer.from(jsonString));
          mockRes.end();
          return mockRes;
        },
        send: (data?: string | Buffer | object) => {
          if (data === undefined) {
            mockRes.end();
          } else if (typeof data === 'object') {
            mockRes.json(data);
          } else {
            mockRes.write(data);
            mockRes.end();
          }
          return mockRes;
        },
        on: () => mockRes,
        once: () => mockRes,
        emit: () => false,
        headersSent: false,
      };

      // Process through Express
      expressApp(mockReq as never, mockRes as never, () => {
        // If no handler matched, end with 404
        if (!mockRes.headersSent) {
          mockRes.status(404).json({
            status: 404,
            error: 'Not Found',
            message: `Route ${req.method} ${path} not found`,
            path: path,
            timestamp: new Date().toISOString(),
          });
        }
      });
    });
  } catch (error) {
    logger.error('Azure Function error', error as Error, {
      invocationId: context.invocationId,
    });

    return new HttpResponse({
      status: 500,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        status: 500,
        error: 'Internal Server Error',
        message: 'An unexpected error occurred',
        timestamp: new Date().toISOString(),
      }),
    });
  }
}

// Register HTTP triggers
azureApp.http('guides', {
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  authLevel: 'anonymous',
  route: 'guides/{*restOfPath}',
  handler: httpTrigger,
});

azureApp.http('guides-root', {
  methods: ['GET', 'POST', 'OPTIONS'],
  authLevel: 'anonymous',
  route: 'guides',
  handler: httpTrigger,
});

azureApp.http('licenses', {
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  authLevel: 'anonymous',
  route: 'licenses/{*restOfPath}',
  handler: httpTrigger,
});

azureApp.http('areas', {
  methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
  authLevel: 'anonymous',
  route: 'areas/{*restOfPath}',
  handler: httpTrigger,
});

azureApp.http('areas-root', {
  methods: ['GET', 'OPTIONS'],
  authLevel: 'anonymous',
  route: 'areas',
  handler: httpTrigger,
});

azureApp.http('uploads', {
  methods: ['POST', 'OPTIONS'],
  authLevel: 'anonymous',
  route: 'uploads/{*restOfPath}',
  handler: httpTrigger,
});

azureApp.http('health', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'health/{*restOfPath}',
  handler: httpTrigger,
});

azureApp.http('health-root', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'health',
  handler: httpTrigger,
});

azureApp.http('admin', {
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  authLevel: 'anonymous',
  route: 'admin/{*restOfPath}',
  handler: httpTrigger,
});

azureApp.http('availability', {
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  authLevel: 'anonymous',
  route: 'availability/{*restOfPath}',
  handler: httpTrigger,
});

// Swagger/API Documentation routes
azureApp.http('docs', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'docs',
  handler: httpTrigger,
});

azureApp.http('docs-assets', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'docs/{*restOfPath}',
  handler: httpTrigger,
});

azureApp.http('docs-json', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'docs.json',
  handler: httpTrigger,
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  logger.info('SIGTERM received, shutting down gracefully');
  await disconnectPrisma();
  process.exit(0);
});

process.on('SIGINT', async () => {
  logger.info('SIGINT received, shutting down gracefully');
  await disconnectPrisma();
  process.exit(0);
});

logger.info('TGMS Guide Service initialized');
