import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const builtInStores = [
  'www.robotistan.com', 'www.robolinkmarket.com', 'www.robo90.com',
  'www.direnc.net', 'www.motorobit.com', 'www.robotsepeti.com',
];
const storeOrigins = builtInStores.map((host) => `https://${host}/*`);
const allowed = {
  permissions: ['sidePanel', 'storage', 'contextMenus', 'activeTab'],
  optional_permissions: [],
  host_permissions: [...storeOrigins, 'http://127.0.0.1/*', 'http://localhost/*'],
  optional_host_permissions: ['http://*/*', 'https://*/*'],
};
const policyUrl = 'https://github.com/AtaCanYmc/bom-tr/blob/main/docs/privacy.md';

function sameEntries(actual, expected) {
  return Array.isArray(actual) && actual.length === expected.length &&
    new Set(actual).size === actual.length && actual.every((entry) => expected.includes(entry));
}

export function checkCws(manifest, policy, listing) {
  const errors = [];
  if (manifest.manifest_version !== 3) errors.push('Manifest V3 is required.');
  for (const [field, expected] of Object.entries(allowed)) {
    if (!sameEntries(manifest[field] ?? [], expected)) errors.push(`Unexpected ${field}.`);
    for (const entry of expected) {
      const documented = listing.split('\n').some((line) =>
        line.startsWith('|') && line.includes(`\`${entry}\``) && line.includes(`| ${field} |`));
      if (!documented) errors.push(`Listing is missing a ${field} justification for ${entry}.`);
    }
  }
  const scripts = manifest.content_scripts;
  if (!Array.isArray(scripts) || scripts.length !== 1 ||
      !sameEntries(scripts[0]?.matches, storeOrigins) ||
      scripts[0].all_frames || scripts[0].match_about_blank || scripts[0].match_origin_as_fallback ||
      scripts[0].world === 'MAIN') {
    errors.push('The content script must run in the top frame of the six declared store origins.');
  }
  if (manifest.externally_connectable) errors.push('External messaging requires a permission review.');
  if (!listing.includes(policyUrl)) errors.push('The listing must link to docs/privacy.md.');
  for (const section of ['What Data Is Stored Locally', 'What Data Leaves Your Device',
    'Data Sharing', 'Data Retention and Deletion', 'Contact']) {
    if (!policy.includes(`## ${section}\n`)) errors.push(`Missing privacy section: ${section}.`);
  }
  for (const disclosure of ['chrome.storage.local', 'X-Watch-Key', 'price observations',
    'http://127.0.0.1:8000', 'atacanymc@gmail.com']) {
    if (!policy.includes(disclosure)) errors.push(`Missing privacy disclosure: ${disclosure}.`);
  }
  return errors;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const path = process.argv[2] ?? 'public/manifest.json';
  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  const errors = checkCws(manifest, readFileSync('docs/privacy.md', 'utf8'), readFileSync('CHROMEWEBSTORE.md', 'utf8'));
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exitCode = 1;
  } else {
    console.log(`Chrome Web Store checks passed for ${path}.`);
  }
}
