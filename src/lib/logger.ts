/**
 * Logger utility for consistent logging across the service
 */

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

interface LogEntry {
  timestamp: string;
  level: LogLevel;
  message: string;
  context?: Record<string, unknown>;
  error?: Error;
}

const LOG_LEVELS: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

const getCurrentLogLevel = (): LogLevel => {
  const envLevel = process.env.LOG_LEVEL?.toLowerCase() as LogLevel;
  return LOG_LEVELS[envLevel] !== undefined ? envLevel : 'info';
};

const shouldLog = (level: LogLevel): boolean => {
  return LOG_LEVELS[level] >= LOG_LEVELS[getCurrentLogLevel()];
};

const formatLogEntry = (entry: LogEntry): string => {
  const base = `[${entry.timestamp}] [${entry.level.toUpperCase()}] ${entry.message}`;
  
  if (entry.context) {
    return `${base} ${JSON.stringify(entry.context)}`;
  }
  
  return base;
};

const createLogEntry = (
  level: LogLevel,
  message: string,
  context?: Record<string, unknown>,
  error?: Error
): LogEntry => ({
  timestamp: new Date().toISOString(),
  level,
  message,
  context,
  error,
});

export const logger = {
  debug(message: string, context?: Record<string, unknown>): void {
    if (shouldLog('debug')) {
      console.debug(formatLogEntry(createLogEntry('debug', message, context)));
    }
  },

  info(message: string, context?: Record<string, unknown>): void {
    if (shouldLog('info')) {
      console.info(formatLogEntry(createLogEntry('info', message, context)));
    }
  },

  warn(message: string, context?: Record<string, unknown>): void {
    if (shouldLog('warn')) {
      console.warn(formatLogEntry(createLogEntry('warn', message, context)));
    }
  },

  error(message: string, error?: Error, context?: Record<string, unknown>): void {
    if (shouldLog('error')) {
      const entry = createLogEntry('error', message, context, error);
      console.error(formatLogEntry(entry));
      if (error?.stack) {
        console.error(error.stack);
      }
    }
  },

  /**
   * Creates a child logger with predefined context
   */
  child(defaultContext: Record<string, unknown>) {
    return {
      debug: (message: string, context?: Record<string, unknown>) =>
        logger.debug(message, { ...defaultContext, ...context }),
      info: (message: string, context?: Record<string, unknown>) =>
        logger.info(message, { ...defaultContext, ...context }),
      warn: (message: string, context?: Record<string, unknown>) =>
        logger.warn(message, { ...defaultContext, ...context }),
      error: (message: string, error?: Error, context?: Record<string, unknown>) =>
        logger.error(message, error, { ...defaultContext, ...context }),
    };
  },
};

export default logger;
