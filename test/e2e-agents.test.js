import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import * as path from 'node:path';
import { tmp } from './helpers/fixtures.js';
import { agentChecks, evaluate, secondRounds, claudeSpawns, finalText, FULL, SCENARIOS } from '../scripts/e2e-agents.mjs';
import { validRun } from './helpers/concept-fixture.js';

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

const send = (to, t, message = 'Mod: C — manifest: qc/manifest.json') => ({ t, e: { type: 'assistant', message: { id: 'm' + t, content: [
  { type: 'tool_use', name: 'SendMessage', id: 's' + t + to, input: { to, message } },
] } } });

test('Claude: ikinci QC aynı ajanlara SendMessage ile "Mod: C" gönderilince geçer; ilk tur bitmeden veya Mod: C olmadan geçmez', () => {
  const expect = { ...pair, secondQc: true };
  const qc = (log) => claude(log.sort((a, b) => a.t - b.t), 0, expect).checks.find(([n]) => n.startsWith('ikinci QC'));
  assert.equal(qc([...events()])[1], false);
  assert.equal(qc([...events(), send('design-director', 15), send('motion-director', 16)])[1], true);
  assert.equal(qc([...events(), send('design-director', 5), send('motion-director', 16)])[1], false, 'ilk tur bitmeden');
  assert.equal(qc([...events(), send('design-director', 15, 'tekrar bak'), send('motion-director', 16)])[1], false, 'Mod: C yok');
});

test('Claude: "Mod: C" ile yeniden başlatma ikinci QC sayılır ama ilk tur ajan sayısını artırmaz', () => {
  const respawn = (role, t) => [
    { t, e: { type: 'assistant', message: { id: 'r' + t, content: [{ type: 'tool_use', name: 'Agent', id: 'r' + role, input: { subagent_type: role, prompt: 'Mod: C (ikinci değerlendirme)' } }] } } },
    { t: t + 1, e: { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'r' + role, content: role + ' QC raporu' }] } } },
  ];
  const log = [...events(), ...respawn('design-director', 15), ...respawn('motion-director', 17)].sort((a, b) => a.t - b.t);
  const r = claude(log, 0, { ...pair, secondQc: true });
  assert.ok(passed(r), JSON.stringify(r.checks));
  const rounds = secondRounds('claude', log, claudeSpawns(log));
  assert.equal(rounds['design-director'].via, 'yeniden başlatma');
});

test('Codex: ikinci QC aynı alt oturuma send_input ile Mod: C gönderilince geçer', () => {
  const spawns = [{ role: 'design-director', thread: 'one', parentT: 2, start: 0, end: 10 }, { role: 'motion-director', thread: 'two', parentT: 3, start: 0, end: 10 }];
  const input = (thread, t, prompt = 'Mod: C') => ({ t, e: { type: 'item.completed', item: { type: 'collab_tool_call', tool: 'send_input', receiver_thread_ids: [thread], prompt, status: 'completed' } } });
  assert.deepEqual(Object.keys(secondRounds('codex', [input('one', 9), input('two', 9)], spawns)), ['design-director', 'motion-director']);
  assert.deepEqual(Object.keys(secondRounds('codex', [input('one', 9, 'devam'), input('two', 1)], spawns)), []);
});

function fullRepo(t) {
  const repo = tmp();
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  execFileSync('git', ['init', '-q'], { cwd: repo });
  return repo;
}
const writeMem = (repo, name, text) => {
  mkdirSync(path.join(repo, '.melih-motion-studio'), { recursive: true });
  writeFileSync(path.join(repo, '.melih-motion-studio', name), text);
};

test('Tam akış denetimleri: marka değerlendirmesi, konsept motoru, QC çekimi, QC kapısı ve teslim raporu', (t) => {
  const repo = fullRepo(t);
  const report = { t: 30, e: { type: 'result', subtype: 'success', is_error: false, result: 'Teslim: index.html ve styles.css değişti. Seçilen konsept A. Testler: capture.mjs 6 genişlik. QC kapısı geçti. '.repeat(3) } };
  const x = { brand: true, concepts: true, qcCapture: true, secondQc: true, delivery: true };
  const run = () => evaluate({ expect: x }, 'claude', { events: [success, report], code: 0 }, repo);
  const names = (r) => Object.fromEntries(r.checks.map(([n, ok]) => [n, ok]));
  let r = names(run());
  assert.equal(r['marka değerlendirmesi dolu'], false);
  assert.equal(r['konsept motoru: analiz, ≥3 konsept, bağımsız puan, seçim, storyboard'], false);
  assert.equal(r['QC çekimi (faz doğrulamalı manifest)'], false);
  assert.equal(r['teslim raporu'], true);

  for (const f of ['design-system', 'motion-system', 'design-decisions', 'references', 'audit-report', 'asset-inventory', 'information-architecture']) writeMem(repo, f + '.md', 'dolu');
  writeMem(repo, 'brand-context.md', '- Hedef kitle: ebeveynler\n- Ürün vaadi: 2 dakikada menü\n- Somut kanıt: doğrulanmalı\n- Ana dönüşüm hedefi: deneme başlatma\n- Rakipler ve farkımız: stok uygulama / biz 2 dakikada liste çıkarırız\n');
  const done = validRun();
  done.qc = [{ pass: true, technical: { pass: true }, creative: { weighted: { 'design-director': 8, 'motion-director': 7.5 } } }];
  writeMem(repo, 'concepts.json', JSON.stringify({ runs: [done] }));
  mkdirSync(path.join(repo, '.melih-motion-studio', 'screens', 'qc-1'), { recursive: true });
  writeMem(repo, 'screens/qc-1/manifest.json', JSON.stringify({ shots: [{ kind: 'phase' }], motion: { 390: {} } }));
  r = names(run());
  for (const k of ['marka değerlendirmesi dolu', 'konsept motoru: analiz, ≥3 konsept, bağımsız puan, seçim, storyboard', 'QC kapısı kaydedildi (teknik + yaratıcı)', 'QC çekimi (faz doğrulamalı manifest)']) assert.equal(r[k], true, k);

  const thin = { t: 30, e: { ...report.e, result: 'Bitti.' } };
  assert.equal(names(evaluate({ expect: x }, 'claude', { events: [success, thin], code: 0 }, repo))['teslim raporu'], false);
  writeMem(repo, 'screens/qc-1/manifest.json', JSON.stringify({ shots: [{ kind: 'phase', verified: true }] }));
  assert.equal(names(run())['QC çekimi (faz doğrulamalı manifest)'], false, 'eski manifest (motion yok) yetmez');
});

test('Dar kapsamda konsept motoru çalışmamalı; A1/B1 tam akış, A3 konseptsiz senaryodur', (t) => {
  const repo = fullRepo(t);
  const check = () => evaluate({ expect: { concepts: false } }, 'claude', { events: [success], code: 0 }, repo).checks.at(-1);
  assert.equal(check()[1], true);
  writeMem(repo, 'concepts.draft.json', '{}');
  assert.equal(check()[1], false);
  const byId = Object.fromEntries(SCENARIOS.map((s) => [s.id, s.expect]));
  assert.equal(byId.A1, FULL);
  assert.equal(byId.B1, FULL);
  assert.equal(byId.A3.concepts, false);
  for (const k of ['spawns', 'memory', 'brand', 'concepts', 'qcCapture', 'secondQc', 'delivery']) assert.ok(FULL[k], k);
});

test('finalText: Claude sonucu ve Codex son ajan mesajı', () => {
  assert.equal(finalText('claude', [{ e: { type: 'result', result: 'rapor' } }]), 'rapor');
  assert.equal(finalText('codex', [{ e: { type: 'item.completed', item: { type: 'agent_message', text: 'ilk' } } }, { e: { type: 'item.completed', item: { type: 'agent_message', text: 'son' } } }]), 'son');
});
