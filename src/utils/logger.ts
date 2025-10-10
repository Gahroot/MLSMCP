/**
 * Production-ready file-based logger with log level filtering and rotation
 * NO console.log allowed - breaks MCP stdio transport
 */

import { appendFileSync, existsSync, mkdirSync, statSync, renameSync, readdirSync } from 'fs';
import { join, dirname } from 'path';

type LogLevel = 'error' | 'warn' | 'info' | 'debug';

const LOG_LEVELS: Record<LogLevel, number> = {
  error: 0,
  warn: 1,
  info: 2,
  debug: 3,
};

interface LogEntry {
  timestamp: string;
  level: LogLevel;
  message: string;
  meta?: unknown;
}

export class Logger {
  private logPath: string;
  private logLevel: LogLevel;
  private readonly maxLogSizeMB: number = 10;
  private readonly maxLogFiles: number = 5;

  constructor(logPath: string = join(process.cwd(), 'logs', 'mcp-server.log'), logLevel: LogLevel = 'info') {
    this.logPath = logPath;
    this.logLevel = logLevel;

    // Ensure log directory exists
    const logDir = dirname(this.logPath);
    if (!existsSync(logDir)) {
      mkdirSync(logDir, { recursive: true });
    }

    // Initialize log file
    if (!existsSync(this.logPath)) {
      try {
        appendFileSync(this.logPath, `# Log started at ${new Date().toISOString()}\n`, 'utf8');
      } catch {
        // Silent fail
      }
    }

    // Check if rotation needed
    this.checkRotation();
  }

  /**
   * Set log level at runtime
   */
  setLogLevel(level: LogLevel): void {
    this.logLevel = level;
  }

  /**
   * Check if log file needs rotation
   */
  private checkRotation(): void {
    try {
      if (!existsSync(this.logPath)) return;

      const stats = statSync(this.logPath);
      const fileSizeMB = stats.size / (1024 * 1024);

      if (fileSizeMB >= this.maxLogSizeMB) {
        this.rotateLog();
      }
    } catch {
      // Silent fail
    }
  }

  /**
   * Rotate log file when it gets too large
   */
  private rotateLog(): void {
    try {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const rotatedPath = this.logPath.replace('.log', `-${timestamp}.log`);

      renameSync(this.logPath, rotatedPath);

      // Clean up old rotated logs
      this.cleanupOldLogs();
    } catch {
      // Silent fail
    }
  }

  /**
   * Remove old rotated log files
   */
  private cleanupOldLogs(): void {
    try {
      const logDir = dirname(this.logPath);
      const logFileName = this.logPath.split('/').pop();
      if (!logFileName) return;

      const baseFileName = logFileName.replace('.log', '');
      const files = readdirSync(logDir);

      const rotatedLogs = files
        .filter(file => file.startsWith(baseFileName) && file.endsWith('.log') && file !== logFileName)
        .map(file => ({
          name: file,
          path: join(logDir, file),
          mtime: statSync(join(logDir, file)).mtime.getTime(),
        }))
        .sort((a, b) => b.mtime - a.mtime);

      // Keep only the most recent N rotated logs
      rotatedLogs.slice(this.maxLogFiles).forEach(log => {
        try {
          const fs = require('fs');
          fs.unlinkSync(log.path);
        } catch {
          // Silent fail
        }
      });
    } catch {
      // Silent fail
    }
  }

  /**
   * Check if message should be logged based on level
   */
  private shouldLog(level: LogLevel): boolean {
    return LOG_LEVELS[level] <= LOG_LEVELS[this.logLevel];
  }

  /**
   * Write log entry to file
   */
  private write(level: LogLevel, message: string, meta?: unknown): void {
    if (!this.shouldLog(level)) {
      return;
    }

    const logEntry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      message,
      ...(meta !== undefined && { meta }),
    };

    const logLine = JSON.stringify(logEntry) + '\n';

    try {
      appendFileSync(this.logPath, logLine, 'utf8');
      this.checkRotation();
    } catch {
      // Silent fail - avoid console.log which breaks stdio
    }
  }

  /**
   * Log info message
   */
  info(message: string, meta?: unknown): void {
    this.write('info', message, meta);
  }

  /**
   * Log error message
   */
  error(message: string, meta?: unknown): void {
    this.write('error', message, meta);
  }

  /**
   * Log warning message
   */
  warn(message: string, meta?: unknown): void {
    this.write('warn', message, meta);
  }

  /**
   * Log debug message
   */
  debug(message: string, meta?: unknown): void {
    this.write('debug', message, meta);
  }

  /**
   * Get current log path
   */
  getLogPath(): string {
    return this.logPath;
  }

  /**
   * Get current log level
   */
  getLogLevel(): LogLevel {
    return this.logLevel;
  }
}

// Export singleton instance
// This will be initialized with config values in index.ts
export const logger = new Logger();
