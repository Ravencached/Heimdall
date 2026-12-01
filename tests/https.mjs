import assert from 'node:assert/strict';
import { request } from 'node:https';
import { readFile } from 'node:fs/promises';
import { X509Certificate } from 'node:crypto';
import { checkServerIdentity } from 'node:tls';

const origin = process.env.HEIMDALL_ORIGIN || 'https://127.0.0.1:18443';
const ca = new X509Certificate(await readFile(process.env.HEIMDALL_TEST_CA || 'runtime/Heimdall-Tablet-CA.cer')).toString();

function call(path, method = 'GET', payload, headers = {}, readEvent = false) {
  return new Promise((resolve, reject) => {
    const req = request(origin + path, { method, ca, checkServerIdentity: (_, cert) => checkServerIdentity(new URL(origin).hostname, cert),
      headers: { ...headers, ...(payload ? { 'Content-Type': 'application/json' } : {}) } }, res => {
      let body = '';
      res.setEncoding('utf8');
      const complete = () => resolve({ status: res.statusCode, headers: res.headers, body });
      res.on('data', chunk => {
        body += chunk;
        if (readEvent && body.includes('\n\n')) { complete(); res.destroy(); }
      });
      res.on('end', complete);
      res.on('error', reject);
    });
    req.setTimeout(8000, () => req.destroy(new Error('HTTPS API test timed out')));
    req.on('error', reject);
    req.end(payload ? JSON.stringify(payload) : undefined);
  });
}

const api = '/api/v1';
const originHeader = { Origin: origin };
const action = api + '/actions/audio';
assert.equal((await call('/health')).status, 200);
assert.equal((await call(api + '/telemetry')).status, 401);
assert.equal((await call(api + '/telemetry/stream')).status, 401);
assert.equal((await call(api + '/telemetry', 'GET', undefined, { Host: 'untrusted.test' })).status, 421);
assert.equal((await call(action, 'POST', { action: 'up' }, originHeader)).status, 403);
assert.equal((await call(api + '/pair', 'POST', { code: process.env.HEIMDALL_TEST_CODE }, { Origin: 'https://untrusted.test' })).status, 403);
const paired = await call(api + '/pair', 'POST', { code: process.env.HEIMDALL_TEST_CODE }, originHeader);
assert.equal(paired.status, 200);
const token = paired.headers['set-cookie'][0];
for (const attribute of ['secure', 'httponly', 'samesite=strict', 'path=/']) assert.ok(token.toLowerCase().includes(attribute));
const session = JSON.parse(paired.body);
const shouldControl = process.env.HEIMDALL_TEST_CONTROL === 'true';
assert.equal(session.control, shouldControl);
const auth = { ...originHeader, Cookie: token.split(';')[0] };
assert.equal((await call(api + '/pair', 'POST', { code: process.env.HEIMDALL_TEST_CODE }, originHeader)).status, 401);
assert.equal((await call(action, 'POST', { action: 'invalid' }, auth)).status, 403);
const withCsrf = { ...auth, 'X-Heimdall-CSRF': session.csrf };
assert.equal((await call(action, 'POST', { action: 'invalid' }, { ...withCsrf, Origin: 'https://untrusted.test' })).status, 403);
assert.equal((await call(action, 'POST', { action: 'invalid' }, withCsrf)).status, shouldControl ? 400 : 403);
assert.equal((await call(api + '/actions/button', 'POST', { action: 'not-configured' }, withCsrf)).status, shouldControl ? 400 : 403);
assert.equal((await call(api + '/actions/button', 'POST', { action: 'hdr', profile: 'not-configured' }, withCsrf)).status, shouldControl ? 400 : 403);
if (!shouldControl) assert.equal((await call(api + '/actions/macro', 'POST', { action: 'a'.repeat(32) }, withCsrf)).status, 403);
const buttons = await call(api + '/buttons', 'GET', undefined, auth);
assert.equal(buttons.status, 200);
assert.ok(Array.isArray(JSON.parse(buttons.body).buttons));
const telemetry = await call(api + '/telemetry', 'GET', undefined, auth);
assert.equal(telemetry.status, 200);
const data = JSON.parse(telemetry.body);
if (process.env.HEIMDALL_TEST_WINDOWS_ONLY === 'true') {
  assert.equal(data.metrics['gpu.load'].value, null);
  assert.equal(data.metrics['gpu.load'].reason, 'hardware_collection_disabled');
  if (shouldControl) {
    const failed = await call(action, 'POST', { action: 'up' }, withCsrf);
    assert.equal(failed.status, 200);
    assert.equal(JSON.parse(failed.body).status, 'unknown');
  }
} else {
  assert.equal(data.metrics['gpu.load'].status, 'live');
  assert.equal(data.metrics['cpu.clock'].status, 'live');
  assert.equal(data.metrics['gpu.junction'].status, 'live');
}
const stream = await call(api + '/telemetry/stream', 'GET', undefined, auth, true);
assert.equal(stream.status, 200);
assert.match(stream.headers['content-type'], /^text\/event-stream/);
assert.ok(JSON.parse(stream.body.split('\n')[0].slice(6)).telemetry.collectedAt);
assert.equal((await call(api + '/session/revoke', 'POST', undefined, withCsrf)).status, 204);
assert.equal((await call(api + '/telemetry', 'GET', undefined, auth)).status, 401);
console.log(`Trusted TLS, authenticated SSE, pairing, ${shouldControl ? 'control' : 'read-only'} scope, CSRF, and revocation passed.`);
