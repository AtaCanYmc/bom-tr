import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
// @ts-expect-error The release scripts run as standalone JavaScript.
import { checkCws } from '../scripts/check-cws.mjs';
// @ts-expect-error The release scripts run as standalone JavaScript.
import { publishCws } from '../scripts/publish-cws.mjs';

test('Chrome Web Store gates undocumented data use and unexpected permissions', () => {
  const manifest = JSON.parse(readFileSync('public/manifest.json', 'utf8'));
  const policy = readFileSync('docs/privacy.md', 'utf8');
  const listing = readFileSync('CHROMEWEBSTORE.md', 'utf8');
  assert.deepEqual(checkCws(manifest, policy, listing), []);
  const errors = checkCws(
    { ...manifest, host_permissions: [...manifest.host_permissions, '<all_urls>'] },
    policy.replace('X-Watch-Key', ''),
    listing.replace('`activeTab` | permissions', '`activeTab` | other'),
  );
  assert.match(errors.join('\n'), /Unexpected host_permissions/);
  assert.match(errors.join('\n'), /X-Watch-Key/);
  assert.match(errors.join('\n'), /justification for activeTab/);
});

test('Chrome Web Store submits only after an accepted upload', async () => {
  const extensionId = 'a'.repeat(32);
  const paths: string[] = [];
  let lastState = 'SUCCEEDED';
  const options = {
    publisherId: 'publisher',
    extensionId,
    accessToken: 'fake-token',
    archive: Buffer.from('fake-zip'),
    version: '0.3.0',
    wait: async () => {},
    fetchImpl: async (input: string, init: RequestInit) => {
      const path = new URL(input).pathname;
      paths.push(path.split(':').at(-1)!);
      assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer fake-token');
      if (path.endsWith(':upload')) {
        return Response.json({ itemId: extensionId, crxVersion: '0.3.0', uploadState: 'IN_PROGRESS' });
      }
      if (path.endsWith(':fetchStatus')) return Response.json({ lastAsyncUploadState: lastState });
      assert.equal(init.method, 'POST');
      assert.deepEqual(JSON.parse(String(init.body)), {
        publishType: 'DEFAULT_PUBLISH', skipReview: false, blockOnWarnings: true,
      });
      return Response.json({ itemId: extensionId, state: 'PENDING_REVIEW' });
    },
  };
  assert.equal(await publishCws(options), 'PENDING_REVIEW');
  assert.deepEqual(paths.splice(0), ['upload', 'fetchStatus', 'publish']);
  lastState = 'FAILED';
  await assert.rejects(publishCws(options), /upload did not succeed/);
  assert.deepEqual(paths, ['upload', 'fetchStatus']);
});
