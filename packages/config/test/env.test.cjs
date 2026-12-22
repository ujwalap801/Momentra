const assert = require('node:assert/strict');
const test = require('node:test');
const { readApiConfig } = require('../dist');

test('uses defaults for missing or empty values', () => {
  const defaults = {
    nodeEnv: 'development',
    port: 3000,
    webOrigin: 'http://localhost:5173',
  };
  assert.deepEqual(readApiConfig({}), defaults);
  assert.deepEqual(readApiConfig({ NODE_ENV: '', PORT: '' }), defaults);
});

test('accepts supported environments and port boundaries', () => {
  assert.deepEqual(readApiConfig({ NODE_ENV: 'test', PORT: '1' }), {
    nodeEnv: 'test',
    port: 1,
    webOrigin: 'http://localhost:5173',
  });
  assert.deepEqual(readApiConfig({ NODE_ENV: 'production', PORT: '65535' }), {
    nodeEnv: 'production',
    port: 65535,
    webOrigin: 'http://localhost:5173',
  });
});

test('rejects unsupported configuration', () => {
  assert.throws(() => readApiConfig({ NODE_ENV: 'staging' }), /NODE_ENV/);
  for (const PORT of [
    '0',
    '65536',
    '-1',
    '3.5',
    '1e3',
    '0x50',
    ' 80 ',
    'unknown',
  ]) {
    assert.throws(() => readApiConfig({ PORT }), /PORT/);
  }
});
