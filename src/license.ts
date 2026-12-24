/**
 * Obsidian VaultBridge AI — 100% Offline Pro License Key Validator & Generator
 *
 * Zero network calls, zero license server, zero telemetry.
 * Format: VBPRO-<EDITION4>-<PAYLOAD8>-<CHECKSUM8>
 * Example: VBPRO-2026-A1B2C3D4-E5F60718
 */

import { createHash, timingSafeEqual } from 'crypto';

export const LICENSE_PREFIX = 'VBPRO';
export const LICENSE_SALT = 'Obsidian-VaultBridge-AI::OfflinePro::v1::LocalFirst';
export const LICENSE_REGEX = /^VBPRO-([A-Z0-9]{4})-([A-F0-9]{8})-([A-F0-9]{8})$/;

export const STOREFRONT_URLS = Object.freeze({
  afdian: 'https://afdian.com/a/vaultbridge',
  mianbaoduo: 'https://mbd.pub/o/vaultbridge',
  global: 'https://github.com/Shah-Limon/obsidian-vaultbridge-ai#pro-tier-offline-license',
});

export type ProFeatureId = 'mcp_server' | 'batch_autolinker' | 'custom_prompts';

export interface LicenseValidationResult {
  valid: boolean;
  tier: 'Pro' | 'Free';
  edition?: string;
  payload?: string;
  normalizedKey?: string;
  reason?: string;
}

export class ProLicenseRequiredError extends Error {
  public readonly code = 'PRO_LICENSE_REQUIRED';
  public readonly feature: string;
  public readonly validation: LicenseValidationResult;

  constructor(feature: string, validation: LicenseValidationResult) {
    super(
      `VaultBridge AI Pro license required for ${feature}. ` +
        `${validation.reason ?? 'Activate an offline VBPRO key in plugin settings.'}`,
    );
    this.name = 'ProLicenseRequiredError';
    this.feature = feature;
    this.validation = validation;
  }
}

/**
 * Compute deterministic 8-character uppercase SHA-256 checksum for an edition and payload.
 */
export function computeLicenseChecksum(edition: string, payload: string): string {
  return createHash('sha256')
    .update(`${LICENSE_SALT}:${LICENSE_PREFIX}-${edition}-${payload}`)
    .digest('hex')
    .slice(0, 8)
    .toUpperCase();
}

/**
 * Generate a valid offline Pro license key from a deterministic seed (order ID / receipt / email).
 * Designed for Afdian (爱发电), Mianbaoduo (面包多), or Paddle offline fulfillment.
 */
export function generateProLicenseKey(seed: string, edition = '2026'): string {
  const cleanEdition = String(edition || '2026')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .padEnd(4, '0')
    .slice(0, 4);

  const payload = createHash('sha256')
    .update(`vaultbridge-seed:${String(seed || 'default')}:${cleanEdition}`)
    .digest('hex')
    .slice(0, 8)
    .toUpperCase();

  const checksum = computeLicenseChecksum(cleanEdition, payload);
  return `${LICENSE_PREFIX}-${cleanEdition}-${payload}-${checksum}`;
}

/**
 * Validate an offline VaultBridge AI Pro license key using constant-time SHA-256 comparison.
 */
export function validateProLicenseKey(rawKey: string | undefined | null): LicenseValidationResult {
  if (typeof rawKey !== 'string' || !rawKey.trim()) {
    return {
      valid: false,
      tier: 'Free',
      reason: 'No Pro license key configured.',
    };
  }

  const normalized = rawKey.trim().toUpperCase();
  const match = LICENSE_REGEX.exec(normalized);
  if (!match) {
    return {
      valid: false,
      tier: 'Free',
      reason: 'Invalid license key format. Expected VBPRO-XXXX-XXXXXXXX-XXXXXXXX.',
    };
  }

  const [, edition, payload, providedChecksum] = match;
  const expectedChecksum = computeLicenseChecksum(edition, payload);

  const providedBuf = Buffer.from(providedChecksum, 'utf8');
  const expectedBuf = Buffer.from(expectedChecksum, 'utf8');

  if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
    return {
      valid: false,
      tier: 'Free',
      reason: 'License key checksum verification failed (key may be mistyped or tampered).',
    };
  }

  return {
    valid: true,
    tier: 'Pro',
    edition,
    payload,
    normalizedKey: normalized,
  };
}

/**
 * Convenience boolean check for Pro unlock state.
 */
export function isProUnlocked(rawKey: string | undefined | null): boolean {
  return validateProLicenseKey(rawKey).valid;
}

/**
 * Enforce an active offline Pro license before invoking Pro-only capabilities.
 */
export function assertProLicense(
  rawKey: string | undefined | null,
  featureLabel: string,
): LicenseValidationResult {
  const result = validateProLicenseKey(rawKey);
  if (!result.valid) {
    throw new ProLicenseRequiredError(featureLabel, result);
  }
  return result;
}
