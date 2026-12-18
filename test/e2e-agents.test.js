import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import * as path from 'node:path';
import { tmp } from './helpers/fixtures.js';
import { agentChecks, evaluate } from '../scripts/e2e-agents.mjs';

const pair = { spawns: 2, parallel: true };
const passed = (result) => result.checks.every(([, ok]) => ok);
const claude = (events, code = 0, expect = pair) => agentChecks('claude', { events, code }, expect);
const success = { t: 20, e: { type: 'result', subtype: 'success', is_error: false } };
const call = (role, t, end) => [
  { t, e: { type: 'assistant', message: { id: 'msg', content: [
    { type: 'tool_use', name: 'Agent', id: role, input: { subagent_type: role } },
  ] } } },
  { t, e: { type: 'system', subtype: 'task_started', task_id: role, tool_use_id: role } },
  { t: t + 1, e: { type: 'user', message: { content: [
    { type: 'tool_result', tool_use_id: role, content: 'Async agent launched successfully' },
  ] } } },
  { t: end, e: { type: 'system', subtype: 'task_notification', task_id: role, status: 'completed', summary: role + ' report' } },
];
const events = () => [...call('design-director', 1, 10), ...call('motion-director', 4, 12), success].sort((a, b) => a.t - b.t);

test('Claude: iki görev örtüşür, başlatma onayı görev sonu sayılmaz', () => {
  const result = claude(events());
  assert.ok(passed(result));
  assert.deepEqual(result.spawns.map((s) => s.end), [10, 12]);
  assert.ok(!passed(claude(events().filter(({ t }) => t !== 12))));
  assert.ok(!passed(claude([...call('design-director', 1, 3), ...call('motion-director', 4, 9), success])));
});

test('Claude: başarısız ajan ve kota mesajı başarılı ana sonuçla gizlenemez', () => {
  for (const data of [{ status: 'failed' }, { summary: "Agent terminated early due to an API error: You've hit your 5-hour limit" }, { summary: '' }, { summary: 'design-director report' }]) {
    const log = events();
    Object.assign(log.find(({ t }) => t === 12).e, data);
    assert.equal(passed(claude(log)), false);
  }
});

test('Claude: eksik sonuç, hatalı çıkış ve kota, sıfır ajan beklenirken de kalır', () => {
  for (const [log, code] of [[[], 0], [[success], 1], [[success], null], [[{ e: { ...success.e, is_error: true } }], 0],
    [[{ e: { type: 'rate_limit_event', rate_limit_info: { status: 'rejected' } } }, success], 0]]) {
    assert.equal(passed(claude(log, code, { spawns: 0 })), false);
  }
});

test('Claude: üçüncü ajan veya farklı mesajda başlatma geçmez', () => {
  assert.equal(passed(claude([...events(), ...call('extra', 2, 10)])), false);
  const log = events();
  log.find(({ t }) => t === 4).e.message.id = 'later';
  assert.equal(passed(claude(log)), false);
});

const codex = (items, dir, expect = pair) => agentChecks('codex', { code: 0, events: [
  { e: { type: 'thread.started', thread_id: 'root' } },
  ...items.map((item, t) => ({ t, e: { type: 'item.completed', item } })),
  { e: { type: 'turn.completed' } },
] }, expect, dir);
const spawn = (id) => ({ id, type: 'collab_tool_call', tool: 'spawn_agent', receiver_thread_ids: [id], status: 'completed' });

test('Codex: ajan mesajı, wait ve send_input gerçek başlatma değildir', () => {
  const items = [{ type: 'agent_message', text: 'spawn_agent design-director' },
    { ...spawn('1'), tool: 'wait', prompt: 'motion-director' }, { ...spawn('2'), tool: 'send_input', prompt: 'design-director' }];
  assert.equal(codex(items).spawns.length, 0);
  assert.equal(passed(codex(items)), false);
  assert.ok(passed(codex(items, null, { spawns: 0 })));
  assert.equal(passed(codex([{ type: 'error', message: 'code mode unavailable' }], null, { spawns: 0 })), false);
});

test('Codex: yalnızca ilgili alt oturumlar ve bitmiş görevler kanıttır', (t) => {
  const dir = tmp();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const items = [spawn('one'), spawn('two')];
  const write = (id, role, ms, parent = 'root') => {
    const rows = [
      { type: 'session_meta', payload: { id, agent_role: role, source: { subagent: { thread_spawn: { parent_thread_id: parent } } } } },
      { type: 'event_msg', payload: { type: 'turn_aborted', turn_id: 'old', root_turn_id: 'old' } },
      { type: 'event_msg', timestamp: new Date(ms).toISOString(), payload: { type: 'task_started' } },
      { type: 'event_msg', timestamp: new Date(ms + 10).toISOString(), payload: { type: 'task_complete', last_agent_message: role } },
    ];
    writeFileSync(path.join(dir, 'rollout-' + id + '.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n'));
  };
  write('one', 'design-director', 1);
  assert.equal(passed(codex(items, dir)), false);
  write('two', 'motion-director', 6, 'other');
  assert.equal(passed(codex(items, dir)), false);
  write('two', 'motion-director', 16);
  assert.equal(passed(codex(items, dir)), false);
  write('two', 'motion-director', 6);
  assert.ok(passed(codex(items, dir)));
});

test('Hafıza tek başına site değişikliği sayılmaz, altı doğru ve dolu dosya gerekir', (t) => {
  const repo = tmp();
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  execFileSync('git', ['init', '-q'], { cwd: repo });
  const mem = path.join(repo, '.melih-motion-studio');
  mkdirSync(mem);
  for (const name of ['brand-context', 'references', 'design-decisions', 'design-system', 'motion-system', 'other']) {
    writeFileSync(path.join(mem, name + '.md'), 'test');
  }
  const check = () => evaluate({ expect: { changes: true, memory: true } }, 'claude', { events: [success], code: 0 }, repo);
  assert.deepEqual(check().checks.slice(-2).map((c) => c[1]), [false, false]);
  writeFileSync(path.join(repo, 'index.html'), '<main>Yeni</main>');
  writeFileSync(path.join(mem, 'audit-report.md'), ' ');
  assert.equal(check().pass, false);
  writeFileSync(path.join(mem, 'audit-report.md'), 'Rapor');
  assert.ok(check().pass);
});
