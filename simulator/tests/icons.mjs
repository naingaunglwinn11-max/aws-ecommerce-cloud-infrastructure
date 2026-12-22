import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { iconIds, iconMarkup } from '../src/icons.js';
const paths = new Set();
for (const id of iconIds) {
  const markup = iconMarkup(id, { glyph: '?' });
  const match = markup.match(/href="(assets\/service-symbols\/[^"]+\.svg)"/);
  assert.ok(match, `${id}: local SVG reference`);
  const svg = readFileSync(new URL(`../${match[1]}`, import.meta.url), 'utf8');
  assert.match(svg, /<svg\b/, `${id}: SVG content`);
  assert.match(markup, /aria-hidden="true"/, `${id}: decorative icon hidden from accessibility tree`);
  paths.add(match[1]);
}
assert.match(iconMarkup('conceptual-not-mapped', {glyph:'XX'}), /<text[^>]*>XX<\/text>/);
console.log(`PASS: ${iconIds.length} mappings, ${paths.size} original local SVG symbols, conceptual fallback`);
