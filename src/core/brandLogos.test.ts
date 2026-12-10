import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeBrandInitials,
  extractDomainFromUrl,
  isOfficialDomainForBrand,
  normalizeBrandKey,
  resolveBrandDomain,
} from './brandLogos.ts';
import type { GroundedSource } from './types.ts';

test('normalizeBrandKey normalizes whitespace and case cleanly', () => {
  assert.equal(normalizeBrandKey('Bang & Olufsen'), 'bang & olufsen');
  assert.equal(normalizeBrandKey("  Arc'teryx  "), "arc'teryx");
  assert.equal(normalizeBrandKey('JR East'), 'jr east');
});

test('computeBrandInitials produces clean 1-2 character monograms', () => {
  assert.equal(computeBrandInitials('Aesop'), 'AE');
  assert.equal(computeBrandInitials('Bang & Olufsen'), 'BO');
  assert.equal(computeBrandInitials('JR East'), 'JE');
  assert.equal(computeBrandInitials(''), '?');
});

test('extractDomainFromUrl extracts normalized hostname without www', () => {
  assert.equal(extractDomainFromUrl('https://www.aesop.com/us/r/about'), 'aesop.com');
  assert.equal(extractDomainFromUrl('http://leica-camera.com/en-US'), 'leica-camera.com');
  assert.equal(extractDomainFromUrl('not-a-url'), null);
});

test('isOfficialDomainForBrand ignores news/redirect domains and matches authentic brand domains', () => {
  assert.equal(isOfficialDomainForBrand('aesop.com', 'Aesop'), true);
  assert.equal(isOfficialDomainForBrand('bang-olufsen.com', 'Bang & Olufsen'), true);
  assert.equal(isOfficialDomainForBrand('reuters.com', 'Aesop'), false);
  assert.equal(isOfficialDomainForBrand('vertexaisearch.cloud.google.com', 'Aesop'), false);
});

test('resolveBrandDomain prefers curated mapping, then grounded official source, then conservative heuristic', () => {
  const curated = resolveBrandDomain('Aesop');
  assert.equal(curated.domain, 'aesop.com');
  assert.equal(curated.confidence, 'curated');

  const curatedMulti = resolveBrandDomain('Bang & Olufsen');
  assert.equal(curatedMulti.domain, 'bang-olufsen.com');
  assert.equal(curatedMulti.confidence, 'curated');

  const groundedSources: GroundedSource[] = [
    {
      id: 'SRC-1',
      title: 'Kinto Official Store',
      url: 'https://kinto-usa.com/pages/about',
      domain: 'kinto-usa.com',
    },
  ];
  const fromSource = resolveBrandDomain('Kinto', { sources: groundedSources });
  assert.equal(fromSource.domain, 'kinto-usa.com');
  assert.equal(fromSource.confidence, 'source-matched');

  const heuristic = resolveBrandDomain('Snowpeak');
  assert.equal(heuristic.domain, 'snowpeak.com');
  assert.equal(heuristic.confidence, 'heuristic');

  const unknown = resolveBrandDomain('A Hypothetical Unspecified Artisan Studio Collective');
  assert.equal(unknown.domain, null);
  assert.equal(unknown.confidence, 'none');
});
