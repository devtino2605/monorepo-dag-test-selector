import assert from 'node:assert/strict';
import test from 'node:test';
import { selectAffectedWorkspaces } from './dag_selector.mjs';

const WORKSPACE = [
  { name: '@acme/schema', path: 'packages/schema', dependencies: [] },
  { name: '@acme/auth', path: 'packages/auth', dependencies: ['@acme/schema'] },
  { name: '@acme/billing', path: 'packages/billing', dependencies: ['@acme/schema'] },
  { name: '@acme/api-gateway', path: 'apps/api-gateway', dependencies: ['@acme/auth', '@acme/billing'] },
  { name: '@acme/docs-site', path: 'apps/docs-site', dependencies: [] },
  { name: '@acme/analytics-worker', path: 'services/analytics-worker', dependencies: ['@acme/schema'] },
];

test('leaf app modification isolates CI strictly to that app', () => {
  const res = selectAffectedWorkspaces(WORKSPACE, ['apps/docs-site/src/index.tsx']);
  assert.equal(res.fullSuite, false);
  assert.deepEqual(res.affected, ['@acme/docs-site']);
});

test('mid-tier package modification propagates transitively to upstream consumers only', () => {
  const res = selectAffectedWorkspaces(WORKSPACE, ['packages/auth/src/jwt.ts']);
  assert.equal(res.fullSuite, false);
  assert.deepEqual(res.affected, ['@acme/api-gateway', '@acme/auth']);
});

test('shared foundation package reaches all transitive dependents while sparing isolated apps', () => {
  const res = selectAffectedWorkspaces(WORKSPACE, ['packages/schema/src/invoice.ts']);
  assert.equal(res.fullSuite, false);
  assert.deepEqual(res.affected, [
    '@acme/analytics-worker',
    '@acme/api-gateway',
    '@acme/auth',
    '@acme/billing',
    '@acme/schema',
  ]);
});

test('root lockfile mutation safely escalates to full-suite CI gate', () => {
  const res = selectAffectedWorkspaces(WORKSPACE, ['package-lock.json']);
  assert.equal(res.fullSuite, true);
  assert.equal(res.affected.length, WORKSPACE.length);
});
