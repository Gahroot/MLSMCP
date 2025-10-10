/**
 * Custom error classes for MLS scraper
 */

export class ScraperError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly retryable: boolean = false,
    public readonly context?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'ScraperError';
    Error.captureStackTrace(this, this.constructor);
  }
}

export class TimeoutError extends ScraperError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, 'TIMEOUT', true, context);
    this.name = 'TimeoutError';
  }
}

export class BlockedError extends ScraperError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, 'BLOCKED', false, context);
    this.name = 'BlockedError';
  }
}

export class NotFoundError extends ScraperError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, 'NOT_FOUND', false, context);
    this.name = 'NotFoundError';
  }
}

export class ParseError extends ScraperError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, 'PARSE_ERROR', false, context);
    this.name = 'ParseError';
  }
}

export class NetworkError extends ScraperError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, 'NETWORK_ERROR', true, context);
    this.name = 'NetworkError';
  }
}

export class RateLimitError extends ScraperError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, 'RATE_LIMIT', true, context);
    this.name = 'RateLimitError';
  }
}

export class CaptchaError extends ScraperError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, 'CAPTCHA_DETECTED', false, context);
    this.name = 'CaptchaError';
  }
}

export function isScraperError(error: unknown): error is ScraperError {
  return error instanceof ScraperError;
}

export function createErrorFromCode(code: string, message: string, context?: Record<string, unknown>): ScraperError {
  switch (code) {
    case 'TIMEOUT':
      return new TimeoutError(message, context);
    case 'BLOCKED':
      return new BlockedError(message, context);
    case 'NOT_FOUND':
      return new NotFoundError(message, context);
    case 'PARSE_ERROR':
      return new ParseError(message, context);
    case 'NETWORK_ERROR':
      return new NetworkError(message, context);
    case 'RATE_LIMIT':
      return new RateLimitError(message, context);
    case 'CAPTCHA_DETECTED':
      return new CaptchaError(message, context);
    default:
      return new ScraperError(message, code, false, context);
  }
}
