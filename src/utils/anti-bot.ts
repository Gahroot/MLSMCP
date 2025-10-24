/**
 * Anti-Bot Detection Utilities
 * Provides realistic user agents, delays, and viewport configurations
 */

const REALISTIC_USER_AGENTS = [
  // iPhone Safari
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1',

  // Android Chrome
  'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
  'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Mobile Safari/537.36',

  // Desktop Chrome
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',

  // Desktop Safari
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_2) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15',
];

export function getRandomUserAgent(): string {
  const randomIndex = Math.floor(Math.random() * REALISTIC_USER_AGENTS.length);
  const userAgent = REALISTIC_USER_AGENTS[randomIndex];
  if (userAgent === undefined) {
    return REALISTIC_USER_AGENTS[0] as string;
  }
  return userAgent;
}

export function getRandomDelay(min: number = 100, max: number = 300): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export async function randomDelay(min: number = 100, max: number = 300): Promise<void> {
  const delay = getRandomDelay(min, max);
  await new Promise(resolve => setTimeout(resolve, delay));
}

export function getViewportSize(): { width: number; height: number } {
  const viewports = [
    { width: 1920, height: 1080 }, // Desktop FHD
    { width: 1366, height: 768 },  // Laptop
    { width: 414, height: 896 },   // iPhone 11/XR
    { width: 375, height: 667 },   // iPhone SE
    { width: 360, height: 740 },   // Android
  ];

  const randomIndex = Math.floor(Math.random() * viewports.length);
  const viewport = viewports[randomIndex];
  if (viewport === undefined) {
    return { width: 1920, height: 1080 };
  }
  return viewport;
}

/**
 * Simulate human-like mouse movements
 */
export function generateRandomMousePath(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  steps: number = 10
): Array<{ x: number; y: number }> {
  const path: Array<{ x: number; y: number }> = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const isFirstOrLast = i === 0 || i === steps;
    const randomVariation = isFirstOrLast ? 0 : (Math.random() - 0.5) * 10;
    const x = startX + (endX - startX) * t + randomVariation;
    const y = startY + (endY - startY) * t + randomVariation;
    path.push({ x, y });
  }

  return path;
}

/**
 * Get random scroll amount for natural scrolling
 */
export function getRandomScrollAmount(maxScroll: number): number {
  return Math.floor(Math.random() * maxScroll * 0.8) + maxScroll * 0.2;
}

/**
 * Get realistic timing for actions
 */
export function getHumanTypingDelay(): number {
  return Math.floor(Math.random() * 150) + 50; // 50-200ms per keystroke
}

/**
 * Detect if page has CAPTCHA or bot detection
 */
export function hasCaptchaIndicators(pageContent: string): boolean {
  const captchaKeywords = [
    'recaptcha',
    'captcha',
    'hcaptcha',
    'cloudflare',
    'ddos-guard',
    'perimeterx',
    'distil',
    'incapsula',
    'bot detection',
    'unusual traffic'
  ];

  const lowerContent = pageContent.toLowerCase();
  return captchaKeywords.some(keyword => lowerContent.includes(keyword));
}
