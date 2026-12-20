import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ARCHETYPES, MOTION_TIERS, detectArchetype, selectStrategy } from '../skills/melih-motion-studio/scripts/strategy.mjs';

const script = fileURLToPath(new URL('../skills/melih-motion-studio/scripts/strategy.mjs', import.meta.url));

test('ARCHETYPES (7 sektör + custom) ve MOTION_TIERS (4 seviye) eksiksizdir', () => {
  assert.deepEqual(ARCHETYPES, [
    'law-finance', 'hospitality-place', 'ecommerce-product', 'b2b-saas',
    'corporate-service', 'portfolio-creative', 'editorial-content', 'custom',
  ]);
  assert.deepEqual(MOTION_TIERS, ['none', 'subtle-ui', 'editorial-reveal', 'showcase-choreographed']);
});

test('detectArchetype TR ve EN sektör adlarını doğru arketipe eşler', () => {
  assert.equal(detectArchetype('hukuk bürosu'), 'law-finance');
  assert.equal(detectArchetype('Law Firm & Compliance'), 'law-finance');
  assert.equal(detectArchetype('butik otel'), 'hospitality-place');
  assert.equal(detectArchetype('fine dining restoran'), 'hospitality-place');
  assert.equal(detectArchetype('özel kahve e-ticaret mağazası'), 'ecommerce-product');
  assert.equal(detectArchetype('AI B2B SaaS platform'), 'b2b-saas');
  assert.equal(detectArchetype('kişisel tasarımcı portföyü'), 'portfolio-creative');
  assert.equal(detectArchetype('kurumsal mühendislik danışmanlığı'), 'corporate-service');
  assert.equal(detectArchetype('bağımsız kültür dergisi ve blog'), 'editorial-content');
  assert.equal(detectArchetype('bilinmeyen niş girişim'), 'custom');
});

test('6 ajans sektörü birbirinden farklı strateji, motionTier, ağırlık ve kontrol listesi üretir', () => {
  const law = selectStrategy({ sector: 'hukuk bürosu', scope: 'build' });
  assert.equal(law.archetype, 'law-finance');
  assert.equal(law.motionTier, 'none');
  assert.equal(law.motionAllowed, false);
  assert.equal(law.requireHeroPhases, false);
  assert.ok(law.creativeWeights.conversion + law.creativeWeights.usability >= 0.50);
  assert.ok(law.creativeWeights.creativity <= 0.10);
  assert.ok(law.conversionChecklist.some((x) => /KVKK|baro/i.test(x)));

  const ecom = selectStrategy({ sector: 'özel kahve e-ticaret', scope: 'build' });
  assert.equal(ecom.archetype, 'ecommerce-product');
  assert.equal(ecom.motionTier, 'subtle-ui');
  assert.equal(ecom.requireHeroPhases, false);
  assert.ok(ecom.creativeWeights.conversion >= 0.30);
  assert.ok(ecom.conversionChecklist.some((x) => /PDP|sepet|Product/i.test(x)));

  const hotel = selectStrategy({ sector: 'butik otel', scope: 'build' });
  assert.equal(hotel.archetype, 'hospitality-place');
  assert.equal(hotel.motionTier, 'editorial-reveal');
  assert.equal(hotel.requireHeroPhases, true);
  assert.ok(hotel.conversionChecklist.some((x) => /rezervasyon|menü|konum|saat/i.test(x)));

  const saas = selectStrategy({ sector: 'AI B2B SaaS', scope: 'build', stack: { framework: 'nextjs' } });
  assert.equal(saas.archetype, 'b2b-saas');
  assert.ok(['editorial-reveal', 'showcase-choreographed'].includes(saas.motionTier));
  assert.ok(saas.directorSkills['motion-director'].includes('gsap-react'));
  assert.ok(saas.conversionChecklist.some((x) => /fiyat|güvenlik|ürün/i.test(x)));

  const portfolio = selectStrategy({ sector: 'kişisel portföy', scope: 'build' });
  assert.equal(portfolio.archetype, 'portfolio-creative');
  assert.equal(portfolio.motionTier, 'showcase-choreographed');
  assert.equal(portfolio.requireHeroPhases, true);
});

test('her arketip + kapsam için ağırlıklar 1.0 toplar ve direktör başına ≤ 3 skill seçilir', () => {
  for (const archetype of ARCHETYPES) {
    for (const scope of ['build', 'redesign', 'narrow', 'audit']) {
      const plan = selectStrategy({ archetype, scope });
      const sum = Object.values(plan.creativeWeights).reduce((a, b) => a + b, 0);
      assert.ok(Math.abs(sum - 1) < 1e-6, `${archetype}/${scope} sum=${sum}`);
      assert.ok(plan.directorSkills['design-director'].length <= 3, `${archetype}/${scope} dd > 3`);
      assert.ok(plan.directorSkills['motion-director'].length <= 3, `${archetype}/${scope} md > 3`);
      assert.ok(plan.estimatedPromptSavingsPct >= 60, `${archetype}/${scope} savings=${plan.estimatedPromptSavingsPct}`);
      if (plan.motionTier === 'none') {
        assert.deepEqual(plan.directorSkills['motion-director'], ['review-animations']);
      }
    }
  }
});

test('userOverrides.noMotion herhangi bir arketipte (portföy dahil) motionTier: none zorlar', () => {
  const plan = selectStrategy({ archetype: 'portfolio-creative', scope: 'build', userOverrides: { noMotion: true } });
  assert.equal(plan.motionTier, 'none');
  assert.equal(plan.motionAllowed, false);
  assert.equal(plan.requireHeroPhases, false);
  assert.deepEqual(plan.directorSkills['motion-director'], []);
});

test('CLI: --sector ve --json geçerli StrategyPlan döner, geçersiz motion-tier 64 ile çıkar', () => {
  const out = execFileSync('node', [script, '--sector', 'hukuk bürosu', '--scope', 'build', '--stack', 'nextjs,tailwind', '--json'], { encoding: 'utf8' });
  const parsed = JSON.parse(out);
  assert.equal(parsed.archetype, 'law-finance');
  assert.equal(parsed.motionTier, 'none');
  assert.ok(parsed.directorSkills['design-director'].length <= 3);

  const bad = spawnSync('node', [script, '--motion-tier', 'uydurma'], { encoding: 'utf8' });
  assert.equal(bad.status, 64);
});
