import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BEGIN, END, renderBlock, analyzeRuleFile, insertBlock, removeInserted, replaceBlock, removeBlockRange, detectEol, importsAgentsMd } from '../src/rules.js';
import { sha256 } from '../src/fsutil.js';

const tpl = readFileSync(new URL('../templates/default-workflow.md', import.meta.url), 'utf8');

test('şablon spec ile uyumlu', () => {
  const lines = tpl.replace(/\n$/, '').split('\n');
  assert.equal(lines[0], BEGIN);
  assert.equal(lines.at(-1), END);
  assert.equal(tpl.split('{{SKILL_MD_PATH}}').length - 1, 1);
  for (const s of ['- Mevcut projeyi', '- Tam iki gerçek alt ajanı', '- Her projeye markaya', '- İki sonucu birleştir', '- Salt backend']) {
    assert.ok(tpl.includes(`\n${s}`), s);
  }
});

const block = renderBlock(tpl, '/h/.claude/skills/melih-motion-studio/SKILL.md');

test('renderBlock yer tutucuyu çözer, sonda newline yok', () => {
  assert.ok(block.startsWith(BEGIN) && block.endsWith(END));
  assert.ok(!block.includes('{{'));
  assert.ok(block.includes('/h/.claude/skills/melih-motion-studio/SKILL.md'));
});

test('analyzeRuleFile altı durum', () => {
  assert.equal(analyzeRuleFile('kullanıcı\n', block, null).status, 'absent');
  const { text } = insertBlock('kullanıcı\n', block);
  assert.equal(analyzeRuleFile(text, block, sha256(block)).status, 'current');
  const newer = renderBlock(tpl, '/yeni/SKILL.md');
  assert.equal(analyzeRuleFile(text, newer, sha256(block)).status, 'outdated');
  const edited = text.replace('Bu kural', 'Benim kuralım');
  assert.equal(analyzeRuleFile(edited, block, sha256(block)).status, 'modified');
  assert.equal(analyzeRuleFile(text, newer, null).status, 'modified');
  assert.equal(analyzeRuleFile(text + '\n' + block, block, null).status, 'duplicate');
  assert.equal(analyzeRuleFile('x\n' + BEGIN + '\ny\n', block, null).status, 'malformed');
  assert.equal(analyzeRuleFile(END + '\n' + BEGIN, block, null).status, 'malformed');
});

test('CRLF dosyada yalnız CRLF üretilir', () => {
  const orig = 'satır1\r\nsatır2\r\n';
  const eol = detectEol(orig);
  assert.equal(eol, '\r\n');
  const { text, inserted } = insertBlock(orig, renderBlock(tpl, 'p', eol), eol);
  assert.ok(!/(?<!\r)\n/.test(text));
  assert.equal(removeInserted(text, inserted), orig);
});

test('gidiş-dönüş bayt düzeyinde', () => {
  for (const x of ['', 'a', 'a\n', 'a\r\n\r\n', 'Türkçe ğüşiöç\nson satır']) {
    const eol = detectEol(x);
    const b = renderBlock(tpl, 'p', eol);
    const r = insertBlock(x, b, eol);
    assert.equal(analyzeRuleFile(r.text, b, null).status, 'current');
    assert.equal(removeInserted(r.text, r.inserted), x, JSON.stringify(x));
  }
});

test('replaceBlock ve removeBlockRange', () => {
  const { text } = insertBlock('a\n', block);
  const a = analyzeRuleFile(text, block, null);
  assert.equal(replaceBlock(text, a.start, a.end, 'X'), 'a\n\nX\n');
  assert.equal(removeBlockRange(text, a.start, a.end), 'a\n\n');
});

test('@AGENTS.md import algılanır', () => {
  assert.ok(importsAgentsMd('# Proje\n@AGENTS.md\n'));
  assert.ok(!importsAgentsMd('AGENTS.md dosyasına bak'));
});
