import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { setTimeout } from 'node:timers/promises';

export async function publishCws({
  publisherId, extensionId, accessToken, archive, version,
  fetchImpl = fetch, wait = setTimeout,
}) {
  if (!/^[A-Za-z0-9_-]+$/.test(publisherId ?? '') ||
      !/^[a-p]{32}$/.test(extensionId ?? '') || !accessToken) {
    throw new Error('Configure the Chrome Web Store publisher, item and access token.');
  }
  const resource = `/v2/publishers/${publisherId}/items/${extensionId}`;
  async function call(path, method, body, contentType) {
    const response = await fetchImpl(`https://chromewebstore.googleapis.com${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(contentType ? { 'Content-Type': contentType } : {}),
      },
      body,
      signal: AbortSignal.timeout(60_000),
      redirect: 'error',
    });
    if (!response.ok) throw new Error(`Chrome Web Store ${path.split(':').at(-1)} failed (HTTP ${response.status}).`);
    return response.json();
  }

  const upload = await call(`/upload${resource}:upload`, 'POST', archive, 'application/zip');
  if (upload.itemId !== extensionId || (upload.crxVersion && upload.crxVersion !== version)) {
    throw new Error('Chrome Web Store returned an unexpected extension ID or version.');
  }
  let state = upload.uploadState;
  for (let attempt = 0; state === 'IN_PROGRESS' && attempt < 12; attempt += 1) {
    await wait(5_000);
    const status = await call(`${resource}:fetchStatus`, 'GET');
    state = status.lastAsyncUploadState;
  }
  if (state !== 'SUCCEEDED') throw new Error(`Chrome Web Store upload did not succeed (${state}).`);

  const result = await call(`${resource}:publish`, 'POST',
    JSON.stringify({ publishType: 'DEFAULT_PUBLISH', skipReview: false, blockOnWarnings: true }),
    'application/json');
  if (result.itemId !== extensionId || !['PENDING_REVIEW', 'PUBLISHED'].includes(result.state)) {
    throw new Error(`Unexpected Chrome Web Store submission state (${result.state}).`);
  }
  return result.state;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [file, version] = process.argv.slice(2);
  const state = await publishCws({
    publisherId: process.env.CWS_PUBLISHER_ID,
    extensionId: process.env.CWS_EXTENSION_ID,
    accessToken: process.env.CWS_ACCESS_TOKEN,
    archive: await readFile(file),
    version,
  });
  console.log(`Chrome Web Store submission state: ${state}`);
}
