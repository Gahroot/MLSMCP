/**
 * Test Helpers - MCP Server Testing Utilities
 */

import { vi } from 'vitest';
import type { Server } from '@modelcontextprotocol/sdk/server/index.js';

/**
 * Mock MCP Server response
 */
export interface MockToolResponse {
  content: Array<{
    type: 'text';
    text: string;
  }>;
  isError?: boolean;
}

/**
 * Create mock MCP server with spy handlers
 */
export function createMockMCPServer() {
  const handlers = new Map<string, (request: any) => Promise<any>>();

  const server = {
    setRequestHandler: vi.fn((type: string, handler: any) => {
      handlers.set(type, handler);
    }),
    getRequestHandler: (type: string) => handlers.get(type),
    connect: vi.fn(),
    close: vi.fn()
  };

  return server;
}

/**
 * Parse JSON from MCP tool response
 */
export function parseToolResponse<T = any>(response: MockToolResponse): T {
  const firstContent = response.content[0];
  if (!firstContent) {
    throw new Error('No content in response');
  }
  return JSON.parse(firstContent.text);
}

/**
 * Create mock tool call request
 */
export function createToolCallRequest(toolName: string, args: Record<string, any>) {
  return {
    params: {
      name: toolName,
      arguments: args
    }
  };
}

/**
 * Assert tool response is successful
 */
export function assertToolSuccess(response: MockToolResponse) {
  if (response.isError) {
    const data = parseToolResponse(response);
    throw new Error(`Tool returned error: ${data.message}`);
  }
}

/**
 * Assert tool response is error
 */
export function assertToolError(response: MockToolResponse) {
  if (!response.isError) {
    throw new Error('Expected tool to return error, but it succeeded');
  }
}

/**
 * Mock Playwright browser context
 */
export function createMockBrowser() {
  const pages: any[] = [];

  const mockPage = {
    goto: vi.fn().mockResolvedValue(undefined),
    waitForSelector: vi.fn().mockResolvedValue(undefined),
    evaluate: vi.fn().mockResolvedValue({}),
    $: vi.fn().mockResolvedValue(null),
    $$: vi.fn().mockResolvedValue([]),
    close: vi.fn().mockResolvedValue(undefined),
    content: vi.fn().mockResolvedValue('<html></html>'),
    url: vi.fn().mockReturnValue('https://example.com')
  };

  const mockContext = {
    newPage: vi.fn().mockImplementation(() => {
      pages.push(mockPage);
      return Promise.resolve(mockPage);
    }),
    close: vi.fn().mockResolvedValue(undefined),
    pages: () => pages
  };

  const mockBrowser = {
    newContext: vi.fn().mockResolvedValue(mockContext),
    close: vi.fn().mockResolvedValue(undefined),
    isConnected: vi.fn().mockReturnValue(true)
  };

  return { mockBrowser, mockContext, mockPage };
}

/**
 * Mock axios for external API calls
 */
export function createMockAxios() {
  return {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
    create: vi.fn().mockReturnThis()
  };
}

/**
 * Sleep utility for async tests
 */
export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Wait for condition with timeout
 */
export async function waitForCondition(
  condition: () => boolean | Promise<boolean>,
  timeout: number = 5000,
  interval: number = 100
): Promise<void> {
  const startTime = Date.now();

  while (Date.now() - startTime < timeout) {
    if (await condition()) {
      return;
    }
    await sleep(interval);
  }

  throw new Error(`Condition not met within ${timeout}ms`);
}

/**
 * Create mock file system operations
 */
export function createMockFS() {
  const files = new Map<string, string>();

  return {
    readFile: vi.fn((path: string) => {
      const content = files.get(path);
      if (!content) {
        return Promise.reject(new Error(`File not found: ${path}`));
      }
      return Promise.resolve(content);
    }),
    writeFile: vi.fn((path: string, content: string) => {
      files.set(path, content);
      return Promise.resolve();
    }),
    appendFile: vi.fn((path: string, content: string) => {
      const existing = files.get(path) || '';
      files.set(path, existing + content);
      return Promise.resolve();
    }),
    unlink: vi.fn((path: string) => {
      files.delete(path);
      return Promise.resolve();
    }),
    existsSync: vi.fn((path: string) => files.has(path)),
    getFile: (path: string) => files.get(path),
    clear: () => files.clear()
  };
}
