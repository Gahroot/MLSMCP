import { describe, it, expect } from 'vitest';
import {
  getRandomUserAgent,
  getRandomDelay,
  randomDelay,
  getViewportSize,
  generateRandomMousePath,
  getRandomScrollAmount,
  getHumanTypingDelay,
  hasCaptchaIndicators,
} from '../../src/utils/anti-bot';

describe('anti-bot utilities', () => {
  describe('getRandomUserAgent', () => {
    it('should return a user agent string', () => {
      const userAgent = getRandomUserAgent();

      expect(typeof userAgent).toBe('string');
      expect(userAgent.length).toBeGreaterThan(0);
    });

    it('should return valid user agent format', () => {
      const userAgent = getRandomUserAgent();

      expect(userAgent).toMatch(/Mozilla\/5\.0/);
    });

    it('should return different user agents on multiple calls', () => {
      const agents = new Set();

      for (let i = 0; i < 20; i++) {
        agents.add(getRandomUserAgent());
      }

      expect(agents.size).toBeGreaterThan(1);
    });

    it('should include various browser types', () => {
      const agents = new Set();

      for (let i = 0; i < 50; i++) {
        const agent = getRandomUserAgent();

        if (agent.includes('iPhone')) agents.add('iPhone');
        if (agent.includes('Android')) agents.add('Android');
        if (agent.includes('Chrome')) agents.add('Chrome');
        if (agent.includes('Safari')) agents.add('Safari');
      }

      expect(agents.size).toBeGreaterThan(1);
    });
  });

  describe('getRandomDelay', () => {
    it('should return delay within default range', () => {
      const delay = getRandomDelay();

      expect(delay).toBeGreaterThanOrEqual(100);
      expect(delay).toBeLessThanOrEqual(300);
    });

    it('should return delay within custom range', () => {
      const delay = getRandomDelay(500, 1000);

      expect(delay).toBeGreaterThanOrEqual(500);
      expect(delay).toBeLessThanOrEqual(1000);
    });

    it('should return integer values', () => {
      const delay = getRandomDelay(100, 500);

      expect(Number.isInteger(delay)).toBe(true);
    });

    it('should handle min equal to max', () => {
      const delay = getRandomDelay(250, 250);

      expect(delay).toBe(250);
    });

    it('should vary across multiple calls', () => {
      const delays = new Set();

      for (let i = 0; i < 20; i++) {
        delays.add(getRandomDelay(100, 500));
      }

      expect(delays.size).toBeGreaterThan(1);
    });
  });

  describe('randomDelay', () => {
    it('should delay execution', async () => {
      const start = Date.now();
      await randomDelay(100, 200);
      const elapsed = Date.now() - start;

      expect(elapsed).toBeGreaterThanOrEqual(100);
      expect(elapsed).toBeLessThan(250);
    });

    it('should handle very short delays', async () => {
      const start = Date.now();
      await randomDelay(1, 5);
      const elapsed = Date.now() - start;

      expect(elapsed).toBeGreaterThanOrEqual(0);
      expect(elapsed).toBeLessThan(50);
    });
  });

  describe('getViewportSize', () => {
    it('should return viewport with width and height', () => {
      const viewport = getViewportSize();

      expect(viewport).toHaveProperty('width');
      expect(viewport).toHaveProperty('height');
      expect(typeof viewport.width).toBe('number');
      expect(typeof viewport.height).toBe('number');
    });

    it('should return realistic viewport dimensions', () => {
      const viewport = getViewportSize();

      expect(viewport.width).toBeGreaterThan(0);
      expect(viewport.height).toBeGreaterThan(0);
      expect(viewport.width).toBeLessThanOrEqual(1920);
      expect(viewport.height).toBeLessThanOrEqual(1080);
    });

    it('should vary viewport sizes', () => {
      const sizes = new Set();

      for (let i = 0; i < 20; i++) {
        const viewport = getViewportSize();
        sizes.add(`${viewport.width}x${viewport.height}`);
      }

      expect(sizes.size).toBeGreaterThan(1);
    });

    it('should return common viewport sizes', () => {
      const commonSizes = [
        '1920x1080',
        '1366x768',
        '414x896',
        '375x667',
        '360x740',
      ];

      const found = new Set();

      for (let i = 0; i < 50; i++) {
        const viewport = getViewportSize();
        const sizeStr = `${viewport.width}x${viewport.height}`;

        if (commonSizes.includes(sizeStr)) {
          found.add(sizeStr);
        }
      }

      expect(found.size).toBeGreaterThan(0);
    });
  });

  describe('generateRandomMousePath', () => {
    it('should generate path with correct number of steps', () => {
      const path = generateRandomMousePath(0, 0, 100, 100, 10);

      expect(path).toHaveLength(11);
    });

    it('should start at starting coordinates', () => {
      const path = generateRandomMousePath(50, 75, 200, 150, 10);
      const first = path[0];

      expect(first?.x).toBeCloseTo(50, 0);
      expect(first?.y).toBeCloseTo(75, 0);
    });

    it('should end near ending coordinates', () => {
      const path = generateRandomMousePath(0, 0, 100, 100, 10);
      const last = path[path.length - 1];

      expect(last?.x).toBeCloseTo(100, 1);
      expect(last?.y).toBeCloseTo(100, 1);
    });

    it('should have natural variations in path', () => {
      const path = generateRandomMousePath(0, 0, 100, 100, 10);

      const xValues = path.map((p) => p.x);
      const yValues = path.map((p) => p.y);

      const xUnique = new Set(xValues.map((x) => Math.floor(x)));
      const yUnique = new Set(yValues.map((y) => Math.floor(y)));

      expect(xUnique.size).toBeGreaterThan(5);
      expect(yUnique.size).toBeGreaterThan(5);
    });

    it('should handle zero steps', () => {
      const path = generateRandomMousePath(0, 0, 100, 100, 0);

      expect(path).toHaveLength(1);
    });

    it('should handle negative coordinates', () => {
      const path = generateRandomMousePath(-50, -50, 50, 50, 5);

      expect(path).toHaveLength(6);
      expect(path[0]?.x).toBeCloseTo(-50, 0);
      expect(path[0]?.y).toBeCloseTo(-50, 0);
    });
  });

  describe('getRandomScrollAmount', () => {
    it('should return scroll within range', () => {
      const scroll = getRandomScrollAmount(1000);

      expect(scroll).toBeGreaterThanOrEqual(200);
      expect(scroll).toBeLessThanOrEqual(1000);
    });

    it('should return at least 20% of max', () => {
      const maxScroll = 500;
      const scroll = getRandomScrollAmount(maxScroll);

      expect(scroll).toBeGreaterThanOrEqual(maxScroll * 0.2);
    });

    it('should return at most max scroll', () => {
      const maxScroll = 800;
      const scroll = getRandomScrollAmount(maxScroll);

      expect(scroll).toBeLessThanOrEqual(maxScroll);
    });

    it('should vary across calls', () => {
      const scrolls = new Set();

      for (let i = 0; i < 20; i++) {
        scrolls.add(getRandomScrollAmount(1000));
      }

      expect(scrolls.size).toBeGreaterThan(1);
    });
  });

  describe('getHumanTypingDelay', () => {
    it('should return delay within human typing range', () => {
      const delay = getHumanTypingDelay();

      expect(delay).toBeGreaterThanOrEqual(50);
      expect(delay).toBeLessThanOrEqual(200);
    });

    it('should return integer values', () => {
      const delay = getHumanTypingDelay();

      expect(Number.isInteger(delay)).toBe(true);
    });

    it('should vary across calls', () => {
      const delays = new Set();

      for (let i = 0; i < 20; i++) {
        delays.add(getHumanTypingDelay());
      }

      expect(delays.size).toBeGreaterThan(1);
    });
  });

  describe('hasCaptchaIndicators', () => {
    it('should detect recaptcha', () => {
      const content = '<div id="recaptcha">Please verify you are human</div>';

      expect(hasCaptchaIndicators(content)).toBe(true);
    });

    it('should detect hcaptcha', () => {
      const content = '<div class="hcaptcha">Verify</div>';

      expect(hasCaptchaIndicators(content)).toBe(true);
    });

    it('should detect cloudflare', () => {
      const content = '<div>Cloudflare security check</div>';

      expect(hasCaptchaIndicators(content)).toBe(true);
    });

    it('should detect generic captcha', () => {
      const content = '<form>Please complete the CAPTCHA</form>';

      expect(hasCaptchaIndicators(content)).toBe(true);
    });

    it('should detect bot detection message', () => {
      const content = '<p>We detected unusual traffic from your network</p>';

      expect(hasCaptchaIndicators(content)).toBe(true);
    });

    it('should return false for normal content', () => {
      const content = '<html><body><h1>Welcome</h1><p>Normal page content</p></body></html>';

      expect(hasCaptchaIndicators(content)).toBe(false);
    });

    it('should be case insensitive', () => {
      const content1 = '<div>RECAPTCHA verification</div>';
      const content2 = '<div>ReCaptcha verification</div>';
      const content3 = '<div>rEcApTcHa verification</div>';

      expect(hasCaptchaIndicators(content1)).toBe(true);
      expect(hasCaptchaIndicators(content2)).toBe(true);
      expect(hasCaptchaIndicators(content3)).toBe(true);
    });

    it('should handle empty content', () => {
      expect(hasCaptchaIndicators('')).toBe(false);
    });

    it('should detect perimeterx', () => {
      const content = '<div>PerimeterX security</div>';

      expect(hasCaptchaIndicators(content)).toBe(true);
    });

    it('should detect distil networks', () => {
      const content = '<div>Distil protection</div>';

      expect(hasCaptchaIndicators(content)).toBe(true);
    });
  });
});
