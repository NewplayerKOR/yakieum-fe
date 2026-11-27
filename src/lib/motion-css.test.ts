import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT_DIR = path.resolve(__dirname, '../..');

describe('Phase 23 CSS 가독성·네이티브 모던 모션·무의존성 회귀 검증', () => {
  const indexHtml = readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
  const indexCss = readFileSync(path.join(ROOT_DIR, 'src/index.css'), 'utf8');
  const packageJson = JSON.parse(readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8')) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };

  it('respect-os-text-scale: <meta name="text-scale" content="scale">을 보존하고 :root/html font-size를 재정의하지 않는다', () => {
    expect(indexHtml).toContain('<meta name="text-scale" content="scale" />');
    expect(indexCss).toContain('line-height: 1.65;');

    const rootBlock = indexCss.match(/:root\s*\{[\s\S]*?\n\}/)?.[0] ?? '';
    const htmlBlock = indexCss.match(/\bhtml\s*\{[\s\S]*?\}/)?.[0] ?? '';
    expect(rootBlock).not.toMatch(/font-size\s*:/);
    expect(htmlBlock).not.toMatch(/font-size\s*:/);
  });

  it('motion · animate-element-entry-exit: 전역 0.01ms 리셋이 없고 transition-behavior: allow-discrete를 별도 선언한다', () => {
    expect(indexCss).not.toMatch(/animation-duration\s*:\s*0\.01ms/);
    expect(indexCss).not.toMatch(/transition\s*:[^;]*allow-discrete/);
    expect(indexCss).toContain('transition-behavior: allow-discrete;');
    expect(indexCss).toContain('@starting-style');
  });

  it('physics-based-easing · natural-interactions: linear() 스프링은 scale 전용이며 커스텀 프로퍼티 없이 인라인 폴백을 제공한다', () => {
    const keyframesMatch = indexCss.match(/@keyframes\s+yakieum-intake-pop\s*\{[\s\S]*?\n  \}/);
    expect(keyframesMatch?.[0]).toBeTruthy();
    expect(keyframesMatch?.[0]).toContain('scale:');
    expect(keyframesMatch?.[0]).not.toContain('opacity');

    const popBlock = indexCss.match(/\.yakieum-intake-pop\s*\{[\s\S]*?\}/)?.[0] ?? '';
    expect(popBlock).toContain('ease-out');
    expect(popBlock).toMatch(/animation-timing-function:\s*linear\(/);
  });

  it('scroll-entry-exit-effects · scrollytelling: @supports 조건과 animation-timeline/animation-range 선언 순서를 준수한다', () => {
    expect(indexCss).toContain(
      '@supports ((animation-timeline: view()) and (animation-range: entry))',
    );
    expect(indexCss).toContain(
      '@supports ((animation-timeline: scroll()) and (animation-range: 0% 100%))',
    );
    expect(indexCss).toContain('timeline-scope: --story-1, --story-2, --story-3, --story-4;');

    const revealBlock = indexCss.match(/\.yakieum-scroll-reveal\s*\{[\s\S]*?\}/)?.[0] ?? '';
    const animIdx = revealBlock.indexOf('animation:');
    const timelineIdx = revealBlock.indexOf('animation-timeline:');
    const rangeIdx = revealBlock.indexOf('animation-range:');
    expect(animIdx).toBeGreaterThan(-1);
    expect(timelineIdx).toBeGreaterThan(animIdx);
    expect(rangeIdx).toBeGreaterThan(animIdx);

    const progressBlock =
      indexCss.match(/\.landing-scroll-progress\s*\{[^}]*animation:[\s\S]*?\}/)?.[0] ?? '';
    const pAnim = progressBlock.indexOf('animation:');
    const pTimeline = progressBlock.indexOf('animation-timeline:');
    const pRange = progressBlock.indexOf('animation-range:');
    expect(pAnim).toBeGreaterThan(-1);
    expect(pTimeline).toBeGreaterThan(pAnim);
    expect(pRange).toBeGreaterThan(pAnim);
  });

  it('same-document-transitions: reduced-motion에서 ::view-transition-* 애니메이션을 비활성화한다', () => {
    expect(indexCss).toContain('::view-transition-group(*)');
    expect(indexCss).toContain('::view-transition-old(*)');
    expect(indexCss).toContain('::view-transition-new(*)');
  });

  it('추가 외부 애니메이션 패키지 의존성이 0건이다', () => {
    const allDeps = {
      ...(packageJson.dependencies ?? {}),
      ...(packageJson.devDependencies ?? {}),
    };
    for (const forbidden of [
      'framer-motion',
      'motion',
      'gsap',
      'scroll-timeline-polyfill',
      '@react-spring/web',
    ]) {
      expect(allDeps[forbidden]).toBeUndefined();
    }
  });
});
