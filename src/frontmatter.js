import { parse } from 'yaml';

export class FrontmatterError extends Error {
  constructor(message) {
    super(message);
    this.name = 'FrontmatterError';
  }
}

const FM_RE = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

/**
 * Parse YAML frontmatter at the top of a Markdown document.
 * Supports the full YAML syntax (folded/literal blocks, lists, maps, quoting).
 * @param {string} text
 * @returns {{data: Record<string, any>, body: string}}
 */
export function parseFrontmatter(text) {
  const m = FM_RE.exec(text);
  if (!m) throw new FrontmatterError('Frontmatter bulunamadı (--- ile başlayan blok yok).');
  let data;
  try {
    data = parse(m[1].replace(/\r\n/g, '\n'));
  } catch (err) {
    throw new FrontmatterError(`Frontmatter YAML olarak ayrıştırılamadı: ${err.message}`);
  }
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    throw new FrontmatterError('Frontmatter bir anahtar/değer haritası olmalı.');
  }
  return { data, body: text.slice(m[0].length) };
}

const NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Validate Agent Skills frontmatter rules. Returns a list of problems (empty = valid).
 * @param {Record<string, any>} data
 * @param {string} [expectedName]
 */
export function validateSkillFrontmatter(data, expectedName) {
  const errors = [];
  if (typeof data.name !== 'string' || !data.name) errors.push('name eksik');
  else {
    if (data.name.length > 64) errors.push('name 64 karakteri aşıyor');
    if (!NAME_RE.test(data.name)) errors.push('name yalnızca küçük harf, rakam ve tire içermeli');
    if (expectedName && data.name !== expectedName) errors.push(`name "${data.name}" beklenen "${expectedName}" değil`);
  }
  if (typeof data.description !== 'string' || !data.description.trim()) errors.push('description eksik');
  else if (data.description.length > 1024) errors.push('description 1024 karakteri aşıyor');
  return errors;
}
