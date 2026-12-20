import { readdir, readFile } from 'node:fs/promises';
import * as path from 'node:path';
import { stringify } from 'yaml';
import { parseFrontmatter } from './frontmatter.js';

export const CLAUDE_TOOLS = ['Read', 'Grep', 'Glob', 'WebFetch', 'WebSearch'];
export const FORBIDDEN_TOOLS = ['Bash', 'Edit', 'Write', 'NotebookEdit', 'MultiEdit'];
export const GENERATED_MARK = 'melih-motion-studio tarafından üretildi';

/** @typedef {{name:string, description:string, body:string}} Role */

export async function loadRoles(rolesDir) {
  const files = (await readdir(rolesDir)).filter((f) => f.endsWith('.md')).sort();
  const roles = [];
  for (const f of files) {
    const { data, body } = parseFrontmatter(await readFile(path.join(rolesDir, f), 'utf8'));
    if (!data.name || !data.description) throw new Error(`${f}: name/description eksik`);
    roles.push({ name: data.name, description: String(data.description).trim(), body: body.trim() + '\n' });
  }
  return roles;
}

/**
 * Replace {{SKILL:name}}, {{SKILL?:name}} and {{MMS_DIR}} placeholders.
 * @param {{skillPaths:Record<string,string>, mmsDir:string}} ctx
 */
export function resolvePlaceholders(text, { skillPaths, mmsDir }) {
  const out = text
    .replace(/\{\{SKILL(\?)?:([a-z0-9-]+)\}\}/g, (_, optional, name) => {
      if (skillPaths[name]) return skillPaths[name];
      if (optional) return `kurulu değil (${name})`;
      throw new Error(`Rol için skill yolu bilinmiyor: ${name}`);
    })
    .replaceAll('{{MMS_DIR}}', mmsDir);
  const left = out.match(/\{\{[^}]+\}\}/);
  if (left) throw new Error(`Çözülmemiş yer tutucu: ${left[0]}`);
  return out;
}

export function renderClaudeAgent(role, ctx) {
  const fm = stringify({ name: role.name, description: role.description, tools: CLAUDE_TOOLS.join(', ') }, { lineWidth: 0 }).trimEnd();
  return `---\n${fm}\n---\n<!-- ${GENERATED_MARK}; elle değiştirirseniz update bu dosyanın üzerine yazmaz. -->\n\n${resolvePlaceholders(role.body, ctx)}`;
}

function tomlBasic(s) {
  return JSON.stringify(s).replace(/\\u007f/gi, '\\u007F');
}

function tomlMultiline(s) {
  if (!s.includes("'''")) return `'''\n${s}'''`;
  const esc = s.replace(/\\/g, '\\\\').replace(/"""/g, '""\\"');
  return `"""\n${esc}"""`;
}

export function renderCodexAgent(role, ctx) {
  const body = resolvePlaceholders(role.body, ctx);
  return [
    `# ${GENERATED_MARK}; elle değiştirirseniz update bu dosyanın üzerine yazmaz.`,
    `name = ${tomlBasic(role.name)}`,
    `description = ${tomlBasic(role.description)}`,
    'sandbox_mode = "read-only"',
    `developer_instructions = ${tomlMultiline(body)}`,
    '',
  ].join('\n');
}

export function renderAntigravityRole(role, ctx) {
  const body = resolvePlaceholders(role.body, ctx);
  return [
    `<!-- ${GENERATED_MARK}; elle değiştirirseniz update bu dosyanın üzerine yazmaz. -->`,
    `# ${role.name}`,
    '',
    `> ${role.description}`,
    '',
    '## Çalışma Zamanı Sözleşmesi (Antigravity / Gemini CLI)',
    '',
    '- Bu platformda rol dosyaları otomatik kaydedilmez (`nativeRoleFiles: false`).',
    `- Ana ajan bu dosyayı çalışma zamanında okur ve salt-okunur \`invoke_subagent\` çağrısında (\`TypeName: "research"\`, \`Role: "${role.name}"\`) görev prompt'una ekler.`,
    '- Salt-okunur kuralı: dosya yazma yok, kabuk/komut çalıştırma yok (`Bash`, `Edit`, `Write`, `MultiEdit`, `NotebookEdit` yasak), yeni alt ajan başlatma yok, `melih-motion-studio` akışını tekrar tetikleme yok.',
    '',
    body,
  ].join('\n');
}

export function renderAgent(tool, role, ctx) {
  if (tool === 'claude') return renderClaudeAgent(role, ctx);
  if (tool === 'codex') return renderCodexAgent(role, ctx);
  if (tool === 'antigravity') return renderAntigravityRole(role, ctx);
  throw new Error(`Desteklenmeyen araç: ${tool}`);
}
