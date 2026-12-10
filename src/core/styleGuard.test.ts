import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { estimateWorkflowApiCalls } from './apiUsage.ts';

function collectSourceFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(full));
    } else if (/\.(ts|tsx|html|json)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

test('No em dashes (U+2014) appear in user-facing UI, core logic, prompts, or HTML entry', () => {
  const root = process.cwd();
  const targets = [
    path.join(root, 'index.html'),
    path.join(root, 'metadata.json'),
    ...collectSourceFiles(path.join(root, 'src')),
    ...collectSourceFiles(path.join(root, 'server')),
  ].filter((f) => !f.endsWith('styleGuard.test.ts'));

  const offenders: string[] = [];
  for (const file of targets) {
    const content = fs.readFileSync(file, 'utf8');
    if (content.includes('\u2014')) {
      offenders.push(path.relative(root, file));
    }
  }

  assert.deepEqual(
    offenders,
    [],
    `Found em dashes in files: ${offenders.join(', ')}`
  );
});

test('Application branding uses strict CollabForgeAI (no space) in index.html and metadata.json', () => {
  const root = process.cwd();
  const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const metadata = fs.readFileSync(path.join(root, 'metadata.json'), 'utf8');

  assert.ok(indexHtml.includes('CollabForgeAI'));
  assert.equal(indexHtml.includes('CollabForge AI'), false);
  assert.ok(metadata.includes('CollabForgeAI'));
  assert.equal(metadata.includes('CollabForge AI'), false);
});

test('API call estimator reports honest request counts for single and repeated experiment runs without fabricating billing or quota', () => {
  const singleGrounded = estimateWorkflowApiCalls('experiment-run', {
    groundedResearch: true,
    repeatCount: 1,
  });
  const tripleGrounded = estimateWorkflowApiCalls('experiment-run', {
    groundedResearch: true,
    repeatCount: 3,
  });
  const fiveUngrounded = estimateWorkflowApiCalls('experiment-run', {
    groundedResearch: false,
    repeatCount: 5,
  });

  assert.equal(singleGrounded.estimatedCalls, 2);
  assert.equal(tripleGrounded.estimatedCalls, 6);
  assert.equal(fiveUngrounded.estimatedCalls, 5);
  assert.match(tripleGrounded.label, /6 API requests/i);
  assert.match(tripleGrounded.disclaimer, /does not inspect real-time quota/i);
  assert.equal(tripleGrounded.label.includes('$'), false);
});
