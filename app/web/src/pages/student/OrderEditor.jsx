// 7단계 명령 완성 — 학생이 쓰는 작전명령서 (교관 2026-10-30 「명령완성은 우리 에디터 있었잖아. 상급작전명령서 작성했던..그거 넣음 되겠디」
//   「기존에 입력했던 것들이 있으면 자동으로 넣어」 → ㅇㅇ). 문제지의 상급부대 작전명령서를 쓰던 작전명령서 편집기 (opord/OpordHost, 칸 모드).
//   처음 열 때 (저장된 문서가 없을 때) 기본 골격 (1. 상황 … 5. 지휘 및 통신 · 부록) 에 앞 단계 입력을 채워 둔다 — sources 는 screens/Order.jsx 가 모은다:
//     sitEnemy · sitOwn · sitAttach (상급부대 1항) · mission (2단계 임무진술) · purpose · keytasks · endstate (2단계 지휘관 의도 · 필수과업) ·
//     concept (승인 방책 작전의 틀 · 작전개념) · units (승인 방책 전투편성) · coord (준수 · 금지 · CCIR · 시간계획) · sustain (4단계 통합지속지원도표) ·
//     c2 · drawing (승인 방책 도/서식 → 작전 투명도 별지)
//   저장 (자동): onSave(bundle) — 받는 쪽이 문서에서 채점 항목 (임무 · 의도 · 작전개념 …) 을 뽑아 함께 저장한다.
import { lazy, Suspense, useMemo } from 'react';

const OpordHost = lazy(() => import('../../opord/OpordHost.jsx'));
const Mod = lazy(async () => {
  const [{ default: Host }, { defaultManual }] = await Promise.all([import('../../opord/OpordHost.jsx'), import('../../opord/OpordManualEditor')]);
  return { default: (p) => <Seeded {...p} Host={Host} defaultManual={defaultManual} /> };
});

const lines = (t) => String(t || '').split(/\n/).map((s) => s.trim()).filter(Boolean);
const leaves = (pre, t) => lines(t).map((x, i) => ({ id: `${pre}-s${i}`, title: '', body: x, children: [] }));

// 기본 골격에 앞 단계 입력을 채운 문서
export function seedBundle(defaultManual, src) {
  const m = JSON.parse(JSON.stringify(defaultManual()));
  const fill = (nodes) => nodes.map((n) => {
    const kids = fill(n.children || []);
    switch (n.id) {
      case 'sit-enemy': return { ...n, children: [...leaves('sit-enemy', src.sitEnemy), ...kids] };
      case 'sit-friendly-info': return { ...n, children: [...kids, ...leaves('sit-own', src.sitOwn)] };
      case 'sit-attach': return { ...n, children: [...kids, ...leaves('sit-attach', src.sitAttach)] };
      case 'mission': return { ...n, body: String(src.mission || '').trim(), children: kids };
      case 'exec-purpose': return { ...n, children: [...kids, ...leaves('purpose', src.purpose)] };
      case 'exec-endstate': return { ...n, children: [...kids, ...leaves('endstate', src.endstate)] };
      case 'exec-intent': {
        const key = lines(src.keytasks).length ? [{ id: 'exec-keytasks', title: '', body: '주요과업', children: leaves('keytasks', src.keytasks) }] : [];
        const purpose = kids.filter((k) => k.id === 'exec-purpose'), rest = kids.filter((k) => k.id !== 'exec-purpose');
        return { ...n, children: [...purpose, ...key, ...rest] };
      }
      case 'exec-concept': return { ...n, children: [...kids, ...leaves('concept', src.concept)] };
      case 'exec-tasks': return { ...n, children: [...kids, ...(src.units || []).map((u, i) => ({ id: `unit-${i}`, title: '', body: u.name, children: leaves(`unit-${i}`, u.task) }))] };
      case 'exec-coord': return { ...n, children: [...kids, ...leaves('coord', src.coord)] };
      case 'sustain': return { ...n, body: String(src.sustain || '').trim(), children: kids };
      case 'sig-cmd': return { ...n, children: [...kids, ...leaves('c2', src.c2)] };
      default: return { ...n, children: kids };
    }
  });
  m.nodes = fill(m.nodes);
  const b = { format: 'oplan-bundle/1', kind: 'own', manual_opord: m };
  if (src.header && Object.values(src.header).some((x) => String(x || '').trim())) b.header = src.header;
  if (src.drawing?.shapes?.length) b.drawing = src.drawing;
  return b;
}

function Seeded({ Host, defaultManual, doc, sources, onSave, readOnly }) {
  const bundle = useMemo(() => doc || seedBundle(defaultManual, sources || {}), []); // eslint-disable-line react-hooks/exhaustive-deps
  return <Host title="작전명령" kind="own" bundle={bundle} onSave={onSave} readOnly={readOnly} embed minBody />;
}

export default function OrderEditor(props) {
  return (
    <Suspense fallback={<div style={{ padding: 24, color: '#4E5968', fontSize: 14 }}>작전명령서 편집기를 여는 중…</div>}>
      <Mod {...props} />
    </Suspense>
  );
}
export { OpordHost };

// 문서 → 채점 · 미리보기 · 진행률이 읽는 7단계 항목 (steps.ord 의 옛 칸 이름 그대로)
export function fieldsOfDoc(b) {
  const all = []; const walk = (ns) => { for (const n of ns || []) { all.push(n); walk(n.children); } }; walk(b?.manual_opord?.nodes);
  const find = (id) => all.find((n) => n.id === id || n.slot === id);
  // 골격 기본 글자 (워터마크) 는 빈 것으로 — opord/OpordManualEditor DEFAULT_NODE_TEXT 와 같은 값
  const WM = { 'sit-enemy': '적군', 'sit-mlcoa': '적 가능성 높은 방책', 'sit-friendly': '아군', 'sit-bde-intent': '상급부대 의도', 'sit-friendly-info': '아군 정보', 'sit-attach': '배속 및 파견', 'sit-assume': '가정', 'exec-intent': '지휘관 의도', 'exec-purpose': '작전 목적', 'exec-endstate': '최종상태', 'exec-concept': '작전개념', 'exec-tasks': '예하부대 과업', 'exec-coord': '협조지시', 'sig-cmd': '지휘', 'sig-net': '통신', 'exec-keytasks': '주요과업' };
  const wm = (id, t) => t === WM[id] || (id === 'exec-keytasks' && t === '핵심과업'); // 옛 줄 이름 「핵심과업」 도 빈 것으로 (2026-12-03 「주요과업」 통일)
  // 그 줄 자체의 본문 + 아래 줄 (전에는 아래 줄만 모아, 학생이 「작전개념」 · 「협조지시」 줄 자체에 쓴 글이 채점 · 진행률 · 미리보기에서 빠졌다 — QA 2026-11-18)
  const text = (n) => { if (!n) return ''; const out = []; const me = String(n.body || '').trim(); if (me && !wm(n.id, me)) out.push(me); const go = (x) => { for (const c of x.children || []) { const t = String(c.body || c.title || '').trim(); if (t && !wm(c.id, t)) out.push(t); go(c); } }; go(n); return out.join('\n'); };
  const own = (n) => String(n?.body || '').trim();
  const tasks = find('exec-tasks');
  // 표제 (OpordHost HEADER_FIELDS — bundle.header) 를 한 줄로
  const H = [['issuing_unit', '발령 부대'], ['order_number', '명령 번호'], ['location', '발령 위치'], ['dtg', '발령 일시'], ['operation_name', '작전명'], ['classification', '비밀 등급'], ['oral_change', '구두 명령 변경'], ['map_ref', '참조 지도'], ['references', '관련근거']];
  const head = H.map(([k, n]) => (String(b?.header?.[k] || '').trim() ? `${n} ${String(b.header[k]).trim()}` : '')).filter(Boolean).join(' · ');
  return {
    head,
    sitEnemy: text(find('sit-enemy')), sitOwn: text(find('sit-friendly')), sitAttach: text(find('sit-attach')), sitAssume: text(find('sit-assume')), // 가정: 문서에만 남고 어디에도 안 갔다

    mission: own(find('mission')) || text(find('mission')),
    intent: text(find('exec-purpose')), keytasks: text(find('exec-keytasks')), endstate: text(find('exec-endstate')),
    concept: [text(find('exec-concept')), '', ''],
    subTasks: (tasks?.children || []).map((u) => { const name = String(u.body || u.title || '').trim(); const t = text(u); return name ? (t ? `${name}: ${t.replace(/\n/g, ' · ')}` : name) : ''; }).filter(Boolean).join('\n'),
    coord: text(find('exec-coord')),
    sustain: own(find('sustain')) || text(find('sustain')),
    c2: text(find('signal'))
  };
}
