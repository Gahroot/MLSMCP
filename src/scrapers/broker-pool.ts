/**
 * Broker Pool Rotation Manager
 * Production-ready weighted random selection with health tracking
 */

export type IdxPlatform = 'idx-broker' | 'showcase-idx' | 'diverse-solutions' | 'custom';
export type BrokerStatus = 'active' | 'throttled' | 'failed';

export interface BrokerSource {
  id: string;
  url: string;
  market: string;
  idxPlatform: IdxPlatform;
  weight: number; // 1-10 reliability score
  lastUsed: number; // Unix timestamp
  failureCount: number;
  status: BrokerStatus;
}

interface BrokerConfig {
  brokers: BrokerSource[];
}

export class BrokerPoolManager {
  private brokers: Map<string, BrokerSource> = new Map();
  private readonly configPath: string;
  private readonly recentlyUsedThresholdMs: number = 10 * 60 * 1000; // 10 minutes
  private readonly failureThreshold: number = 3;

  constructor(configPath: string = '/home/groot/daddy/mlsscrape/config/broker-sources.json') {
    this.configPath = configPath;
  }

  /**
   * Load brokers from configuration file
   * @throws {Error} If config file cannot be read or is invalid
   */
  async loadBrokers(): Promise<void> {
    try {
      const fs = await import('fs/promises');
      const configData = await fs.readFile(this.configPath, 'utf-8');
      const config: BrokerConfig = JSON.parse(configData);

      if (!config.brokers || !Array.isArray(config.brokers)) {
        throw new Error('Invalid broker configuration: missing or invalid brokers array');
      }

      this.brokers.clear();
      for (const broker of config.brokers) {
        this.validateBroker(broker);
        this.brokers.set(broker.id, { ...broker });
      }

      if (this.brokers.size === 0) {
        throw new Error('No brokers loaded from configuration');
      }
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`Failed to load broker configuration: ${error.message}`);
      }
      throw new Error('Failed to load broker configuration: Unknown error');
    }
  }

  /**
   * Validate broker configuration
   * @throws {Error} If broker data is invalid
   */
  private validateBroker(broker: Partial<BrokerSource>): asserts broker is BrokerSource {
    const requiredFields: (keyof BrokerSource)[] = ['id', 'url', 'market', 'idxPlatform', 'weight'];

    for (const field of requiredFields) {
      if (!broker[field] && broker[field] !== 0) {
        throw new Error(`Broker missing required field: ${field}`);
      }
    }

    if (typeof broker.weight !== 'number' || broker.weight < 1 || broker.weight > 10) {
      throw new Error(`Invalid weight for broker ${broker.id}: must be 1-10`);
    }

    const validPlatforms: IdxPlatform[] = ['idx-broker', 'showcase-idx', 'diverse-solutions', 'custom'];
    if (!validPlatforms.includes(broker.idxPlatform as IdxPlatform)) {
      throw new Error(`Invalid idxPlatform for broker ${broker.id}: ${broker.idxPlatform}`);
    }

    // Set defaults for optional fields
    if (broker.lastUsed === undefined) broker.lastUsed = 0;
    if (broker.failureCount === undefined) broker.failureCount = 0;
    if (!broker.status) broker.status = 'active';
  }

  /**
   * Select brokers for query using weighted random selection
   * @param market - Target market (e.g., "birmingham-mi")
   * @param count - Number of brokers to select (2 or 3)
   * @returns Array of selected brokers
   * @throws {Error} If insufficient brokers available
   */
  selectBrokersForQuery(market: string, count: 2 | 3): BrokerSource[] {
    if (!market || market.trim().length === 0) {
      throw new Error('Market parameter is required');
    }

    if (count !== 2 && count !== 3) {
      throw new Error('Count must be 2 or 3');
    }

    const now = Date.now();
    const eligibleBrokers = this.getEligibleBrokers(market, now);

    if (eligibleBrokers.length === 0) {
      throw new Error(`No eligible brokers available for market: ${market}`);
    }

    if (eligibleBrokers.length < count) {
      throw new Error(
        `Insufficient brokers for market ${market}: requested ${count}, available ${eligibleBrokers.length}`
      );
    }

    return this.weightedRandomSelection(eligibleBrokers, count);
  }

  /**
   * Filter brokers by eligibility criteria
   */
  private getEligibleBrokers(market: string, now: number): BrokerSource[] {
    const eligible: BrokerSource[] = [];

    for (const broker of this.brokers.values()) {
      // Filter by market
      if (broker.market !== market) continue;

      // Filter out failed/throttled
      if (broker.status === 'failed' || broker.status === 'throttled') continue;

      // Filter out recently used
      if (now - broker.lastUsed < this.recentlyUsedThresholdMs) continue;

      eligible.push(broker);
    }

    return eligible;
  }

  /**
   * Weighted random selection algorithm using cumulative weights
   */
  private weightedRandomSelection(brokers: BrokerSource[], count: number): BrokerSource[] {
    const selected: BrokerSource[] = [];
    const available = [...brokers];

    for (let i = 0; i < count && available.length > 0; i++) {
      // Calculate cumulative weights
      const cumulativeWeights: number[] = [];
      let sum = 0;

      for (const broker of available) {
        sum += broker.weight;
        cumulativeWeights.push(sum);
      }

      // Generate random number in range [0, sum)
      const random = Math.random() * sum;

      // Binary search for weighted selection
      let selectedIndex = 0;
      for (let j = 0; j < cumulativeWeights.length; j++) {
        const weight = cumulativeWeights[j];
        if (weight !== undefined && random < weight) {
          selectedIndex = j;
          break;
        }
      }

      // Add selected broker and remove from available pool
      const selectedBroker = available[selectedIndex];
      if (selectedBroker !== undefined) {
        selected.push(selectedBroker);
        available.splice(selectedIndex, 1);
      }
    }

    return selected;
  }

  /**
   * Record successful broker usage
   * Resets failure count and updates lastUsed timestamp
   */
  recordSuccess(brokerId: string): void {
    const broker = this.brokers.get(brokerId);

    if (!broker) {
      throw new Error(`Broker not found: ${brokerId}`);
    }

    broker.failureCount = 0;
    broker.lastUsed = Date.now();

    // Restore to active if was throttled
    if (broker.status === 'throttled') {
      broker.status = 'active';
    }
  }

  /**
   * Record broker failure
   * Increments failure count and throttles after threshold
   */
  recordFailure(brokerId: string): void {
    const broker = this.brokers.get(brokerId);

    if (!broker) {
      throw new Error(`Broker not found: ${brokerId}`);
    }

    broker.failureCount++;
    broker.lastUsed = Date.now();

    if (broker.failureCount >= this.failureThreshold) {
      broker.status = 'throttled';
    }
  }

  /**
   * Health check: mark brokers as failed if down
   * @param brokerId - Broker to check
   * @param isHealthy - Health check result
   */
  updateBrokerHealth(brokerId: string, isHealthy: boolean): void {
    const broker = this.brokers.get(brokerId);

    if (!broker) {
      throw new Error(`Broker not found: ${brokerId}`);
    }

    if (isHealthy) {
      broker.status = 'active';
      broker.failureCount = 0;
    } else {
      broker.status = 'failed';
    }
  }

  /**
   * Get current broker status
   */
  getBrokerStatus(brokerId: string): BrokerSource {
    const broker = this.brokers.get(brokerId);

    if (!broker) {
      throw new Error(`Broker not found: ${brokerId}`);
    }

    return { ...broker };
  }

  /**
   * Get all brokers for a specific market
   */
  getBrokersByMarket(market: string): BrokerSource[] {
    const brokers: BrokerSource[] = [];

    for (const broker of this.brokers.values()) {
      if (broker.market === market) {
        brokers.push({ ...broker });
      }
    }

    return brokers;
  }

  /**
   * Get all brokers
   */
  getAllBrokers(): BrokerSource[] {
    return Array.from(this.brokers.values()).map(broker => ({ ...broker }));
  }

  /**
   * Manually set broker status
   */
  setBrokerStatus(brokerId: string, status: BrokerStatus): void {
    const broker = this.brokers.get(brokerId);

    if (!broker) {
      throw new Error(`Broker not found: ${brokerId}`);
    }

    broker.status = status;
  }

  /**
   * Reset broker failure count
   */
  resetBrokerFailures(brokerId: string): void {
    const broker = this.brokers.get(brokerId);

    if (!broker) {
      throw new Error(`Broker not found: ${brokerId}`);
    }

    broker.failureCount = 0;
    if (broker.status === 'throttled') {
      broker.status = 'active';
    }
  }
}
