import test from 'node:test';
import assert from 'node:assert/strict';
import { blockedRule, compareBlockedRun, shotOptions } from '../surface-sweep/scripts/blocked-resources.mjs';

const mustBlock = {
  'first-party analytics chunk': 'https://example-realty.org/assets/analytics-events-B7f3kQ2x.js',
  gtag: 'https://www.googletagmanager.com/gtag/js?id=G-ABC123',
  gtm: 'https://www.googletagmanager.com/gtm.js?id=GTM-ABC123',
  'google analytics': 'https://www.google-analytics.com/g/collect?v=2',
  clarity: 'https://www.clarity.ms/tag/abcdef',
  hotjar: 'https://static.hotjar.com/c/hotjar-123.js?sv=6',
  segment: 'https://cdn.segment.com/analytics.js/v1/KEY/analytics.min.js',
  'facebook pixel': 'https://connect.facebook.net/en_US/fbevents.js',
  'facebook pixel endpoint': 'https://www.facebook.com/tr/?id=1&ev=PageView',
  'tiktok pixel': 'https://analytics.tiktok.com/i18n/pixel/events.js',
  plausible: 'https://plausible.io/js/script.js',
  posthog: 'https://us-assets.i.posthog.com/static/array.js',
  'self-hosted posthog path': 'https://example.com/ingest/static/posthog-recorder.js',
  doubleclick: 'https://securepubads.g.doubleclick.net/tag/js/gpt.js',
  sentry: 'https://o123.ingest.sentry.io/api/4/envelope/',
  'tracking pixel path': 'https://cdn.example.com/pixel.gif?u=1',
};

const mustPass = {
  'app entry chunk': 'https://example-realty.org/assets/index-B7f3kQ2x.js',
  stylesheet: 'https://example-realty.org/assets/index-9a8b7c.css',
  font: 'https://fonts.gstatic.com/s/inter/v13/inter.woff2',
  'hero image': 'https://example-realty.org/images/hero-downtown.webp',
  'collections route data': 'https://example.com/collections/featured.json',
  uploads: 'https://example.com/uploads/listing-42.jpg',
  'framework layout segment chunk': 'https://example-realty.org/assets/layout-segment-context-DFyIevds.js',
  'facebook page link': 'https://www.facebook.com/example-realty',
  'data url': 'data:image/png;base64,AAAA',
};

test('blocker rules match analytics, tag managers, replay, ads and pixels', () => {
  for (const [name, url] of Object.entries(mustBlock)) assert.ok(blockedRule(url), `${name} should be blocked: ${url}`);
});

test('blocker rules leave ordinary app resources alone', () => {
  for (const [name, url] of Object.entries(mustPass)) assert.equal(blockedRule(url), null, `${name} should load: ${url}`);
});

const snap = (o) => ({ textLength: 9000, headline: 'Sell your inherited house', primaryAction: { text: 'Get a cash offer' }, forms: 1, fields: 3, ...o });
const run = (o, extra = {}) => ({ snapshot: snap(o), errors: [], headlineStillVisible: true, primaryStillVisible: true, ...extra });

test('a page that goes blank when blocked is P0', () => {
  const v = compareBlockedRun(run({}), run({ textLength: 0, headline: null, primaryAction: null, forms: 0, fields: 0 },
    { headlineStillVisible: false, primaryStillVisible: false, errors: ['TypeError: Failed to fetch dynamically imported module: https://x/assets/analytics-events-1.js'] }));
  assert.equal(v.status, 'breaks-when-blocked');
  assert.equal(v.severity, 'P0');
  assert.match(v.reasons[0], /blank/);
});

test('a lost lead form is P0 even when most text survives', () => {
  const v = compareBlockedRun(run({}), run({ textLength: 8800, forms: 0, fields: 0 }));
  assert.equal(v.severity, 'P0');
});

test('a new uncaught error alone is P1', () => {
  const v = compareBlockedRun(run({}), run({ textLength: 8950 }, { errors: ['Error: gtag is not defined'] }));
  assert.equal(v.severity, 'P1');
});

test('an unchanged page passes', () => {
  const v = compareBlockedRun(run({}), run({ textLength: 8990 }));
  assert.equal(v.status, 'passed');
  assert.equal(v.severity, null);
});

test('review captures are JPEG and a .png path stays lossless', () => {
  assert.deepEqual(shotOptions('run/normal.jpg'), { path: 'run/normal.jpg', type: 'jpeg', quality: 90 });
  assert.deepEqual(shotOptions('run/baseline.png'), { path: 'run/baseline.png', type: 'png' });
});
