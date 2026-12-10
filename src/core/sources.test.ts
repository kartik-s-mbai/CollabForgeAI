import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifySourceType,
  formatSourceForDisplay,
  isGoogleGroundingRedirectUrl,
  looksLikeHostname,
  SOURCE_TYPE_CATEGORIES,
} from './sources.ts';
import type { GroundedSource } from './types.ts';

test('SOURCE_TYPE_CATEGORIES contains the exact 7 academic classification labels', () => {
  assert.deepEqual(SOURCE_TYPE_CATEGORIES, [
    'Academic and peer-reviewed research',
    'Government and institutional publications',
    'Official company publications',
    'Established media and trade publications',
    'Specialist blogs and publications',
    'Forums and social media',
    'Unclassified or insufficient information',
  ]);
});

test('classifySourceType accurately maps verifiable domains and publishers across categories', () => {
  assert.equal(
    classifySourceType({
      title: 'Cross-brand sensory alliances study',
      url: 'https://journals.sagepub.com/doi/10.1177/example',
      domain: 'journals.sagepub.com',
      publisher: 'Journal of Marketing',
    }),
    'Academic and peer-reviewed research'
  );

  assert.equal(
    classifySourceType({
      title: 'Circular packaging guidance',
      url: 'https://ec.europa.eu/environment/packaging',
      domain: 'ec.europa.eu',
      publisher: 'European Commission',
    }),
    'Government and institutional publications'
  );

  assert.equal(
    classifySourceType({
      title: 'Aesop Annual Sustainability Report',
      url: 'https://www.aesop.com/us/r/sustainability',
      domain: 'aesop.com',
      publisher: 'Aesop',
    }),
    'Official company publications'
  );

  assert.equal(
    classifySourceType({
      title: 'Luxury partnerships outlook',
      url: 'https://www.businessoffashion.com/articles/luxury',
      domain: 'businessoffashion.com',
      publisher: 'Business of Fashion',
    }),
    'Established media and trade publications'
  );

  assert.equal(
    classifySourceType({
      title: 'Retail design notes',
      url: 'https://brandstrategy.substack.com/p/retail-notes',
      domain: 'brandstrategy.substack.com',
      publisher: 'Retail Strategy Substack',
    }),
    'Specialist blogs and publications'
  );

  assert.equal(
    classifySourceType({
      title: 'Aesop travel discussion',
      url: 'https://www.reddit.com/r/SkincareAddiction/comments/abc',
      domain: 'reddit.com',
      publisher: 'Reddit',
    }),
    'Forums and social media'
  );
});

test('classifySourceType stays strictly conservative for opaque redirect URLs or unknown domains', () => {
  assert.equal(
    classifySourceType({
      id: 'SRC-1',
      title: 'Web Source SRC-1',
      url: 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/opaque-token',
      domain: 'vertexaisearch.cloud.google.com',
      publisher: 'vertexaisearch.cloud.google.com',
    } as GroundedSource),
    'Unclassified or insufficient information'
  );

  assert.equal(
    classifySourceType({
      title: 'General article',
      url: 'https://unknown-example-portal-xyz.org/page',
      domain: 'unknown-example-portal-xyz.org',
    }),
    'Unclassified or insufficient information'
  );
});

test('isGoogleGroundingRedirectUrl, looksLikeHostname, and formatSourceForDisplay work without em dashes', () => {
  assert.equal(
    isGoogleGroundingRedirectUrl('https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc'),
    true
  );
  assert.equal(isGoogleGroundingRedirectUrl('aesop.com'), false);
  assert.equal(looksLikeHostname('businessoffashion.com'), true);
  assert.equal(looksLikeHostname('Business of Fashion'), false);

  const formatted = formatSourceForDisplay({
    id: 'SRC-1',
    title: 'vertexaisearch.cloud.google.com',
    url: 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/token',
    domain: 'vertexaisearch.cloud.google.com',
  });
  assert.equal(formatted.sourceCategory, 'Unclassified or insufficient information');
  assert.equal(formatted.displayTitle.includes('\u2014'), false);
});
