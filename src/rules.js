import { sha256 } from './fsutil.js';

export const BEGIN = '<!-- melih-motion-studio:begin -->';
export const END = '<!-- melih-motion-studio:end -->';
export const PLACEHOLDER = '{{SKILL_MD_PATH}}';

export function detectEol(text) {
  const crlf = (text.match(/\r\n/g) || []).length;
  const lf = (text.match(/(?<!\r)\n/g) || []).length;
  return crlf > lf ? '\r\n' : '\n';
}

/** Render the managed block (BEGIN..END, no trailing newline) with the given line ending. */
export function renderBlock(template, skillMdPath, eol = '\n') {
  const body = template.replace(/\r\n/g, '\n').replace(/\n+$/, '').split(PLACEHOLDER).join(skillMdPath);
  return eol === '\n' ? body : body.split('\n').join(eol);
}

function indexesOf(text, needle) {
  const out = [];
  let i = text.indexOf(needle);
  while (i !== -1) {
    out.push(i);
    i = text.indexOf(needle, i + needle.length);
  }
  return out;
}

/**
 * Classify the managed block inside an instruction file.
 * status: absent | current | outdated | modified | duplicate | malformed
 */
export function analyzeRuleFile(text, expectedBlock, recordedSha) {
  const begins = indexesOf(text, BEGIN);
  const ends = indexesOf(text, END);
  if (begins.length === 0 && ends.length === 0) return { status: 'absent' };
  if (begins.length > 1 || ends.length > 1) {
    return { status: begins.length === ends.length ? 'duplicate' : 'malformed', count: Math.max(begins.length, ends.length) };
  }
  if (begins.length !== 1 || ends.length !== 1 || ends[0] < begins[0]) return { status: 'malformed' };
  const start = begins[0];
  const end = ends[0] + END.length;
  const block = text.slice(start, end);
  const sha = sha256(block);
  if (expectedBlock !== null && expectedBlock !== undefined) {
    const normalizedExpected = expectedBlock;
    if (block === normalizedExpected) return { status: 'current', start, end, block, sha };
  }
  if (recordedSha && sha === recordedSha) return { status: 'outdated', start, end, block, sha };
  return { status: 'modified', start, end, block, sha };
}

/** Append the block. Returns the new text and the exact inserted string (for byte-exact removal). */
export function insertBlock(text, block, eol = '\n') {
  let prefix = '';
  if (text.length > 0) {
    if (!text.endsWith('\n')) prefix += eol;
    if (!/(\r?\n){2}$/.test(text + prefix)) prefix += eol;
  }
  const inserted = `${prefix}${block}${eol}`;
  return { text: text + inserted, inserted };
}

export function replaceBlock(text, start, end, block) {
  return text.slice(0, start) + block + text.slice(end);
}

/** Remove the exact inserted string if it occurs exactly once; otherwise null. */
export function removeInserted(text, inserted) {
  const idx = indexesOf(text, inserted);
  if (idx.length !== 1) return null;
  return text.slice(0, idx[0]) + text.slice(idx[0] + inserted.length);
}

/** Remove just BEGIN..END plus one trailing line break (fallback when surrounding bytes changed). */
export function removeBlockRange(text, start, end) {
  let e = end;
  if (text.startsWith('\r\n', e)) e += 2;
  else if (text.startsWith('\n', e)) e += 1;
  return text.slice(0, start) + text.slice(e);
}

/** Does a Claude instruction file import AGENTS.md (so Claude already sees that block)? */
export function importsAgentsMd(text) {
  return /^\s*@(\.\/)?AGENTS\.md\s*$/m.test(text);
}
