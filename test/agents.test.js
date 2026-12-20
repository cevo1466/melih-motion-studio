import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as path from 'node:path';
import { loadRoles, renderClaudeAgent, renderCodexAgent, FORBIDDEN_TOOLS, resolvePlaceholders } from '../src/agents.js';
import { parseFrontmatter } from '../src/frontmatter.js';
import { REQUIRED_SKILLS } from '../src/manifest.js';

const rolesDir = fileURLToPath(new URL('../roles', import.meta.url));
const skillPaths = Object.fromEntries(REQUIRED_SKILLS.map((n) => [n, `/h/.claude/skills/${n}/SKILL.md`]));
const ctx = { skillPaths, mmsDir: '/h/.claude/skills/melih-motion-studio' };

function parseToml(text) {
  try {
    return JSON.parse(execFileSync('python3', ['-c', 'import tomllib,sys,json;print(json.dumps(tomllib.loads(sys.stdin.read())))'], { input: text }).toString());
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

test('iki rol yüklenir', async () => {
  const roles = await loadRoles(rolesDir);
  assert.deepEqual(roles.map((r) => r.name), ['design-director', 'motion-director']);
});

test('Claude ajanları: geçerli frontmatter, yazma ve Bash yetkisi yok', async () => {
  for (const role of await loadRoles(rolesDir)) {
    const out = renderClaudeAgent(role, ctx);
    const { data, body } = parseFrontmatter(out);
    assert.equal(data.name, role.name);
    const tools = data.tools.split(',').map((t) => t.trim());
    for (const f of FORBIDDEN_TOOLS) assert.ok(!tools.includes(f), `${role.name} ${f}`);
    assert.ok(!out.includes('{{'));
    assert.ok(body.includes('Başka alt ajan başlatma'));
  }
});

test('Codex ajanları: geçerli TOML, read-only sandbox', async () => {
  for (const role of await loadRoles(rolesDir)) {
    const out = renderCodexAgent(role, { ...ctx, mmsDir: '/h/.agents/skills/melih-motion-studio' });
    const parsed = parseToml(out);
    if (parsed) {
      assert.equal(parsed.name, role.name);
      assert.equal(parsed.sandbox_mode, 'read-only');
      assert.ok(parsed.developer_instructions.includes('Kesin sınırlar'));
      assert.ok(parsed.description.length > 20);
    } else {
      assert.match(out, /^name = "/m);
    }
    assert.ok(!out.includes('{{'));
  }
});

test("design-director unslop, design-taste-frontend, impeccable ve hallmark yollarını içerir", async () => {
  const [dd] = await loadRoles(rolesDir);
  const out = renderClaudeAgent(dd, ctx);
  for (const n of ['unslop', 'design-taste-frontend', 'impeccable', 'ui-ux-pro-max', 'hallmark', 'emil-design-eng']) assert.ok(out.includes(skillPaths[n]), n);
  for (const n of ['Typography', 'Composition', 'Spacing', 'Visual hierarchy', 'Color harmony', 'Brand consistency', 'Responsive design', 'Accessibility', 'Originality', 'AI-generated design patterns']) assert.ok(out.includes(n), n);
});

test('motion-director GSAP yollarını ve 10 QC başlığını içerir; gsap-react opsiyonel', async () => {
  const [, md] = await loadRoles(rolesDir);
  const out = renderClaudeAgent(md, ctx);
  assert.ok(out.includes(skillPaths['gsap-scrolltrigger']));
  assert.ok(out.includes(skillPaths['gsap-framer-scroll-animation']));
  assert.ok(out.includes('kurulu değil (gsap-react)'));
  for (const n of ['Animation timing', 'Easing consistency', 'Scroll synchronization', 'Storytelling', 'Interaction responsiveness', 'Mobile behavior', 'Reduced motion', 'Performance', 'Layout stability', 'Animation cleanup']) assert.ok(out.includes(n), n);
  const withReact = renderClaudeAgent(md, { ...ctx, skillPaths: { ...skillPaths, 'gsap-react': '/x/gsap-react/SKILL.md' } });
  assert.ok(withReact.includes('/x/gsap-react/SKILL.md'));
});

test("TOML üçlü tırnak içeren gövdeyi kaçışlar", () => {
  const out = renderCodexAgent({ name: 'x', description: 'd', body: "a ''' b \\ c\n" }, { skillPaths: {}, mmsDir: '/m' });
  const parsed = parseToml(out);
  if (parsed) assert.equal(parsed.developer_instructions, "a ''' b \\ c\n");
});

test('bilinmeyen zorunlu skill yer tutucusu hata verir', () => {
  assert.throws(() => resolvePlaceholders('{{SKILL:yok}}', { skillPaths: {}, mmsDir: '/m' }), /bilinmiyor/);
});

test('motion-director Emil Kowalski skill yollarını içerir', async () => {
  const [, md] = await loadRoles(rolesDir);
  const out = renderClaudeAgent(md, ctx);
  for (const n of ['emil-design-eng', 'animate', 'choreograph', 'animation-performance', 'interrupt-ui', 'review-animations']) assert.ok(out.includes(skillPaths[n]), n);
});

test('direktörler lazy-loading (≤ 3 skill), skill-registry, sector-archetypes, conversion ve Motion Tier kurallarını içerir', async () => {
  const [dd, md] = await loadRoles(rolesDir);
  const ddOut = renderClaudeAgent(dd, ctx);
  const mdOut = renderClaudeAgent(md, ctx);
  for (const out of [ddOut, mdOut]) {
    assert.ok(out.includes('skill-registry.md'));
    assert.ok(out.includes('sector-archetypes.md'));
    assert.ok(out.includes('≤ 3') || out.includes('en çok 3'));
    assert.ok(out.includes('"conversion"'));
    assert.ok(out.includes('Referans dizini'));
  }
  for (const tier of ['`none`', '`subtle-ui`', '`editorial-reveal`', '`showcase-choreographed`']) {
    assert.ok(mdOut.includes(tier), `motion-director eksik tier: ${tier}`);
  }
});
