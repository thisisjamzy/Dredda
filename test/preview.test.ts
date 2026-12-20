import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hasPreviewCookie, previewAsked } from '../src/shared/lib/preview';

test('an address turns sample mode on, off or leaves it', () => {
  assert.equal(previewAsked(new URLSearchParams('preview')), true);
  assert.equal(previewAsked(new URLSearchParams('month=2026-12&preview=')), true);
  assert.equal(previewAsked(new URLSearchParams('preview=off')), false);
  assert.equal(previewAsked(new URLSearchParams('month=2026-12')), null);
});

test('only the exact cookie keeps it on', () => {
  assert.equal(hasPreviewCookie('a=1; dredda-preview=1'), true);
  assert.equal(hasPreviewCookie('x-dredda-preview=1; dredda-preview=0'), false);
  assert.equal(hasPreviewCookie(''), false);
});
