// 문서 가져오기 진행 표시 (사용자 2026-12-03 「읽는 중.. 텍스트로 나오는거를 이미지화 해서 보여줘. 텍스트 로딩은 극혐」):
//   글 한 줄 (「본문 저장 완료 · 별지 그림 읽는 중 (1/4장 완료 · 3/20조각)…」) 대신 단계 셋 + 진행 막대.
//   ① 문서 읽기 → ② 도식 읽기 (그림 n장 — 조각 수로 막대가 찬다) → ③ 표 읽기. 끝난 단계 = 초록 체크 · 지금 단계 = 도는 고리 · 남은 단계 = 회색.
//   busy = 문서를 올려 본문을 읽는 중 (서버 응답 전) · fig = GET /tasks/:id/hq/figures ({ state, progress: { stage, picture, pictures, completed, total } })
import { C } from '../ui.jsx';

const STEPS = ['문서 읽기', '도식 읽기', '표 읽기'];
const ring = (size, color) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ flex: 'none', animation: 'ip-spin 0.9s linear infinite' }}>
    <circle cx="12" cy="12" r="9" fill="none" stroke="#E5E8EB" strokeWidth="3" />
    <path d="M12 3a9 9 0 0 1 9 9" fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" />
  </svg>
);
const check = (size) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ flex: 'none' }}>
    <circle cx="12" cy="12" r="10" fill="#15C47E" /><path d="M7.5 12.5l3 3 6-6.5" fill="none" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export default function ImportProgress({ busy, fig }) {
  const running = fig?.state === 'running';
  if (!busy && !running) return null;
  const p = fig?.progress || {};
  // 지금 단계: 0 문서 · 1 도식 · 2 표 (저장해 둔 결과를 쓰는 중 = 도식 단계가 곧 끝난다)
  const at = busy ? 0 : p.stage === 'tables' ? 2 : 1;
  // 도식 단계 안의 진행 (조각 수 — 없으면 그림 장 수) · 모르면 null (막대가 흐른다)
  const frac = busy ? null : p.stage === 'cached' ? 1 : p.stage === 'tables' ? null : p.total ? p.completed / p.total : p.pictures ? p.picture / p.pictures : null;
  const pct = frac == null ? null : Math.max(0, Math.min(100, Math.round(frac * 100)));
  // 전체 막대: 단계 셋을 1 : 4 : 1 로 (도식이 가장 오래 걸린다)
  const W = [1, 4, 1], sum = 6, before = W.slice(0, at).reduce((a, b) => a + b, 0);
  const total = Math.round(((before + W[at] * (frac ?? 0.5)) / sum) * 100);
  const label = `문서 가져오는 중 · ${STEPS[at]}${pct != null ? ` ${pct}%` : ''}`;
  return (
    <div role="status" aria-label={label} style={{ flex: 'none', display: 'flex', flexDirection: 'column', gap: 8, padding: '10px 14px', borderRadius: 12, border: `1px solid ${C.line}`, background: '#FFFFFF' }}>
      <style>{'@keyframes ip-spin{to{transform:rotate(360deg)}}@keyframes ip-flow{0%{background-position:0 0}100%{background-position:40px 0}}'}</style>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        {STEPS.map((s, i) => (
          <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 6, flex: i < STEPS.length - 1 ? 1 : 'none', minWidth: 0 }}>
            {i < at ? check(22) : i === at ? ring(22, '#3182F6') : <span aria-hidden="true" style={{ flex: 'none', width: 22, height: 22, boxSizing: 'border-box', borderRadius: '50%', border: '2px solid #D1D6DB' }} />}
            <span style={{ flex: 'none', fontSize: 13, fontWeight: i === at ? 700 : 500, color: i === at ? C.ink : i < at ? '#027648' : C.sub, whiteSpace: 'nowrap' }}>{s}</span>
            {i === 1 && at === 1 && p.pictures > 0 && (
              <span aria-hidden="true" style={{ flex: 'none', display: 'inline-flex', gap: 3, marginLeft: 2 }}>
                {Array.from({ length: Math.min(p.pictures, 8) }, (_, k) => <span key={k} style={{ width: 10, height: 14, borderRadius: 2, background: k < (p.picture || 0) ? '#15C47E' : '#E5E8EB', border: `1px solid ${k < (p.picture || 0) ? '#15C47E' : '#D1D6DB'}` }} />)}
              </span>
            )}
            {i < STEPS.length - 1 && <span aria-hidden="true" style={{ flex: 1, minWidth: 12, height: 2, borderRadius: 1, background: i < at ? '#15C47E' : '#E5E8EB' }} />}
          </div>
        ))}
        {pct != null && <span style={{ flex: 'none', marginLeft: 8, fontSize: 13, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: '#1B64DA' }}>{pct}%</span>}
      </div>
      <div aria-hidden="true" style={{ height: 6, borderRadius: 3, background: '#E5E8EB', overflow: 'hidden' }}>
        <div style={{ width: `${total}%`, height: '100%', borderRadius: 3, transition: 'width .4s ease', backgroundColor: '#3182F6',
          backgroundImage: 'linear-gradient(45deg, rgba(255,255,255,.28) 25%, transparent 25%, transparent 50%, rgba(255,255,255,.28) 50%, rgba(255,255,255,.28) 75%, transparent 75%)', backgroundSize: '40px 40px', animation: 'ip-flow 1s linear infinite' }} />
      </div>
    </div>
  );
}
