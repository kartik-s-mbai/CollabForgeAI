import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifySourceType,
  formatSourceForDisplay,
  isGoogleGroundingRedirectUrl,
  looksLikeHostname,
  normalizeLegacySourceCategory,
  SOURCE_TYPE_CATEGORIES,
} from './sources.ts';
import type { GroundedSource } from './types.ts';

test('SOURCE_TYPE_CATEGORIES contains the exact 10 conservative classification labels', () => {
  assert.deepEqual(SOURCE_TYPE_CATEGORIES, [
    'Peer-reviewed academic research',
    'Academic institution publications',
    'Government and institutional publications',
    'Official company publications',
    'Established media and trade publications',
    'Specialist publications and blogs',
    'Collaborative reference sources',
    'Commercial and affiliate publications',
    'Forums and social media',
    'Unclassified sources',
  ]);
});

test('classifySourceType accurately and conservatively maps domains and publishers across all 10 categories', () => {
  assert.equal(
    classifySourceType({
      title: 'Cross-brand sensory alliances study',
      url: 'https://journals.sagepub.com/doi/10.1177/example',
      domain: 'journals.sagepub.com',
      publisher: 'Journal of Marketing',
    }),
    'Peer-reviewed academic research'
  );

  assert.equal(
    classifySourceType({
      title: 'MBA retail branding case overview',
      url: 'https://www.hbs.edu/faculty/Pages/item.aspx?num=12345',
      domain: 'hbs.edu',
      publisher: 'Harvard Business School',
    }),
    'Academic institution publications'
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
    classifySourceType(
      {
        title: 'Aesop Annual Sustainability Report',
        url: 'https://www.aesop.com/us/r/sustainability',
        domain: 'aesop.com',
        publisher: 'Aesop',
      },
      { researchedBrands: ['Aesop'] }
    ),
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
    'Specialist publications and blogs'
  );

  assert.equal(
    classifySourceType({
      title: 'Aesop (brand) - Wikipedia',
      url: 'https://en.wikipedia.org/wiki/Aesop_(brand)',
      domain: 'en.wikipedia.org',
      publisher: 'Wikipedia',
    }),
    'Collaborative reference sources'
  );

  assert.equal(
    classifySourceType({
      title: 'ShopBack Aesop Cashback Deals',
      url: 'https://www.shopback.sg/aesop',
      domain: 'shopback.sg',
      publisher: 'ShopBack',
    }),
    'Commercial and affiliate publications'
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

test('classifySourceType stays strictly conservative for opaque redirect URLs or unverified commercial domains', () => {
  assert.equal(
    classifySourceType({
      id: 'SRC-1',
      title: 'Web Source SRC-1',
      url: 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/opaque-token',
      domain: 'vertexaisearch.cloud.google.com',
      publisher: 'vertexaisearch.cloud.google.com',
    } as GroundedSource),
    'Unclassified sources'
  );

  assert.equal(
    classifySourceType({
      title: 'General article',
      url: 'https://unknown-example-portal-xyz.org/page',
      domain: 'unknown-example-portal-xyz.org',
    }),
    'Unclassified sources'
  );

  // Unrelated .com domain without researched brand match or pressroom path stays Unclassified
  assert.equal(
    classifySourceType(
      {
        title: 'Random Skincare Overview',
        url: 'https://random-unverified-site-123.com/article',
        domain: 'random-unverified-site-123.com',
      },
      { researchedBrands: ['Aesop'] }
    ),
    'Unclassified sources'
  );
});

test('normalizeLegacySourceCategory maps prior 7-category strings safely into the 10-category taxonomy', () => {
  assert.equal(
    normalizeLegacySourceCategory('Academic and peer-reviewed research'),
    'Peer-reviewed academic research'
  );
  assert.equal(
    normalizeLegacySourceCategory('Specialist blogs and publications'),
    'Specialist publications and blogs'
  );
  assert.equal(
    normalizeLegacySourceCategory('Unclassified or insufficient information'),
    'Unclassified sources'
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
  assert.equal(formatted.sourceCategory, 'Unclassified sources');
  assert.equal(formatted.displayTitle.includes('\u2014'), false);
});
