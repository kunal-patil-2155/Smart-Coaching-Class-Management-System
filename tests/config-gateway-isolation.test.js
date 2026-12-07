import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveGatewayConfig,
  STAGING_GATEWAY_BASE_URL,
  PRODUCTION_GATEWAY_BASE_URL,
} from '../js/config.js';

describe('Gateway Runtime Override Isolation', () => {
  it('1. Production selects its configured production URL', () => {
    const cfg = resolveGatewayConfig('production');
    assert.equal(cfg.environment, 'production');
    assert.equal(cfg.baseUrl, PRODUCTION_GATEWAY_BASE_URL);
    assert.equal(cfg.baseUrl, 'https://smartclasshub-gateway-production.kp5443319.workers.dev');
  });

  it('2. Staging selects its configured staging URL', () => {
    const cfg = resolveGatewayConfig('staging');
    assert.equal(cfg.environment, 'staging');
    assert.equal(cfg.baseUrl, STAGING_GATEWAY_BASE_URL);
  });

  it('3. Production rejects staging URL override', () => {
    assert.throws(
      () => resolveGatewayConfig('production', { baseUrl: STAGING_GATEWAY_BASE_URL }),
      /Production Gateway URL is not configured|rejected/
    );
  });

  it('4. Staging rejects arbitrary external URLs and malformed URLs', () => {
    assert.throws(
      () => resolveGatewayConfig('staging', { baseUrl: 'https://evil.example.com' }),
      /rejected/
    );
    assert.throws(
      () => resolveGatewayConfig('staging', { baseUrl: 'not-a-valid-url' }),
      /Invalid Gateway override URL/
    );
  });

  it('5. Staging accepts valid same-environment override (staging URL or localhost)', () => {
    const same = resolveGatewayConfig('staging', { baseUrl: STAGING_GATEWAY_BASE_URL });
    assert.equal(same.baseUrl, STAGING_GATEWAY_BASE_URL);

    const local = resolveGatewayConfig('staging', { baseUrl: 'http://localhost:8787' });
    assert.equal(local.baseUrl, 'http://localhost:8787');
  });
});
