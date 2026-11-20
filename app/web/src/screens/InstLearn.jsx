// 학습자료 큐레이션 (InstLearn / DefInstLearn) — 교관
//   후보 답안 → GET /tasks/:id/learn candidates (채점 완료 답안, 점수순)
//     분류 (원본대로 둘): 치명적 오류 태그 또는 B- 미만 → 전형적 오류 · 그 밖 → 우수 사례
//     탭(우수 사례 · 전형적 오류 · 전체 후보) · 학습 포인트 필터 · 자료집 포함 체크 · 학습 포인트 태그 / 선정 사유(누른 카드 아래 펼침)
//   나란히 비교 → A · B 두 답안의 승인 방책 도/서식 + 6개 평가 영역 등급을 5단계 막대로 환산 (A+/A→5 · B+/B→4 · B-→3 · C→2 · D/F→1)
//   자료 편집 → 선택한 답안의 전술임무과업 태그 · 상황 변수 · 교관 해설 / 공개 설정 · 공개 범위 (자료집 전체)
//   모두 learn.data에 자동 저장(PUT /tasks/:id/learn) · 「학습 자료집에 추가」 → register:true + 자료집 사본(book) · 등록 시각
import { register, AtkMap, DefMap } from './registry.jsx';
import { BigButton, BigView, MapBigButton } from '../pages/ui.jsx';
import GenInstLearn from './gen/InstLearn.jsx';
import GenDefInstLearn from './gen/DefInstLearn.jsx';
import { wire, field } from '../dc/wire.js';
import { C, HomeLink, FrameTitle, HDR, HDR_BTN } from './common.jsx';
import { layerData } from './maps.jsx';
import { approvedCoaOf as approvedCoa } from '../data/answer.js';
import { api, mdhm } from '../data/api.js';
import { RUBRIC_DEFAULT, GRADES, LEARN_POINTS, STEPS as MDMP_STEPS, learnKind, hash } from '../../../shared/mdmp.js';
import StudentLearn from '../pages/student/Learn.jsx';

// prototype lists (공격 / 방어)
const POINTS = LEARN_POINTS;
const TMT = { atk: ['점령', '확보', '격멸', '차단', '고착', '돌파', '추격'], def: ['고수', '저지', '지연', '차단', '방어', '역습', '확보'] };
const OPTS = ['학생 식별정보 제거', '교관 코멘트 포함', '교관 주석 레이어 포함'];
const SCOPES = ['교관용', '학급 공유', '교육사 전체'];
// 영역 등급(GRADES index) → 5단계
const LEVEL = [5, 5, 4, 4, 3, 2, 1, 1];
const level = (g) => (g === null || g === undefined || !GRADES[g] ? 0 : LEVEL[g]);

// 채점 코멘트를 읽기 쉽게 (사용자 2026-11-16 「채점 코멘트 눈에 잘 안 들어오니 정리」): 「잘한 점: … 보완할 점: …」 로 쓴 코멘트는 두 줄로 나누고 이름표에 색 —
//   회색 한 줄에 「채점 코멘트: 잘한 점: … 보완할 점: …」 이 이어져 어디까지가 무엇인지 안 보였다. 그 모양이 아니면 「채점 코멘트」 이름표 + 글 그대로
const TAG = (bg, fg) => ({ display: 'inline-block', padding: '0 6px', marginRight: 6, borderRadius: 4, fontSize: 12, fontWeight: 700, lineHeight: '18px', background: bg, color: fg, verticalAlign: '1px' });
export function commentView(text) {
  const t = String(text || '').trim();
  if (!t) return null;
  const m = /^(?:채점\s*코멘트\s*[:：]\s*)?잘한\s*점\s*[:：]\s*([\s\S]*?)(?:\s*보완할\s*점\s*[:：]\s*([\s\S]*))?$/.exec(t);
  if (!m) return <span><span style={TAG('#F2F4F6', '#4E5968')}>채점 코멘트</span>{t}</span>;
  // 색 이름표 (잘한 점 · 보완할 점) 는 뺐다 — 고르는 항목처럼 보여 「어디서 체크하냐」 가 됐다 (사용자 2026-11-17). 답안 평가의 「종합 코멘트」 에 쓴 글 그대로, 줄만 나눈다
  return (
    <span style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}>
      <span style={{ ...TAG('#F2F4F6', '#4E5968'), flex: 'none', marginRight: 0 }}>채점 코멘트</span>
      <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        {m[1].trim() && <span>잘한 점: {m[1].trim()}</span>}
        {m[2] && m[2].trim() && <span>보완할 점: {m[2].trim()}</span>}
      </span>
    </span>
  );
}
// 나란히 비교의 등급 줄 = 학생 · 모범답안과 같은 7단계 (사용자 2026-11-16 「5~6 비교 승인이 뭐야 7단계 다 나와야지」) — 루브릭 영역이 여섯 개일 때 5 · 6단계는 같은 영역 (4) 의 등급
const stepRows = (areas) => (areas.length === 6
  ? MDMP_STEPS.map((st, k) => ({ name: `${st.n} ${st.name}`, area: [0, 1, 2, 3, 4, 4, 5][k], shared: k === 4 || k === 5 }))
  : areas.map((a, k) => ({ name: a.name, area: k, shared: false })));

const KIND = { good: ['우수 사례', '#F2F4F6', '#027648'], bad: ['전형적 오류', '#F2F4F6', '#8A1420'] }; // 파스텔 바탕 → 회색 바탕 · 원래 글자색 (화면 검수 2026-11-18)
// 우수 사례 · 전형적 오류 둘뿐 (원본) — 「참고 사례」 를 따로 두니 91점 답안이 우수 사례 탭에 없었다 (사용자 2026-11-16 A-05 「작동을 안 하네」 「참고사례는 뭐지?」)
export function kindOf(c) {
  return learnKind(c.score, c.tags);
}

const CARD = { flexShrink: 0, borderRadius: '16px', padding: '8px 12px', display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer' };
const LIST = { flex: 'none', display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: 'max(440px, calc(100dvh / var(--z, 1) - 300px))', overflowY: 'auto' }; // 고른 답안 아래에 해설 칸이 펼쳐진다 — 270px 로는 그 칸만으로 가득 찼다
const MAP_H = 'max(280px, calc(100dvh / var(--z, 1) - 380px))';
const ONE_LINE = { fontSize: '13px', lineHeight: '1.4', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' };
const nav = (ctx, screen, q) => (e) => { if (e) e.preventDefault(); ctx.nav(screen, q); };

function learnOf(Gen, def) {
  const P = POINTS[def ? 'def' : 'atk'];
  const TM = TMT[def ? 'def' : 'atk'];
  const Wired = wire(Gen, (self, v) => {
    const ctx = self.context;
    if (!ctx || ctx.role !== 'instructor') return {};
    const { task } = ctx;
    const s = self.state;
    const menu = {
      // 머리줄 한 줄: 학습자료 (첫 화면 카드 단추와 같은 말) | 타입 · [번호] 과제명 — 아래 $after div#3 (사용자 2026-11-12 「전체 메뉴 탑바에 메뉴명과 그 외 (제목 등)의 정리를 일관성있게」:
      //   「교관 모드 · 과제 …」 윗줄 + 「학습자료 큐레이션」 두 줄이었다) · 이동 단추는 Frame 메뉴와 같은 S2.soft (지금 화면 = 연한 파랑)
      'header#2': { style: HDR }, 'div#3': { hidden: true },
      // 채점 작업 화면 셋 (답안 목록 · 답안 평가 · 학습자료) 은 시안대로 머리줄 단추 — 같은 층 (common 위계 주석)
      // 머리줄의 「답안 목록」 「답안 평가」 단추는 뺐다 — 학습자료를 고르는 화면에서 채점 화면으로 갈 일이 없다 · 닫기로 돌아간다 (사용자 2026-11-16 「답안 목록, 답안 평가 필요하나?」)
      'a:답안 목록': { style: { display: 'none' } },
      'a:답안 평가': { style: { display: 'none' } }, // 시안의 머리줄 「답안 평가」 단추 — 숨김: 위 주석과 같음
      'a:학습자료': { hidden: true } // 지금 화면 표시 단추 — 눌러도 같은 화면이라 뺐다 (사용자 2026-11-16 「학습자료 화면에 학습자료 버튼이 뭐냐」)
    };
    // 원본 순서 한 화면 (사용자 2026-11-16 「학습자료는 지금 원본이랑 멀어지고 있다」 「방책 편집기가 실종되었잖아」): 후보 목록 → 나란히 비교 → 해설 칸 → 자료집 설정 → 등록 단추
    const SEG = { flex: 'none', display: 'inline-flex', padding: 3, gap: 2, borderRadius: 10, background: '#F2F4F6' };
    const segBtn = (on) => ({ height: 38, padding: '0 14px', border: 'none', borderRadius: 8, background: on ? '#FFFFFF' : 'transparent', boxShadow: on ? '0 1px 2px rgba(0,0,0,0.08)' : 'none', color: on ? '#191F28' : '#6B7684', fontSize: 14, fontWeight: on ? 700 : 500, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' });
    const SEC = { height: 44, padding: '0 16px', border: 'none', borderRadius: 10, background: '#F2F4F6', color: '#333D4B', fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap', flex: 'none' };
    const head = (k) => (k === 'div#3' ? [<FrameTitle key="title" title="학습자료" task={task} />, <HomeLink key="home" />] : undefined);
    const L = s.L;
    if (!L) {
      return {
        cards: [], count: 0, a: { code: '—', score: '—' }, b: { code: '—', score: '—' },
        bars: v.bars.map((r) => ({ ...r, a: '', b: '', aw: '0%', bw: '0%' })),
        $t: (k) => (k ==='학생 식별정보는 자료집 저장 시 제거됩니다. 제출 시점 버전과 교관 주석이 함께 보존됩니다.' ? (s.err || '후보 답안을 불러오는 중…') : undefined),
        $after: head,
        $el: (k) => menu[k] || (k === 'dc-import#30' || k === 'dc-import#34' ? { data: {} } : k.startsWith('input:') || k.startsWith('textarea:') ? field('', () => {}, true) : undefined)
      };
    }
    const d = s.data;
    const cands = L.candidates;
    const byId = Object.fromEntries(cands.map((c) => [c.id, c]));
    const item = (c) => self.itemOf(c);
    const rubric = L.task.rubric || RUBRIC_DEFAULT[task.type];
    const opt = self.opt();
    const scope = Number.isInteger(d.scope) ? d.scope : 1;

    const tabKind = ['good', 'bad', null][s.tab];
    const shown = cands.filter((c) => (!tabKind || kindOf(c) === tabKind) && (s.pt === '전체' || item(c).points.includes(s.pt)));
    const A = byId[self.ab('a')] || null, B = byId[self.ab('b')] || null;
    const rows = stepRows(rubric.areas);
    const cur = byId[s.cur] || null;
    const ci = cur ? item(cur) : null;
    const det = (c) => (c && self.cache[c.id] && self.cache[c.id] !== 'loading' ? self.cache[c.id] : null);
    const detA = det(A), detB = det(B);
    const mapOf = (c, det, extraProps) => {
      const ag = c && opt[2] && c.annotations?.geo?.shapes?.length ? c.annotations.geo : null;
      return { data: det ? layerData(det.submission.overlays, approvedCoa(det.submission.steps)) : {}, extra: ag ? [{ key: 'ann', label: '교관 주석', color: '#D22030', shapes: ag.shapes, layers: ag.layers }] : undefined, lite: true, ...extraProps };
    };
    // 학생에게 나가는 것 = 체크한 답안 (서버 liveBook 과 같은 규칙). 교관 해설은 쓰면 함께 가고, 없어도 간다
    //   (전에는 체크 + 해설 둘 다 있어야 갔다 — 「보냄 1건 · 해설 없는 답안 7건은 안 감」 을 아무도 이해하지 못했다, 사용자 2026-11-17)
    const noteOf = (c) => String(item(c).note || '').trim();
    // 보내기: 지금 고른 것 (초안) 과 학생에게 보낸 것 (data.sent) 을 견준다 — 다르면 「학생에게 보내기」 가 켜진다
    const sent = d.sent || null;
    const packOf = (items, o, sc, cmp) => JSON.stringify([cmp || [], cands.map((c) => { const x = (items || {})[c.id] || {}; const on = x.on ?? c.candidate, note = String(x.note || '').trim(); return on ? [c.id, note, x.points || null, x.reason || '', x.tmt || [], x.vars || ''] : null; }).filter(Boolean), o || [true, true, true], Number.isInteger(sc) ? sc : 1]);
    const sentIds = new Set(sent ? cands.filter((c) => { const x = (sent.items || {})[c.id] || {}; return !!(x.on ?? c.candidate); }).map((c) => c.id) : []);
    const cmpNow = [], cmpSent = []; // 나란히 비교는 교관 화면에서만 본다 — 학생에게 보내지 않는다 (사용자 2026-11-17 「나란히 비교가 왜 아직 학생한테 있냐고」)
    const changed = packOf(d.items, d.opt, d.scope, cmpNow) !== (sent ? packOf(sent.items, sent.opt, sent.scope, cmpSent) : packOf({}, d.opt, d.scope, []));
    const included = cands.filter((c) => item(c).on);
    const noNote = 0; // 해설이 없어도 간다
    const dirty = sent ? changed : included.length > 0; // 공개한 적이 없으면 체크한 답안이 있을 때 켜진다

    // 등급 막대: 줄 = 7단계 · 글자 = 실제 등급 (A+ ~ F — 예전 「5단계 환산」 숫자 5 · 4 는 무슨 뜻인지 알 수 없었다) · 막대 길이 = 그 등급의 점수 (F 40 ~ A+ 98)
    const wOf = (pts) => (pts ? Math.max(8, Math.round(((pts - 35) / 63) * 100)) : 0); // F (40) ≈ 8% … A+ (98) = 100% — 점수 그대로 (40 ~ 98%) 는 등급 차이가 막대에 안 보였다
    const bars = rows.map((r) => {
      const ga = A ? A.scores[r.area] : null, gb = B ? B.scores[r.area] : null;
      const pa = GRADES[ga] ? GRADES[ga][1] : 0, pb = GRADES[gb] ? GRADES[gb][1] : 0;
      return { name: r.name, a: A ? (GRADES[ga] ? GRADES[ga][0] : '—') : '', b: B ? (GRADES[gb] ? GRADES[gb][0] : '—') : '', aw: wOf(pa) + '%', bw: wOf(pb) + '%' };
    });
    const differ = (i) => !(A && B) || bars[i]?.a !== bars[i]?.b; // 둘 다 골랐을 때 등급이 다른 줄만 진하게 (하나만 골랐으면 모두 진하게)
    return {
      count: included.length,
      cards: shown.map((c) => {
        const it = item(c), k = KIND[kindOf(c)];
        return {
          code: c.code, score: <>{c.score}<span style={{ fontSize: 12, fontWeight: 600, marginLeft: 3, color: C.sub }}>{c.grade}</span></>,
          kind: k[0], kindBg: k[1], kindFg: k[2],
          // 카드마다 학생에게 나가는지 한눈에: 체크 + 해설 = 「학생 공개」 · 체크만 = 「해설 필요」 (해설을 써야 나간다) · 그 뒤에 학습 포인트
          // 카드마다 학생에게 가는 상태: 「학생에게 보냄」 (보낸 것에 들어 있음) · 「보내기 전」 (체크 + 해설, 아직 안 보냄) · 「해설 필요」 (체크만 — 해설을 써야 보낼 수 있다)
          points: <>{it.on ? (sentIds.has(c.id) && !dirty ? <span style={TAG('#E8F3FF', '#1B64DA')}>학생에게 보냄</span> : <span style={TAG('#FFF3E0', '#C24700')}>보내기 전</span>) : null}{it.on && !noteOf(c) ? <span style={TAG('#F2F4F6', '#4E5968')}>해설 없음</span> : null}{it.on && c.candidate && (d.items || {})[c.id]?.on === undefined ? <span style={TAG('#F2F4F6', '#4E5968')} title="답안 평가에서 「학습자료 후보」 로 표시한 답안이라 미리 담겨 있습니다">채점 때 후보로 표시</span> : null}{it.points.join(' · ')}</>, // 학습 포인트는 없으면 비움
          reason: it.reason ? <span><span style={TAG('#F2F4F6', '#4E5968')}>선정 사유</span>{it.reason}</span> : c.comment ? commentView(c.comment) : <span style={{ color: C.sub }}>선정 사유를 입력하세요</span>,
          on: it.on, box: it.on ? '#3182F6' : '#FFFFFF', border: it.on ? '2px solid #3182F6' : '1px solid #E5E8EB',
          toggle: () => self.setItem(c, { on: !it.on }),
          setA: () => self.setAB('a', c.id), setB: () => self.setAB('b', c.id),
          aBg: A && A.id === c.id ? '#1957C2' : '#FFFFFF', aFg: A && A.id === c.id ? '#FFFFFF' : '#1957C2',
          bBg: B && B.id === c.id ? '#E45600' : '#FFFFFF', bFg: B && B.id === c.id ? '#FFFFFF' : '#E45600'
        };
      }),
      a: A ? { code: A.code, score: `${A.score} ${A.grade}` } : { code: '—', score: '—' },
      b: B ? { code: B.code, score: `${B.score} ${B.grade}` } : { code: '—', score: '—' },
      bars,
      tmt: TM.map((n) => ({ name: n })),
      opts: OPTS.map((n, i) => ({ name: n, on: opt[i], box: opt[i] ? '#3182F6' : '#FFFFFF', pick: () => { const o = opt.slice(); o[i] = !o[i]; self.patch({ opt: o }); } })),
      scopes: SCOPES.map((n, i) => ({ name: n, pick: () => self.patch({ scope: i }), bg: scope === i ? '#191F28' : '#FFFFFF', fg: scope === i ? '#FFFFFF' : '#191F28', fw: scope === i ? '700' : '500' })),
      $t: (k, idx) => {
        // 아래 두 줄 안내 없음 — 등록 상태만 한 줄 (모바일 검수 2026-10-30)
        if (k === '학생 식별정보는 자료집 저장 시 제거됩니다. 제출 시점 버전과 교관 주석이 함께 보존됩니다.') {
          if (s.msg) return s.msg;
          // 학생이 보는 때: 결과 공개 + 공개 항목 「학습자료」 (사용자 2026-11-16 「학습자료는 뭐가 이상타?」 — 등록만 하면 바로 보이는 줄 알았다)
          const rel = task.status !== 'released' ? '결과 공개 때 학생에게 보임' : task.release?.items?.learn === false ? '결과 공개 항목에서 꺼져 학생에게 안 보임' : scope < 1 ? '교관용이라 학생에게 안 보임' : '학생에게 보이는 중';
          // 등록 단계 없음 — 체크한 답안이 곧 학생 학습자료 (사용자 2026-11-16 「학생 학습자료로 등록은 뭐냐」 → 「ㅇㅇ」)
          // 아래 막대 = 보내기 상태 (이름표) + 보낼 때 설정 (확인란 셋 · 공개 범위) — 글 두 줄이던 것을 이름표로, 답안 해설 칸 안에 있던 설정을 여기로
          //   (사용자 2026-11-17 「여기도 디자인이 머꼬」 「위치는 저기가 맞나?」: 설정은 답안 하나가 아니라 보내는 학습자료 전체에 걸린다)
          const tag = (bg, fg, t, key) => <span key={key || t} style={{ padding: '4px 10px', borderRadius: 8, background: bg, color: fg, fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap' }}>{t}</span>;
          const box = (on) => ({ width: 20, height: 20, boxSizing: 'border-box', borderRadius: 6, border: `2px solid ${on ? '#3182F6' : '#B0B8C1'}`, background: on ? '#3182F6' : '#FFFFFF', color: '#FFFFFF', fontSize: 13, lineHeight: '16px', textAlign: 'center', fontWeight: 700, flex: 'none' });
          return (
            <span style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                {sent && sentIds.size ? tag('#F2F4F6', '#027648', `학생에게 보냄 ${sentIds.size}건 · ${mdhm(sent.at)}`, 'sent') : sent && !included.length ? tag('#F2F4F6', '#4E5968', '보낸 답안 없음', 'sent') : tag('#F2F4F6', '#4E5968', included.length ? `담은 답안 ${included.length}건 · 아직 공개 전` : '공개할 답안을 담으세요', 'sent')}
                {sent && dirty ? tag('#FFF3E0', '#C24700', '보낸 뒤 바뀐 내용 있음 · 다시 보내야 반영') : null}
                {sentIds.size || included.length ? tag('#F2F4F6', '#4E5968', rel, 'rel') : null}
                {s.saving ? <span style={{ fontSize: 12, color: '#8B95A1' }}>저장 중</span> : null}
              </span>
              <span role="group" aria-label="공개 설정" style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                {OPTS.map((n, k2) => (
                  <button key={n} type="button" role="checkbox" aria-checked={!!opt[k2]} onClick={() => { const o = opt.slice(); o[k2] = !o[k2]; self.patch({ opt: o }); }}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 36, padding: 0, border: 'none', background: 'transparent', fontFamily: 'inherit', fontSize: 13, color: '#333D4B', cursor: 'pointer' }}>
                    <span aria-hidden="true" style={box(!!opt[k2])}>{opt[k2] ? '✓' : ''}</span>{n}
                  </button>
                ))}
                <span role="group" aria-label="공개 범위" style={{ display: 'inline-flex', padding: 3, gap: 2, borderRadius: 10, background: '#F2F4F6' }}>
                  {SCOPES.map((n, k2) => <button key={n} type="button" aria-pressed={scope === k2} onClick={() => self.patch({ scope: k2 })} style={{ height: 32, padding: '0 12px', border: 'none', borderRadius: 8, background: scope === k2 ? '#FFFFFF' : 'transparent', boxShadow: scope === k2 ? '0 1px 2px rgba(0,0,0,0.08)' : 'none', color: scope === k2 ? '#191F28' : '#6B7684', fontSize: 13, fontWeight: scope === k2 ? 700 : 500, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' }}>{n}</button>)}
                </span>
              </span>
            </span>
          );
        }
        if (k === '(자산 · 작전지역이 바뀌면 방책이 어떻게 달라지는지 — 다양한 방책 사례 확보용)' || k === '(펜 필기 가능 · 학습 목표와 판단 근거 중심)') return '';
        if (k === '나란히 비교 · 아군 방책 · 단계별 루브릭') return B ? '나란히 비교' : '방책 지도 · 단계별 등급'; // 답안 하나만 볼 때는 비교가 아니다
        if (k === '전술임무과업 태그') return cur ? <>전술임무과업 태그 <b style={{ color: C.ink }}>답안 {cur.code}</b></> : '전술임무과업 태그';
        // 비교 단추 하나 (A · B 두 단추 대신 — 사용자 2026-11-16 「A, B 선택은 여전히 모르겠어」): 비교 · 비교 A · 비교 B
        if (k === 'A') { const c = shown[(idx || [])[0]]; return c && item(c).on ? '✓ 담음' : '학습자료에 담기'; }
        return undefined;
      },
      $el: (k, idx) => {
        if (k === 'main#6') return { className: 'g-learn' }; // 가로도 원본처럼 한 줄로 위에서 아래로 (styles.css g-learn)
        // 아래 공개 막대: 높이 고정 (72) 이면 세로 화면에서 이름표 · 확인란 · 공개 범위가 서너 줄로 감겨 위 미리 보기를 덮었다 — 내용만큼 늘어난다 (세로 점검 2026-11-18)
        if (k === 'footer#56') return { style: { minHeight: 72, flex: 'none', boxSizing: 'border-box', padding: '10px 20px', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', background: '#FFFFFF', borderTop: '1px solid #E5E8EB' } };
        if (menu[k]) return menu[k];
        const c = idx && idx.length ? shown[idx[0]] : null;
        switch (k) {
          case 'section:비교': return cands.length && (A || B) ? undefined : { style: { display: 'none' }, 'aria-hidden': true }; // 「비교」 로 고른 답안이 있을 때만
          case 'section:후보 답안': return { style: LIST };
          // 교관 해설 칸: 시안은 flex 1 · 최소 높이 0 이라 세로 태블릿에서 0 으로 줄어 아래 선택 칩에 덮였다 (2026-10-30 태블릿 점검)
          case 'label#48': return { style: { display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '12px', color: '#4E5968', flex: '1 0 auto', minHeight: '120px' } };
          case 'div#14': {
            const it = item(c), on = s.cur === c.id;
            // 카드를 누르면 이 답안을 편집 대상(자료 편집)으로 고르고 학습 포인트 · 선정 사유 칸을 펼친다 — 다시 누르면 접기
            // (자료집 포함 · A · B 버튼은 그 동작만)
            const tap = (e) => { if (e.target.closest && e.target.closest('button')) return; self.setState({ cur: c.id, open: s.open === c.id ? null : c.id }, () => self.fetchAB()); if (s.cur !== c.id) self.patch({ cur: c.id }); };
            return { onClick: tap, title: '눌러서 학습 포인트 · 선정 사유 편집', 'aria-current': on || undefined, style: { ...CARD, background: '#FFFFFF', border: on ? '2px solid #3182F6' : it.on ? '1.5px solid #90C2FF' : '1px solid #E5E8EB' } }; } // 색은 테두리만 — 파란 바탕이었다
          case 'span#22': return { style: { fontSize: '13px', lineHeight: '1.5', color: C.ink, minWidth: 0, wordBreak: 'keep-all', overflowWrap: 'anywhere' }, title: item(c).reason || c.comment || '' };
          case 'span#21': return { style: { fontSize: '12px', color: item(c).points.length ? '#4E5968' : '#8B95A1' } };
          case 'div#11': return { style: { display: 'none' }, 'aria-hidden': true }; // 학습 포인트 거르기 줄 없음
          case 'span#10': return { style: { display: 'none' }, 'aria-hidden': true }; // 「선택 n건 …」 → 아래 $after (체크 수 · 등록 수를 같은 말로)
          case 'button:B': return { style: { display: 'none' }, 'aria-hidden': true, tabIndex: -1 };
          case 'button:자료집에 포함': return { style: { display: 'none' }, 'aria-hidden': true, tabIndex: -1 }; // 체크박스 없음 — 오른쪽 「공개에 담기」 단추
          // 답안 줄 오른쪽 단추 = 학생에게 공개할 답안으로 담기 · 빼기 (체크박스 대신 — 사용자 2026-11-17 「체크박스 형태로 하지마」)
          case 'button:A': { const on = !!(c && item(c).on);
            return { onClick: () => c && self.setItem(c, { on: !on }), 'aria-pressed': on, 'aria-label': c ? `답안 ${c.code} ${on ? '학습자료에서 빼기' : '학습자료에 담기'}` : undefined, title: on ? '다시 누르면 공개 대상에서 뺍니다' : '학생에게 공개할 답안으로 담습니다',
              style: { flex: 'none', width: 'auto', minWidth: '112px', height: '44px', padding: '0 14px', borderRadius: '10px', fontSize: '14px', fontWeight: '700', fontFamily: 'inherit', border: 'none', background: '#F2F4F6', color: on ? '#191F28' : '#333D4B', boxShadow: on ? 'inset 0 0 0 1.5px #191F28' : 'none', cursor: 'pointer', whiteSpace: 'nowrap' } }; } // 켜고 끄기 — 파랑 채움 대신 회색 + 테두리 · ✓ (파란 단추는 화면에 하나 — 화면 검수 2026-11-18)
          // 크게 보기가 떠 있는 동안 아래 작은 지도 둘은 그림 한 장으로 (still) — 한 화면의 편집기 틀 지도는 셋까지라 (map/geo.jsx MAX_LIVE), 작은 지도 둘이 자리를
          //   차지한 채 「둘 다 크게 보기」 를 열면 오른쪽 (네 번째) 이 도구 없는 그림으로 떨어졌다 (사용자 2026-11-16 「왜 왼쪽만 선택 레이어 버튼이 생겨?」)
          case 'dc-import#30': return { ...mapOf(A, detA), lite: true, still: !!(s.cmpBig || s.bigOne) };
          case 'dc-import#34': return { ...mapOf(B, detB, { showFire: true }), lite: true, still: !!(s.cmpBig || s.bigOne) }; // 두 답안을 같은 레이어로 비교
          // 나란히 비교 지도: 원본 150px → 화면 높이에 맞춰 크게 (사용자 2026-11-16 「나란히 비교의 방책 지도는 크게도 못 보고」)
          case 'div#26': return { style: { display: 'flex', gap: '10px', minWidth: 0 } };
          case 'div#27': return { style: { flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '4px' } };
          case 'div#31': return { style: B ? { flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '4px' } : { display: 'none' } }; // 시안의 비교 B 칸 — B 를 고르기 전에는 숨김
          case 'span#25': return { style: { display: 'none' } }; // 「A … · B …」 한 줄 대신 아래 $after 의 고르기 칸
          case 'span#28': return B ? undefined : { style: { display: 'none' } };
          case 'div#29': return { className: 'pb-mini', ...(detA ? { title: `A · ${A.code} · 방책 ${approvedCoa(detA.submission.steps)}` } : {}), style: { height: MAP_H, position: 'relative', border: '2px solid #1957C2', borderRadius: '10px', overflow: 'hidden' } };
          case 'div#33': return { className: 'pb-mini', ...(detB ? { title: `B · ${B.code} · 방책 ${approvedCoa(detB.submission.steps)}` } : {}), style: { height: MAP_H, position: 'relative', border: '2px solid #E45600', borderRadius: '10px', overflow: 'hidden' } };
          // 등급 막대: 가운데 영역 이름 · A (파랑) 왼쪽으로 · B (주황) 오른쪽으로 — 위 지도 (A 왼쪽 · B 오른쪽) 와 같은 방향 (사용자 2026-11-16 「중심도 안 맞는댜」)
          case 'div#35': return { style: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 150px minmax(0, 1fr)', gap: '12px', alignItems: 'center', minHeight: 30, padding: '0 4px', borderRadius: 8, background: idx[0] % 2 ? 'transparent' : '#F7F8FA' } };
          case 'div#38': case 'div#41': return { style: { height: 14, width: (k === 'div#38' ? bars[idx[0]]?.aw : bars[idx[0]]?.bw) || '0%', background: k === 'div#38' ? '#1957C2' : '#E45600', borderRadius: 4, opacity: differ(idx[0]) ? 1 : 0.55 } };
          case 'div#37': return { style: { order: 0, display: 'flex', flexDirection: 'row-reverse', alignItems: 'center', gap: '6px' } };
          case 'span#36': return { style: { order: 1, fontSize: '13px', fontWeight: '700', textAlign: 'center', whiteSpace: 'nowrap', color: C.ink } };
          case 'div#40': return { style: { order: 2, display: 'flex', alignItems: 'center', gap: '6px' } };
          case 'span#39': case 'span#42': return { style: { fontFamily: "'IBM Plex Mono', monospace", fontSize: '13px', fontWeight: differ(idx[0]) ? 700 : 500, color: differ(idx[0]) ? C.ink : C.sub, width: 26, flex: 'none', textAlign: k === 'span#39' ? 'right' : 'left' } };
          case 'button#45': {
            const n = TM[idx[0]], on = !!ci && ci.tmt.includes(n);
            return { onClick: () => { if (!cur) return; self.setItem(cur, { tmt: on ? ci.tmt.filter((x) => x !== n) : [...ci.tmt, n] }); }, 'aria-pressed': on, disabled: !cur, style: { height: '40px', padding: '0 12px', borderRadius: '999px', fontSize: '13px', fontFamily: 'inherit', border: 'none', background: on ? '#191F28' : '#F2F4F6', color: on ? '#FFFFFF' : '#333D4B', fontWeight: on ? 700 : 500, cursor: cur ? 'pointer' : 'default', opacity: cur ? 1 : 0.6 } };
          }
          case 'input:예: 예비대 1개 중대 감소 · 목표 위치 변경 시 대안 방책': return field(ci?.vars, (x) => cur && self.setItem(cur, { vars: x }), !cur);
          case 'textarea:이 답안이 좋은/부족한 이유를 루브릭 항목에 연결하여 서술': return field(ci?.note, (x) => cur && self.setItem(cur, { note: x }), !cur);
          // 자료집 설정 (원본 자리 · 해설 칸 아래): 공개 범위 = 하나 고르기 묶음
          case 'section:자료 편집': return { style: { display: 'none' }, 'aria-hidden': true }; // 교관 해설 · 상황 변수 · 전술임무과업은 고른 답안 줄 아래로 옮겼다
          case 'div#50': return { style: { display: 'none' }, 'aria-hidden': true }; // 보낼 때 설정은 아래 막대로 옮겼다 (답안 해설 칸 안에 있어 답안마다 다른 설정처럼 보였다)
          case 'div#54': return { role: 'group', 'aria-label': '공개 범위', style: SEG };
          case 'button#55': return { 'aria-pressed': scope === idx[0], style: segBtn(scope === idx[0]) };
          // 단추 규칙 (2026-11-16): 분류 탭 = 하나 고르기 묶음 (아래 $after button#8) · 학습 포인트 = 회색 칩 (고른 것만 진한 바탕) · 답안 번호는 한 줄
          case 'button#8': return { style: { display: 'none' }, 'aria-hidden': true, tabIndex: -1 };
          case 'button#13': { const n = ['전체', ...P][idx[0]], on = s.pt === n; return { 'aria-pressed': on, style: { height: '40px', padding: '0 12px', borderRadius: '999px', fontSize: '13px', fontFamily: 'inherit', border: on ? '1.5px solid #3182F6' : '1px solid transparent', background: on ? '#FFFFFF' : '#F2F4F6', color: on ? '#191F28' : '#333D4B', fontWeight: on ? 700 : 500, cursor: 'pointer' } }; } // 고른 칩 = 흰 바탕 · 파란 테두리 (검은 칠이었다)
          case 'span#18': return { style: { fontSize: '14px', fontWeight: '700', whiteSpace: 'nowrap' } };
          // 자료집 포함 = 확인란 (✓) — 파란 칠 네모만 있었다 (단추 규칙 ②)
          case 'span#15': { const on = !!(c && item(c).on); return { children: on ? '✓' : '', style: { width: '24px', height: '24px', boxSizing: 'border-box', borderRadius: '6px', border: '2px solid #3182F6', background: on ? '#3182F6' : '#FFFFFF', color: '#FFFFFF', fontSize: '15px', lineHeight: '20px', textAlign: 'center', fontWeight: 700 } }; }
          case 'span#20': return { style: { padding: '1px 8px', borderRadius: '6px', fontSize: '12px', fontWeight: '600', background: KIND[kindOf(c)][1], color: KIND[kindOf(c)][2], whiteSpace: 'nowrap', flex: 'none' } };
          case 'button:학습 자료집에 추가': return { style: { display: 'none' }, 'aria-hidden': true }; // 등록 단계 없음 (체크하면 끝)
          default: return undefined;
        }
      },
      $after: (k, idx) => {
        if (k === 'div#3') return head(k);
        if (k === 'div#14') {
          const c = shown[idx[0]];
          if (!c || s.cur !== c.id || s.open !== c.id) return null; // 답안 줄을 누르면 열리고, 다시 누르거나 「접기」 로 닫힌다
          // 고른 답안에 쓰는 것을 한 곳에 (답안 줄 바로 아래) — 전에는 학습 포인트 · 선정 사유는 줄 아래, 교관 해설 · 상황 변수 · 전술임무과업은 화면 맨 아래 칸에 있어
          //   지도를 지나 내려가야 해설을 쓸 수 있었고, 어느 답안의 해설인지도 알기 어려웠다 (사용자 2026-11-17 「학습자료의 ux나 상황 변수 교관 해설.. 왜 못 골라내」).
          //   순서 = 학생이 읽는 순서: 교관 해설 (크게) → 학습 포인트 → 전술임무과업 → 선정 사유 · 상황 변수 (한 줄씩, 비워도 된다)
          const it = item(c);
          const pill = (on) => ({ height: 36, padding: '0 12px', borderRadius: 999, fontSize: 13, fontFamily: 'inherit', border: 'none', background: on ? '#191F28' : '#F2F4F6', color: on ? '#FFFFFF' : '#333D4B', fontWeight: on ? 700 : 500, cursor: 'pointer' });
          const lab = { width: 88, flex: 'none', fontSize: 13, color: C.sub, paddingTop: 9 };
          const row = { display: 'flex', alignItems: 'flex-start', gap: 10 };
          const inp = { flex: 1, minWidth: 0, height: 44, boxSizing: 'border-box', padding: '0 12px', border: `1px solid ${C.input}`, borderRadius: 10, fontSize: 14, color: C.ink, fontFamily: 'inherit', background: '#FFFFFF' };
          return (
            <div role="group" aria-label={`답안 ${c.code} 학습자료 내용`} style={{ flexShrink: 0, margin: '-2px 0 2px 54px', padding: '12px 14px', background: '#F9FAFB', border: `1px solid ${C.line}`, borderRadius: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <b style={{ flex: 1, fontSize: 14, color: C.ink }}>답안 {c.code} 에 쓰는 내용</b>
                <button type="button" onClick={() => self.setState({ open: null })} style={{ height: 36, padding: '0 12px', border: `1px solid ${C.input}`, borderRadius: 8, background: '#FFFFFF', color: C.ink, fontSize: 13, fontFamily: 'inherit', cursor: 'pointer' }}>접기 ▴</button>
              </div>
              <div style={row}>
                <span style={lab}>교관 해설</span>
                <textarea aria-label={`답안 ${c.code} 교관 해설`} rows={3} placeholder="이 답안에서 배울 점 · 고칠 점 (학생에게 그대로 보입니다)" {...field(it.note, (x) => self.setItem(c, { note: x }))}
                  style={{ ...inp, height: 'auto', minHeight: 76, padding: '10px 12px', lineHeight: 1.5, resize: 'vertical' }} />
              </div>
              <div style={row}>
                <span style={lab}>학습 포인트</span>
                <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{P.map((n) => { const on = it.points.includes(n); return <button key={n} type="button" aria-pressed={on} onClick={() => self.setItem(c, { points: on ? it.points.filter((x) => x !== n) : [...it.points, n] })} style={pill(on)}>{n}</button>; })}</span>
              </div>
              <button type="button" aria-expanded={!!s.moreF} onClick={() => self.setState({ moreF: !s.moreF })} style={{ alignSelf: 'flex-start', marginLeft: 98, height: 36, padding: '0 12px', border: 'none', borderRadius: 8, background: 'transparent', color: '#4E5968', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>
                {s.moreF ? '접기 ▴' : `더 쓰기 ▾ (전술임무과업 · 선정 사유 · 상황 변수${(it.tmt || []).length || it.reason || it.vars ? ' · 쓴 것 있음' : ''})`}
              </button>
              {s.moreF && <>
                <div style={row}>
                <span style={lab}>전술임무과업</span>
                <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{TM.map((n) => { const on = (it.tmt || []).includes(n); return <button key={n} type="button" aria-pressed={on} onClick={() => self.setItem(c, { tmt: on ? it.tmt.filter((x) => x !== n) : [...(it.tmt || []), n] })} style={pill(on)}>{n}</button>; })}</span>
                </div>
                <div style={row}>
                <span style={lab}>선정 사유</span>
                <input aria-label={`답안 ${c.code} 선정 사유`} placeholder="이 답안을 고른 이유 (비워도 됩니다)" {...field(it.reason, (x) => self.setItem(c, { reason: x }))} style={inp} />
                </div>
                <div style={row}>
                <span style={lab}>상황 변수</span>
                <input aria-label={`답안 ${c.code} 상황 변수`} placeholder="조건이 바뀌면 어떻게 달라지는지 — 예: 예비대 1개 중대 감소 시 (비워도 됩니다)" {...field(it.vars, (x) => self.setItem(c, { vars: x }))} style={inp} />
                </div>
              </>}
            </div>
          );
        }
        if (k === 'button#8' && idx && idx[0] === 2) { // 순서: 전체 후보 · 우수 사례 · 전형적 오류 (사용자 2026-11-16)
          const t = Number.isInteger(s.tab) ? s.tab : 2;
          return <span key="kinds" role="group" aria-label="후보 분류" style={SEG}>{[[2, '전체 후보'], [0, '우수 사례'], [1, '전형적 오류']].map(([i, n]) => <button key={n} type="button" aria-pressed={t === i} onClick={() => self.setState({ tab: i })} style={segBtn(t === i)}>{n}</button>)}</span>;
        }
        // 교관이 한 일이 학생에게 어떻게 가는지 한 줄로 (사용자 2026-11-16 「학습자료의 교관-학생 연결점을 모르겠어」): 후보 → 체크 → 학생에게 n건 (언제) —
        //   마지막 칸을 누르면 학생이 볼 화면 그대로. 「체크한 답안 n건」 숫자 하나로는 그것이 학생에게 가는 것인지 알 수 없었다
        if (k === 'span#10') {
          // 하는 순서 한 줄 — 숫자 칩 셋 (채점한 답안 › 체크 › 학생 공개) 은 아래 막대와 같은 말을 한 번 더 하고 있었다 (사용자 2026-11-17 「뭐가 뭔지 모르겠다」)
          const num = (n) => <b style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 20, height: 20, borderRadius: '50%', background: '#191F28', color: '#FFFFFF', fontSize: 12, marginRight: 5 }}>{n}</b>;
          return (
            <span key="flow" style={{ display: 'inline-flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', justifyContent: 'flex-end', fontSize: 13, color: '#4E5968', whiteSpace: 'nowrap' }}>
              {null /* 사용법 안내 ❶❷❸ 뺌 — 화면 문구 규칙 (검수 2026-11-18) */}
            </span>
          );
        }
        // 지도마다 「크게 보기」 (사용자 2026-11-16 「두 도식 편집기 중 어떤 거를 크게 보겠다는 겨」) — 그 답안 지도 하나만 화면 전체
        if ((k === 'dc-import#30' && A) || (k === 'dc-import#34' && B)) return <MapBigButton key="big1" onClick={() => self.setState({ bigOne: k === 'dc-import#30' ? 'a' : 'b' })} />;
        // 머리 오른쪽 「둘 다 크게 보기」 → 두 지도가 화면 반씩
        if (k === 'span#25') {
          const MapC = task.type === 'def' ? DefMap : AtkMap;
          const pane = (c, det, extra, col, tag) => (
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6, padding: 12 }}>
              <b style={{ fontSize: 15, color: col }}>{tag} · {c ? `답안 ${c.code} ${c.score} ${c.grade}` : '—'}</b>
              <div style={{ flex: 1, minHeight: 0, position: 'relative', border: `2px solid ${col}`, borderRadius: 10, overflow: 'hidden' }}>{c && <MapC {...mapOf(c, det, extra)} />}</div>
            </div>
          );
          const one = s.bigOne === 'a' ? [A, detA, {}, '#1957C2', 'A'] : s.bigOne === 'b' ? [B, detB, { showFire: true }, '#E45600', 'B'] : null;
          return [
            <span key="who" style={{ flex: 1, minWidth: 0, marginLeft: 12, fontSize: 14, color: C.sub, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{A ? <><b style={{ color: C.ink }}>답안 {A.code}</b> {A.score} {A.grade}</> : null}</span>,
            B ? <BigButton key="cmpbig" label="둘 다 크게 보기" onClick={() => self.setState({ cmpBig: true })} /> : null,
            one && one[0] ? <BigView key="oneview" title={`${one[4]} · 답안 ${one[0].code}`} task={task} onClose={() => self.setState({ bigOne: null })}>{pane(...one)}</BigView> : null,
            s.cmpBig ? <BigView key="cmpview" title="나란히 비교 · 아군 방책" task={task} onClose={() => self.setState({ cmpBig: false })}>
              {pane(A, detA, {}, '#1957C2', 'A')}{pane(B, detB, { showFire: true }, '#E45600', 'B')}
            </BigView> : null
          ];
        }
        if (k === 'span#57') return [
          // 학생에게 나갈 학습자료 (체크 + 교관 해설) 가 없으면 단추를 보이지 않는다 — 꺼진 단추가 왜 꺼졌는지 알 수 없었다 (사용자 2026-11-16 「학습 자료 없는 경우 버튼 노출 시키지마」)
          included.length ? <button key="pv" type="button" onClick={() => self.openPreview()} style={SEC}>학생 화면으로 보기</button> : null,
          // 학생에게 보내기 — 지금 체크하고 해설을 쓴 답안을 학생 학습자료로 (결과 공개 전이면 공개될 때 나간다). 보낸 것과 같으면 「보냄」 (꺼짐) · 보낼 것도 보낸 것도 없으면 단추 없음
          included.length || sentIds.size ? <button key="send" type="button" disabled={!dirty || s.saving} onClick={() => self.send()} style={{ height: 48, padding: '0 22px', borderRadius: 12, border: 'none', fontSize: 16, fontWeight: 700, fontFamily: 'inherit', whiteSpace: 'nowrap', cursor: dirty ? 'pointer' : 'default', background: dirty ? '#3182F6' : '#F2F4F6', color: dirty ? '#FFFFFF' : '#8B95A1' }}>{dirty && !included.length ? '공개 내리기' : dirty ? `학생에게 공개 (${included.length}건)` : '학생 공개됨'}</button> : null,
          s.preview ? (
            <div key="pvw" role="dialog" aria-label="학생 화면 미리보기" style={{ position: 'fixed', inset: 0, zIndex: 300, background: '#F2F4F6' }}>
              <StudentLearn preview={{ task, onClose: () => self.setState({ preview: null }), d: s.preview }} />
            </div>
          ) : null
        ];
        if (k === 'section:후보 답안' && !shown.length) {
          return <div style={{ flex: 'none', padding: '14px', textAlign: 'center', fontSize: 13, color: C.sub, background: '#FFFFFF', border: `1px dashed ${C.input}`, borderRadius: 16 }}>{cands.length ? '조건에 맞는 후보 없음' : '채점 완료 답안 없음'}</div>;
        }
        if (k === 'div#35' && idx[0] === rows.length - 1) {
          return <span style={{ fontSize: 12, color: C.sub, lineHeight: 1.5 }}>막대 = 단계별 등급 (A+ ~ F){rows.some((r) => r.shared) ? ' · 5 · 6단계는 한 영역 (비교·승인) 으로 채점해 등급이 같습니다' : ''}</span>;
        }
        return null;
      }
    };
  }, (self) => { self.cache = {}; return { L: null, data: {}, err: '', cur: null, open: null, saving: false, savedAt: '', msg: '' }; });

  class Learn extends Wired {
    // 결과 공개 뒤에는 학생과 같은 화면이 먼저 (사용자 2026-11-16 「결과 공개 후 학습자료는 교관과 학생이 동일한 화면이면 되는거 아닌가?」) —
    //   머리줄 「학습자료 편집」 을 누르면 지금의 고르기 · 해설 쓰기 화면 (공개 전에는 늘 이 화면)
    render() {
      const ctx = this.context;
      // 결과 공개 뒤에도 늘 고르는 화면: 먼저 뜨던 「학생과 같은 화면」 은 아직 공개하지 않은 체크 (초안) 까지 보여 줘, 학생에게는 없는 자료가 교관에게는 공개된 것처럼 보였다
      //   (전체 검수 2026-11-17 — 교관 화면: 답안 1건 + 해설 / 학생 화면: 「공개된 학습자료 없음」). 학생이 볼 모습은 아래 「학생 화면으로 보기」
      if (true) return super.render();
      if (ctx?.role !== 'instructor' || ctx.task?.status !== 'released' || this.state.editing) return super.render();
      if (!this.state.pub && !this.pubReq) { this.pubReq = true; api.get(`/tasks/${ctx.task.id}/learn/preview`).then((r) => { if (this.alive) this.setState({ pub: r }); }).catch((e) => { if (this.alive) this.setState({ pub: { book: [] }, msg: e.message }); }); }
      if (!this.state.pub) return null;
      // 학생에게 보낸 것이 아직 없으면 빈 화면 (「전체 없음」) 대신 바로 고르기 · 해설 쓰기 화면 (전체 검수 2026-11-17 — 교관이 「학습자료 편집」 을 찾아 눌러야 했다)
      if (!(this.state.pub.book || []).length) return super.render();
      const edit = <button type="button" onClick={() => this.setState({ editing: true })} style={{ height: 44, padding: '0 16px', border: 'none', borderRadius: 10, background: '#F2F4F6', color: '#333D4B', fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', flex: 'none' }}>학습자료 편집</button>;
      return <StudentLearn preview={{ task: ctx.task, d: this.state.pub, title: '학습자료', right: edit, onClose: () => ctx.home() }} />;
    }
    componentDidMount() { this.alive = true; this.load(); }
    componentWillUnmount() { this.alive = false; clearTimeout(this.saveT); clearTimeout(this.msgT); if (this.pending) this.save(); }
    async load() {
      const ctx = this.context;
      if (!ctx || ctx.role !== 'instructor') return;
      try {
        const L = await api.get(`/tasks/${ctx.task.id}/learn`);
        if (!this.alive) return;
        const data = L.data || {};
        this.setState({ L, data, cur: data.cur && L.candidates.some((c) => c.id === data.cur) ? data.cur : L.candidates[0]?.id ?? null }, () => this.fetchAB());
      } catch (e) { if (this.alive) this.setState({ err: e.message }); }
    }
    opt() { const o = this.state.data.opt; return Array.isArray(o) && o.length === 3 ? o : [true, true, true]; }
    itemOf(c) {
      const x = (this.state.data.items || {})[c.id] || {};
      return {
        on: x.on ?? c.candidate,
        points: Array.isArray(x.points) ? x.points : c.autoPoints || [], // 교관이 고치기 전에는 채점 결과에서 (서버 learnPoints)
        reason: x.reason || '', tmt: Array.isArray(x.tmt) ? x.tmt : [], vars: x.vars || '', note: x.note || ''
      };
    }
    // A / B: saved choice, else the best 우수 사례 and the first 전형적 오류
    ab(which) {
      const L = this.state.L, d = this.state.data;
      if (!L) return null;
      const has = (id) => L.candidates.some((c) => c.id === id);
      // 비교 UX (사용자 2026-11-17 「비교 a b는... ux 전환이 필요한듯」): 답안 줄마다 있던 「비교 · 비교 A · 비교 B」 단추를 없앴다.
      //   A = 목록에서 고른 답안 (그 답안의 방책 지도 · 단계별 등급이 늘 보인다) · B = 지도 칸 머리의 「비교할 답안」 에서 고른 답안 (없으면 지도 하나)
      const a = has(this.state.cur) ? this.state.cur : L.candidates[0]?.id ?? null;
      if (which === 'a') return a;
      return null; // 나란히 비교 없음 (사용자 2026-11-17 「생각해보니 나란히 비교는 왜 하는거지..?」) — 고른 답안의 방책 지도 · 단계별 등급 하나만
    }
    setAB(which, id) {
      const other = which === 'a' ? 'b' : 'a';
      const patch = { [which]: id };
      if (this.ab(other) === id) patch[other] = this.ab(which); // 같은 답안을 고르면 서로 바꾼다
      this.patch(patch, () => this.fetchAB());
    }
    // 「비교」 단추: 들어 있으면 빼고, 아니면 빈 쪽 (A 먼저) · 둘 다 차 있으면 먼저 고른 쪽과 바꾼다
    cmpToggle(id) {
      const a = this.ab('a'), b = this.ab('b');
      if (a === id) return this.patch({ a: -1 });
      if (b === id) return this.patch({ b: -1 });
      const slot = a == null ? 'a' : b == null ? 'b' : this.state.data.cmpOld === 'b' ? 'b' : 'a';
      this.patch({ [slot]: id, cmpOld: slot === 'a' ? 'b' : 'a' }, () => this.fetchAB());
    }
    // 학생 화면 미리보기 = 지금 체크한 그대로 (서버가 학생에게 주는 것과 같은 값)
    async openPreview() {
      try { const r = await api.get(`/tasks/${this.context.task.id}/learn/preview`); if (this.alive) this.setState({ preview: r }); } catch (e) { if (this.alive) { this.setState({ msg: e.message }); this.flash(); } }
    }
    fetchAB() {
      for (const id of [this.ab('a'), this.ab('b')]) {
        if (!id || this.cache[id]) continue;
        this.cache[id] = 'loading';
        api.get(`/submissions/${id}`).then((x) => { this.cache[id] = x; if (this.alive) this.forceUpdate(); }).catch(() => { delete this.cache[id]; });
      }
    }
    setItem(c, patch) {
      const items = { ...(this.state.data.items || {}) };
      items[c.id] = { ...this.itemOf(c), ...patch };
      // 해설을 쓰면 그 답안은 자료집에 넣는 것 — 체크가 따로라, 카드를 골라 해설만 쓴 답안은 체크가 꺼진 채 저장돼 학생에게 나가지 않았다
      //   (사용자 2026-11-16 「학습자료가 교관과 학생이 안 이어져」: 저장된 항목이 { on: false, note: '…' } 였다). 체크를 직접 끄는 것은 그대로 된다 (patch.on)
      if (patch.note !== undefined && patch.on === undefined && String(patch.note).trim()) items[c.id].on = true;
      this.patch({ items });
    }
    patch(p, cb) {
      this.setState((st) => ({ data: { ...st.data, ...p } }), cb);
      this.pending = true;
      clearTimeout(this.saveT);
      this.saveT = setTimeout(() => this.save(), 700);
    }
    // 학생에게 보내기: 남은 자동 저장을 마치고, 지금 초안을 보낸 것으로 (서버 data.sent)
    async send() {
      clearTimeout(this.saveT);
      const r = await this.save(false, true);
      if (r && this.alive) { this.setState({ msg: this.context.task.status === 'released' ? '공개했습니다 — 학생 학습자료에 바로 나옵니다' : '저장했습니다 — 결과 공개 때 학생 학습자료에 나옵니다' }); this.flash && this.flash(); }
    }
    async save(register, send) {
      const ctx = this.context;
      this.pending = false;
      if (this.alive) this.setState({ saving: true });
      try {
        const r = await api.put(`/tasks/${ctx.task.id}/learn`, { data: { ...this.state.data, cur: this.state.cur, ...(send ? { a: this.ab('a') ?? -1, b: this.ab('b') ?? -1 } : {}) }, register: !!register, send: !!send }); // 보낼 때는 지금 화면에 보이는 A · B 를 적어 보낸다 (고르지 않았으면 기본값이 보이고 있다)
        if (!this.alive) return r;
        const t = new Date();
        this.setState((st) => ({ saving: false, savedAt: `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`, L: { ...st.L, registeredAt: r.registeredAt }, data: { ...st.data, sent: r.sent || undefined } }));
        return r;
      } catch (e) {
        if (this.alive) { this.setState({ saving: false, msg: '저장하지 못했습니다. ' + e.message }); this.flash(); }
        throw e;
      }
    }
    flash() { clearTimeout(this.msgT); this.msgT = setTimeout(() => { if (this.alive) this.setState({ msg: '' }); }, 5000); }
  }
  Learn.displayName = 'Wired' + (Gen.displayName || Gen.name);
  return Learn;
}
register('InstLearn', learnOf(GenInstLearn, false));
register('DefInstLearn', learnOf(GenDefInstLearn, true));
