import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { loadRoles, renderAgent, renderAntigravityRole, GENERATED_MARK } from '../src/agents.js';
import { REQUIRED_SKILLS } from '../src/manifest.js';

const rolesDir = fileURLToPath(new URL('../roles', import.meta.url));
const skillPaths = Object.fromEntries(REQUIRED_SKILLS.map((n) => [n, `/home/u/.local/share/melih-motion-studio/vendor/${n}@abcdef1/SKILL.md`]));
const ctx = { skillPaths, mmsDir: '/home/u/.agents/skills/melih-motion-studio' };

test('renderAntigravityRole: tüm yer tutucuları çözer, salt-okunur runtime prompt üretir, sahte frontmatter/TOML içermez', async () => {
  const roles = await loadRoles(rolesDir);
  for (const role of roles) {
    const out = renderAntigravityRole(role, ctx);
    assert.equal(renderAgent('antigravity', role, ctx), out);
    assert.ok(out.includes(GENERATED_MARK));
    assert.ok(!out.startsWith('---\n'), 'Claude YAML frontmatter içermemeli');
    assert.ok(!out.includes('sandbox_mode ='), 'Codex TOML içermemeli');
    assert.ok(!out.includes('{{'), 'çözülmemiş yer tutucu kalmamalı');
    assert.ok(out.includes('invoke_subagent'), 'runtime subagent talimatı olmalı');
    assert.ok(out.includes('research'), 'salt-okunur research alt ajanı belirtilmeli');
    assert.ok(/salt-okunur|yazma yok/i.test(out), 'salt-okunur sözleşmesi açık olmalı');
    assert.ok(out.includes(role.name));
  }
  const [dd] = roles;
  const ddOut = renderAntigravityRole(dd, ctx);
  assert.ok(ddOut.includes(skillPaths.unslop));
  assert.ok(ddOut.includes(skillPaths.hallmark));
});

test('renderAgent bilinmeyen araçta hata fırlatır', async () => {
  const [dd] = await loadRoles(rolesDir);
  assert.throws(() => renderAgent('vim', dd, ctx), /Desteklenmeyen araç/);
});
