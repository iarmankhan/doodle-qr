// Builds the page and publishes it, with everything in public/, to Cloudflare. Arguments go on to `cf deploy`.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { buildPage } = require('./build.js');

const ROOT = path.join(__dirname, '..');
const DEPLOY = path.join(ROOT, 'deploy');
const SITE = path.join(DEPLOY, 'public');

/** The Cloudflare Web Analytics token, from the environment or a file git ignores. Empty means no analytics. */
function beaconToken() {
  const file = path.join(DEPLOY, 'beacon-token');
  const token = (process.env.BEACON_TOKEN ?? (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '')).trim();
  if (token && !/^[0-9a-f]{32}$/.test(token)) throw new Error('The beacon token should be 32 hexadecimal digits');
  return token;
}

/** Only the hosted copy gets the beacon; the file from `npm run build` makes no requests. */
function withBeacon(html, token) {
  const tag = `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "${token}"}'></script>`;
  const end = html.lastIndexOf('</body>');
  return html.slice(0, end) + tag + html.slice(end);
}

const token = beaconToken();
fs.rmSync(SITE, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'public'), SITE, { recursive: true });
fs.writeFileSync(path.join(SITE, 'index.html'), token ? withBeacon(buildPage(), token) : buildPage());
console.log(`Built deploy/public ${token ? 'with' : 'without'} the analytics beacon`);

// The folder is named because cf would otherwise find dist/ and publish that, without public/ and the beacon.
const { status, error } = spawnSync('npx', ['cf', 'deploy', path.relative(ROOT, SITE), ...process.argv.slice(2)], {
  cwd: ROOT,
  stdio: 'inherit',
});
if (error) throw error;
process.exit(status ?? 1);
