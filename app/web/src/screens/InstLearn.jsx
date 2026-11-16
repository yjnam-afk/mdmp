// 학습자료 큐레이션 (InstLearn / DefInstLearn) — 교관
//   후보 답안 → GET /tasks/:id/learn candidates (채점 완료 답안, 점수순)
//     분류: 치명적 오류 태그 또는 B- 미만 → 전형적 오류 · 학습자료 후보 표시 또는 A 이상 → 우수 사례 · 그 밖 → 참고 사례
//     탭(우수 사례 · 전형적 오류 · 전체 후보) · 학습 포인트 필터 · 자료집 포함 체크 · 학습 포인트 태그 / 선정 사유(누른 카드 아래 펼침)
//   나란히 비교 → A · B 두 답안의 승인 방책 도/서식 + 6개 평가 영역 등급을 5단계 막대로 환산 (A+/A→5 · B+/B→4 · B-→3 · C→2 · D/F→1)
//   자료 편집 → 선택한 답안의 전술임무과업 태그 · 상황 변수 · 교관 해설 / 공개 설정 · 공개 범위 (자료집 전체)
//   모두 learn.data에 자동 저장(PUT /tasks/:id/learn) · 「학습 자료집에 추가」 → register:true + 자료집 사본(book) · 등록 시각
import { register } from './registry.jsx';
import GenInstLearn from './gen/InstLearn.jsx';
import GenDefInstLearn from './gen/DefInstLearn.jsx';
import { wire, field } from '../dc/wire.js';
import { C, HomeLink, FrameTitle, HDR, HDR_BTN } from './common.jsx';
import { layerData } from './maps.jsx';
import { approvedCoaOf as approvedCoa } from '../data/answer.js';
import { api, mdhm } from '../data/api.js';
import { RUBRIC_DEFAULT, GRADES, PASS_INDEX } from '../../../shared/mdmp.js';
import StudentLearn from '../pages/student/Learn.jsx';

// prototype lists (공격 / 방어)
const POINTS = {
  atk: ['임무분석', '방책 차별성', '전술임무과업', '용어 · 부호', '통제수단', '도/서식 정합'],
  def: ['임무분석', '종심 · 지형 활용', '전술임무과업', '용어 · 부호', '철수 · 역습 통제', '도/서식 정합']
};
const TMT = { atk: ['점령', '확보', '격멸', '차단', '고착', '돌파', '추격'], def: ['고수', '저지', '지연', '차단', '방어', '역습', '확보'] };
const OPTS = ['학생 식별정보 제거', '교관 코멘트 포함', '교관 주석 레이어 포함'];
const SCOPES = ['교관용', '학급 공유', '교육사 전체'];
// 치명적 오류 태그 → 학습 포인트 (처음 열 때의 기본값; 교관이 고치면 그 값)
const TAG_POINT = {
  '의도–실시 불일치': '임무분석', '필수과업 누락': '임무분석', '통제수단 미설정': '통제수단', '도/서식 간 모순': '도/서식 정합',
  '경계–주전투 연계 부재': '종심 · 지형 활용', '철수 기준 미설정': '철수 · 역습 통제', '역습 조건 미설정': '철수 · 역습 통제'
};
// 영역 등급(GRADES index) → 5단계
const LEVEL = [5, 5, 4, 4, 3, 2, 1, 1];
const level = (g) => (g === null || g === undefined || !GRADES[g] ? 0 : LEVEL[g]);
const gradeIndex = (score) => [96, 92, 86, 82, 78, 70, 60, 0].findIndex((x) => score >= x);

const KIND = { good: ['우수 사례', '#DFF5EA', '#027648'], bad: ['전형적 오류', '#FFEEEE', '#8A1420'], ref: ['참고 사례', '#F2F4F6', '#333D4B'] };
export function kindOf(c) {
  if ((c.tags || []).length || gradeIndex(c.score) > PASS_INDEX) return 'bad';
  if (c.candidate || gradeIndex(c.score) <= 1) return 'good';
  return 'ref';
}

const CARD = { flexShrink: 0, borderRadius: '16px', padding: '8px 12px', display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer' };
const LIST = { flex: 'none', display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '270px', overflowY: 'auto' };
const ONE_LINE = { fontSize: '13px', lineHeight: '1.4', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' };
const hash = (t) => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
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
      'a:답안 목록': { onClick: nav(ctx, 'InstQueue'), style: HDR_BTN },
      'a:답안 평가': { onClick: nav(ctx, 'Instructor', s.cur ? { sub: s.cur } : undefined), style: HDR_BTN },
      'a:학습자료': { onClick: nav(ctx, 'InstLearn'), 'aria-current': 'page', style: { ...HDR_BTN, background: '#E8F3FF', color: '#1B64DA', fontWeight: 700 } }
    };
    // 보기 둘 (사용자 2026-11-16 「여기 ui/ux 정리는 많이도 필요하다」 · 「나란히 비교의 방책 지도는 크게도 못 보고」): 답안 고르기 (후보 · 해설) | 나란히 비교 (두 지도 크게)
    const view = s.view === 'cmp' ? 'cmp' : 'pick';
    const SEG = { flex: 'none', display: 'inline-flex', padding: 3, gap: 2, borderRadius: 10, background: '#F2F4F6' };
    const segBtn = (on) => ({ height: 38, padding: '0 14px', border: 'none', borderRadius: 8, background: on ? '#FFFFFF' : 'transparent', boxShadow: on ? '0 1px 2px rgba(0,0,0,0.08)' : 'none', color: on ? '#191F28' : '#6B7684', fontSize: 14, fontWeight: on ? 700 : 500, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' });
    const SEC = { height: 44, padding: '0 16px', border: 'none', borderRadius: 10, background: '#F2F4F6', color: '#333D4B', fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap', flex: 'none' };
    const viewSeg = <span key="view" role="group" aria-label="학습자료 보기" style={SEG}>{[['pick', '답안 고르기'], ['cmp', '나란히 비교']].map(([k, n]) => <button key={k} type="button" aria-pressed={view === k} onClick={() => self.setState({ view: k })} style={segBtn(view === k)}>{n}</button>)}</span>;
    const head = (k) => (k === 'div#3' ? [<FrameTitle key="title" title="학습자료" task={task} />, viewSeg, <HomeLink key="home" />] : undefined);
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
    const cur = byId[s.cur] || null;
    const ci = cur ? item(cur) : null;
    const det = (c) => (c && self.cache[c.id] && self.cache[c.id] !== 'loading' ? self.cache[c.id] : null);
    const detA = det(A), detB = det(B);
    const mapOf = (c, det, extraProps) => {
      const ag = c && opt[2] && c.annotations?.geo?.shapes?.length ? c.annotations.geo : null;
      return { data: det ? layerData(det.submission.overlays, approvedCoa(det.submission.steps)) : {}, extra: ag ? [{ key: 'ann', label: '교관 주석', color: '#D22030', shapes: ag.shapes, layers: ag.layers }] : undefined, lite: true, ...extraProps };
    };
    const book = self.book();
    const included = cands.filter((c) => item(c).on);
    const dirty = L.registeredAt && JSON.stringify((d.book || []).map((x) => x.sig)) !== JSON.stringify(book.map((x) => x.sig));

    const keep = ['제출 시점 버전', opt[1] && '교관 코멘트', opt[2] && '교관 주석'].filter(Boolean);
    const foot = s.msg || (
      <>
        {opt[0] ? '학생 식별정보는 자료집 저장 시 제거됩니다. ' : '학생 이름이 자료집에 함께 실립니다. '}
        {keep.length === 1 ? '제출 시점 버전이 보존됩니다.' : `제출 시점 버전과 ${keep.slice(1).join(' · ').replace(' · 교관 ', ' · ')}${keep[keep.length - 1] === '교관 코멘트' ? '가' : '이'} 함께 보존됩니다.`}
        <br />
        <span style={{ color: dirty ? C.warn : C.sub }}>
          {L.registeredAt ? `자료집 등록 ${mdhm(L.registeredAt)} · ${(d.book || []).length}건 · ${SCOPES[d.bookScope ?? scope]}${dirty ? ' · 등록 후 바뀐 내용 있음 — 다시 추가하면 갱신' : ''}` : '아직 자료집에 추가하지 않았습니다'}
          {s.saving ? ' · 저장 중…' : s.savedAt ? ` · 자동 저장 ${s.savedAt}` : ''}
        </span>
      </>
    );

    return {
      count: included.length,
      cards: shown.map((c) => {
        const it = item(c), k = KIND[kindOf(c)];
        return {
          code: c.code, score: <>{c.score}<span style={{ fontSize: 11, fontWeight: 600, marginLeft: 3, color: C.sub }}>{c.grade}</span></>,
          kind: k[0], kindBg: k[1], kindFg: k[2],
          points: it.points.length ? it.points.join(' · ') : '학습 포인트 미지정',
          reason: it.reason || (c.comment ? '채점 코멘트: ' + c.comment : '선정 사유를 입력하세요'),
          on: it.on, box: it.on ? '#3182F6' : '#FFFFFF', border: it.on ? '2px solid #3182F6' : '1px solid #E5E8EB',
          toggle: () => self.setItem(c, { on: !it.on }),
          setA: () => self.setAB('a', c.id), setB: () => self.setAB('b', c.id),
          aBg: A && A.id === c.id ? '#1957C2' : '#FFFFFF', aFg: A && A.id === c.id ? '#FFFFFF' : '#1957C2',
          bBg: B && B.id === c.id ? '#E45600' : '#FFFFFF', bFg: B && B.id === c.id ? '#FFFFFF' : '#E45600'
        };
      }),
      a: A ? { code: A.code, score: `${A.score} ${A.grade}` } : { code: '—', score: '—' },
      b: B ? { code: B.code, score: `${B.score} ${B.grade}` } : { code: '—', score: '—' },
      bars: rubric.areas.map((r, k) => {
        const la = A ? level(A.scores[k]) : 0, lb = B ? level(B.scores[k]) : 0;
        return { name: `${r.name} (${r.w})`, a: A ? (la || '—') : '', b: B ? (lb || '—') : '', aw: Math.round(la / 5 * 100) + '%', bw: Math.round(lb / 5 * 100) + '%' };
      }),
      tmt: TM.map((n) => ({ name: n })),
      opts: OPTS.map((n, i) => ({ name: n, on: opt[i], box: opt[i] ? '#3182F6' : '#FFFFFF', pick: () => { const o = opt.slice(); o[i] = !o[i]; self.patch({ opt: o }); } })),
      scopes: SCOPES.map((n, i) => ({ name: n, pick: () => self.patch({ scope: i }), bg: scope === i ? '#191F28' : '#FFFFFF', fg: scope === i ? '#FFFFFF' : '#191F28', fw: scope === i ? '700' : '500' })),
      $t: (k) => {
        // 아래 두 줄 안내 없음 — 등록 상태만 한 줄 (모바일 검수 2026-10-30)
        if (k === '학생 식별정보는 자료집 저장 시 제거됩니다. 제출 시점 버전과 교관 주석이 함께 보존됩니다.') {
          if (s.msg) return s.msg;
          // 학생이 보는 때: 결과 공개 + 공개 항목 「학습자료」 (사용자 2026-11-16 「학습자료는 뭐가 이상타?」 — 등록만 하면 바로 보이는 줄 알았다)
          const rel = task.status !== 'released' ? '결과를 공개하면 학생에게 보입니다.' : task.release?.items?.learn === false ? '결과 공개에서 학습자료가 꺼져 있어 학생에게 보이지 않습니다.' : (d.bookScope ?? scope) < 1 ? '공개 범위가 교관용이라 학생에게 보이지 않습니다.' : '학생에게 보이고 있습니다.';
          if (!L.registeredAt) return <>아직 학생 학습자료로 등록하지 않았습니다. 체크한 {included.length}건을 등록하세요.<br /><span style={{ color: '#8B95A1' }}>{rel}</span></>;
          return <>학생 학습자료 {(d.book || []).length}건 · 등록 {mdhm(L.registeredAt)} · {SCOPES[d.bookScope ?? scope]}.{dirty ? <b style={{ color: '#191F28', fontWeight: 600 }}> 체크한 {included.length}건으로 바꾸려면 갱신을 누르세요.</b> : ''}<br /><span style={{ color: '#8B95A1' }}>{rel}</span></>;
        }
        if (k === '(자산 · 작전지역이 바뀌면 방책이 어떻게 달라지는지 — 다양한 방책 사례 확보용)' || k === '(펜 필기 가능 · 학습 목표와 판단 근거 중심)') return '';
        if (k === '전술임무과업 태그') return cur ? <>전술임무과업 태그 <b style={{ color: C.ink }}>· 답안 {cur.code}</b></> : '전술임무과업 태그';
        // 단추 = 학생 학습자료로 등록 (사용자 2026-11-16 「학습자료 화면인데 학습 자료집에 추가하는 버튼은 뭐지」 — 학생 쪽 「학습자료」 화면에 보일 묶음을 정한다)
        if (k === '학습 자료집에 추가') return s.regBusy ? '등록 중…' : L.registeredAt ? '학생 학습자료 갱신' : '학생 학습자료로 등록';
        return undefined;
      },
      $el: (k, idx) => {
        if (k === 'main#6') return { className: 'g-learn g-learn-' + view + (view === 'pick' && !s.open ? ' g-learn-solo' : '') }; // 가로: 후보 | 태그 · 해설 두 칸 · 나란히 비교는 따로 된 보기 (styles.css g-learn-pick · g-learn-cmp)
        if (menu[k]) return menu[k];
        const c = idx && idx.length ? shown[idx[0]] : null;
        switch (k) {
          case 'section:비교': return cands.length ? undefined : { style: { display: 'none' }, 'aria-hidden': true }; // 후보가 없으면 나란히 비교 없음
          case 'section:후보 답안': return { style: LIST };
          // 교관 해설 칸: 시안은 flex 1 · 최소 높이 0 이라 세로 태블릿에서 0 으로 줄어 아래 선택 칩에 덮였다 (2026-10-30 태블릿 점검)
          case 'label#48': return { style: { display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '12px', color: '#4E5968', flex: '1 0 auto', minHeight: '120px' } };
          case 'div#14': {
            const it = item(c), on = s.cur === c.id;
            // 카드를 누르면 이 답안을 편집 대상(자료 편집)으로 고르고 학습 포인트 · 선정 사유 칸을 펼친다 — 다시 누르면 접기
            // (자료집 포함 · A · B 버튼은 그 동작만)
            const tap = (e) => { if (e.target.closest && e.target.closest('button')) return; self.setState({ cur: c.id, open: s.open === c.id ? null : c.id }); if (s.cur !== c.id) self.patch({ cur: c.id }); };
            return { onClick: tap, title: '눌러서 학습 포인트 · 선정 사유 편집', 'aria-current': on || undefined, style: { ...CARD, background: on ? '#E8F3FF' : '#FFFFFF', border: it.on ? '2px solid #3182F6' : on ? '1.5px solid #64A8FF' : '1px solid #E5E8EB' } }; }
          case 'span#22': return { style: { ...ONE_LINE, color: item(c).reason ? C.ink : C.sub }, title: item(c).reason || c.comment || '' };
          case 'span#21': return { style: { fontSize: '11px', color: item(c).points.length ? '#4E5968' : '#8B95A1' } };
          case 'span#10': return { style: { display: 'none' }, 'aria-hidden': true }; // 「선택 n건 …」 → 아래 $after (체크 수 · 등록 수를 같은 말로)
          case 'button:A': case 'button:B': { const ab = k === 'button:A', on = ab ? !!(A && A.id === c.id) : !!(B && B.id === c.id), col = ab ? '#1957C2' : '#E45600';
            return { 'aria-pressed': on, 'aria-label': `답안 ${c.code}를 ${ab ? 'A' : 'B'}로 비교`, style: { flex: 'none', width: '52px', height: '44px', borderRadius: '10px', fontSize: '14px', fontWeight: '700', fontFamily: 'inherit', border: 'none', background: on ? col : '#F2F4F6', color: on ? '#FFFFFF' : col, cursor: 'pointer' } }; }
          case 'dc-import#30': return { ...mapOf(A, detA), lite: true };
          case 'dc-import#34': return { ...mapOf(B, detB, { showFire: true }), lite: true }; // 두 답안을 같은 레이어로 비교
          // 나란히 비교 보기: 두 지도가 화면 반씩 크게 (예전 목록 아래 150px — 사용자 2026-11-16 「크게도 못 보고」)
          case 'div#29': return { ...(detA ? { title: `A · ${A.code} · 방책 ${approvedCoa(detA.submission.steps)}` } : {}), style: { height: view === 'cmp' ? 'max(260px, calc(100dvh / var(--z, 1) - 420px))' : '150px', position: 'relative', border: '2px solid #1957C2', borderRadius: '10px', overflow: 'hidden' } };
          case 'div#33': return { ...(detB ? { title: `B · ${B.code} · 방책 ${approvedCoa(detB.submission.steps)}` } : {}), style: { height: view === 'cmp' ? 'max(260px, calc(100dvh / var(--z, 1) - 420px))' : '150px', position: 'relative', border: '2px solid #E45600', borderRadius: '10px', overflow: 'hidden' } };
          case 'span#39': { const g = A && A.scores[idx[0]]; return { title: A && GRADES[g] ? `A 등급 ${GRADES[g][0]}` : '' }; }
          case 'span#42': { const g = B && B.scores[idx[0]]; return { title: B && GRADES[g] ? `B 등급 ${GRADES[g][0]}` : '' }; }
          case 'button#45': {
            const n = TM[idx[0]], on = !!ci && ci.tmt.includes(n);
            return { onClick: () => { if (!cur) return; self.setItem(cur, { tmt: on ? ci.tmt.filter((x) => x !== n) : [...ci.tmt, n] }); }, 'aria-pressed': on, disabled: !cur, style: { height: '40px', padding: '0 12px', borderRadius: '999px', fontSize: '13px', fontFamily: 'inherit', border: 'none', background: on ? '#191F28' : '#F2F4F6', color: on ? '#FFFFFF' : '#333D4B', fontWeight: on ? 700 : 500, cursor: cur ? 'pointer' : 'default', opacity: cur ? 1 : 0.6 } };
          }
          case 'input:예: 예비대 1개 중대 감소 · 목표 위치 변경 시 대안 방책': return field(ci?.vars, (x) => cur && self.setItem(cur, { vars: x }), !cur);
          case 'textarea:이 답안이 좋은/부족한 이유를 루브릭 항목에 연결하여 서술': return field(ci?.note, (x) => cur && self.setItem(cur, { note: x }), !cur);
          case 'div#50': case 'div#54': return { style: { display: 'none' }, 'aria-hidden': true }; // 자료집 설정 → 아래 줄 「자료집 설정 ▾」
          // 단추 규칙 (2026-11-16): 분류 탭 = 하나 고르기 묶음 (아래 $after button#8) · 학습 포인트 = 회색 칩 (고른 것만 진한 바탕) · 답안 번호는 한 줄
          case 'button#8': return { style: { display: 'none' }, 'aria-hidden': true, tabIndex: -1 };
          case 'button#13': { const n = ['전체', ...P][idx[0]], on = s.pt === n; return { 'aria-pressed': on, style: { height: '40px', padding: '0 12px', borderRadius: '999px', fontSize: '13px', fontFamily: 'inherit', border: 'none', background: on ? '#191F28' : '#F2F4F6', color: on ? '#FFFFFF' : '#333D4B', fontWeight: on ? 700 : 500, cursor: 'pointer' } }; }
          case 'span#18': return { style: { fontSize: '14px', fontWeight: '700', whiteSpace: 'nowrap' } };
          case 'span#20': return { style: { padding: '1px 8px', borderRadius: '6px', fontSize: '12px', fontWeight: '600', background: KIND[kindOf(c)][1], color: KIND[kindOf(c)][2], whiteSpace: 'nowrap', flex: 'none' } };
          case 'button:학습 자료집에 추가': return { onClick: () => self.registerBook(), disabled: s.regBusy, style: { height: '48px', padding: '0 24px', borderRadius: '10px', border: 'none', background: '#3182F6', color: '#FFFFFF', fontSize: '16px', fontWeight: '700', opacity: s.regBusy ? 0.6 : 1, whiteSpace: 'nowrap' } };
          default: return undefined;
        }
      },
      $after: (k, idx) => {
        if (k === 'div#3') return head(k);
        if (k === 'div#14') {
          const c = shown[idx[0]];
          if (!c || s.cur !== c.id || s.open !== c.id) return null;
          const it = item(c);
          return (
            <div style={{ flexShrink: 0, margin: '-2px 0 2px 54px', padding: '8px 12px', background: '#F9FAFB', border: `1px solid ${C.line}`, borderRadius: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12, color: C.sub, marginRight: 2 }}>학습 포인트</span>
                {P.map((n) => { const on = it.points.includes(n); return <button key={n} aria-pressed={on} onClick={() => self.setItem(c, { points: on ? it.points.filter((x) => x !== n) : [...it.points, n] })} style={{ height: 40, padding: '0 12px', borderRadius: 999, fontSize: 13, fontFamily: 'inherit', border: 'none', background: on ? '#191F28' : '#F2F4F6', color: on ? '#FFFFFF' : '#333D4B', fontWeight: on ? 700 : 500, cursor: 'pointer' }}>{n}</button>; })}
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: C.sub }}>
                선정 사유
                <input aria-label={`답안 ${c.code} 선정 사유`} placeholder={c.comment ? '채점 코멘트: ' + c.comment : '이 답안을 자료집에 넣는 이유'} {...field(it.reason, (x) => self.setItem(c, { reason: x }))}
                  style={{ flex: 1, height: 44, boxSizing: 'border-box', padding: '0 12px', border: `1px solid ${C.input}`, borderRadius: 10, fontSize: 14, color: C.ink }} />
              </label>
            </div>
          );
        }
        if (k === 'button#8' && idx && idx[0] === 2) {
          const t = Number.isInteger(s.tab) ? s.tab : 2;
          return <span key="kinds" role="group" aria-label="후보 분류" style={SEG}>{['우수 사례', '전형적 오류', '전체 후보'].map((n, i) => <button key={n} type="button" aria-pressed={t === i} onClick={() => self.setState({ tab: i })} style={segBtn(t === i)}>{n}</button>)}</span>;
        }
        if (k === 'span#10') return <span key="cnt" style={{ fontSize: 13, color: '#4E5968' }}>체크한 답안 <b style={{ color: '#191F28' }}>{included.length}</b>건</span>;
        if (k === 'span#57') return [
          <span key="set" style={{ position: 'relative', flex: 'none' }}>
            <button type="button" aria-haspopup="dialog" aria-expanded={!!s.setOpen} onClick={() => self.setState({ setOpen: !s.setOpen })} style={SEC}>자료집 설정 ▾</button>
            {s.setOpen && <>
              <div aria-hidden="true" onClick={() => self.setState({ setOpen: false })} style={{ position: 'fixed', inset: 0, zIndex: 40 }} />
              <div role="dialog" aria-label="자료집 설정" style={{ position: 'absolute', bottom: 52, right: 0, zIndex: 41, width: 300, padding: 12, background: '#FFFFFF', border: '1px solid #E5E8EB', borderRadius: 12, boxShadow: '0 8px 24px rgba(0,0,0,0.12)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                {OPTS.map((n, i) => <button key={n} type="button" role="menuitemcheckbox" aria-checked={!!opt[i]} onClick={() => { const o = opt.slice(); o[i] = !o[i]; self.patch({ opt: o }); }} style={{ display: 'flex', alignItems: 'center', gap: 10, height: 44, padding: '0 8px', border: 'none', borderRadius: 8, background: 'transparent', fontSize: 14, fontFamily: 'inherit', color: '#191F28', cursor: 'pointer', textAlign: 'left' }}>
                  <span aria-hidden="true" style={{ flex: 'none', width: 20, height: 20, borderRadius: 5, border: '2px solid #3182F6', background: opt[i] ? '#3182F6' : '#FFFFFF', boxSizing: 'border-box', color: '#FFFFFF', fontSize: 13, lineHeight: '16px', textAlign: 'center' }}>{opt[i] ? '✓' : ''}</span>{n}</button>)}
                <span style={{ fontSize: 13, color: '#4E5968', padding: '6px 8px 0' }}>공개 범위</span>
                <span role="group" aria-label="공개 범위" style={{ ...SEG, alignSelf: 'flex-start', marginLeft: 8 }}>{SCOPES.map((n, i) => <button key={n} type="button" aria-pressed={scope === i} onClick={() => self.patch({ scope: i })} style={segBtn(scope === i)}>{n}</button>)}</span>
              </div>
            </>}
          </span>,
          <button key="pv" type="button" disabled={!L.registeredAt} title={L.registeredAt ? '등록한 학생 학습자료를 학생 화면 그대로 봅니다' : '학생 학습자료로 등록하면 볼 수 있습니다'} onClick={() => self.setState({ preview: true })} style={{ ...SEC, opacity: L.registeredAt ? 1 : 0.5 }}>학생 화면으로 보기</button>,
          s.preview && L.registeredAt ? (
            <div key="pvw" role="dialog" aria-label="학생 화면 미리보기" style={{ position: 'fixed', inset: 0, zIndex: 300, background: '#F2F4F6' }}>
              <StudentLearn preview={{ task, onClose: () => self.setState({ preview: false }), d: { task, registeredAt: L.registeredAt, scope: d.bookScope ?? scope, rubric: L.task.rubric || RUBRIC_DEFAULT[task.type],
                book: (d.book || []).map((x) => ({ ...x, mine: false, student: d.bookOpt?.[0] === false && x.student ? { name: typeof x.student === 'string' ? x.student : String(x.student.name || '') } : undefined })) } }} />
            </div>
          ) : null
        ];
        if (k === 'section:후보 답안' && !shown.length) {
          return <div style={{ flex: 'none', padding: '14px', textAlign: 'center', fontSize: 13, color: C.sub, background: '#FFFFFF', border: `1px dashed ${C.input}`, borderRadius: 16 }}>{cands.length ? '이 조건에 맞는 후보 답안이 없습니다' : '채점 완료된 답안이 없습니다 — 답안 평가에서 채점을 마치면 후보로 올라옵니다'}</div>;
        }
        if (k === 'div#35' && idx[0] === rubric.areas.length - 1) {
          return <span style={{ fontSize: 11, color: C.sub }}>막대 = 영역 등급 5단계 환산 (A+/A→5 · B+/B→4 · B-→3 · C→2 · D/F→1 · 미채점 —){opt[2] ? ' · 지도에 교관 주석 레이어 표시' : ''}</span>;
        }
        return null;
      }
    };
  }, (self) => { self.cache = {}; return { L: null, data: {}, err: '', cur: null, open: null, saving: false, savedAt: '', regBusy: false, msg: '' }; });

  class Learn extends Wired {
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
        points: Array.isArray(x.points) ? x.points : [...new Set((c.tags || []).map((t) => TAG_POINT[t]).filter((p) => p && POINTS[this.context.task.type === 'def' ? 'def' : 'atk'].includes(p)))],
        reason: x.reason || '', tmt: Array.isArray(x.tmt) ? x.tmt : [], vars: x.vars || '', note: x.note || ''
      };
    }
    // A / B: saved choice, else the best 우수 사례 and the first 전형적 오류
    ab(which) {
      const L = this.state.L, d = this.state.data;
      if (!L) return null;
      const has = (id) => L.candidates.some((c) => c.id === id);
      if (has(d[which])) return d[which];
      const c = L.candidates;
      const a = (c.find((x) => kindOf(x) === 'good') || c[0])?.id ?? null;
      if (which === 'a') return a;
      return (c.find((x) => kindOf(x) === 'bad' && x.id !== a) || c.find((x) => x.id !== a))?.id ?? null;
    }
    setAB(which, id) {
      const other = which === 'a' ? 'b' : 'a';
      const patch = { [which]: id };
      if (this.ab(other) === id) patch[other] = this.ab(which); // 같은 답안을 고르면 서로 바꾼다
      this.patch(patch, () => this.fetchAB());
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
      this.patch({ items });
    }
    patch(p, cb) {
      this.setState((st) => ({ data: { ...st.data, ...p } }), cb);
      this.pending = true;
      clearTimeout(this.saveT);
      this.saveT = setTimeout(() => this.save(), 700);
    }
    async save(register) {
      const ctx = this.context;
      this.pending = false;
      if (this.alive) this.setState({ saving: true });
      try {
        const r = await api.put(`/tasks/${ctx.task.id}/learn`, { data: { ...this.state.data, cur: this.state.cur }, register: !!register });
        if (!this.alive) return r;
        const t = new Date();
        this.setState((st) => ({ saving: false, savedAt: `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`, L: { ...st.L, registeredAt: r.registeredAt } }));
        return r;
      } catch (e) {
        if (this.alive) { this.setState({ saving: false, msg: '저장하지 못했습니다 · ' + e.message }); this.flash(); }
        throw e;
      }
    }
    flash() { clearTimeout(this.msgT); this.msgT = setTimeout(() => { if (this.alive) this.setState({ msg: '' }); }, 5000); }
    // 자료집 항목 (등록 시 사본으로 저장): 선택한 답안의 학습 포인트 · 사유 · 태그 · 해설 + 공개 설정에 따른 코멘트 / 주석
    book() {
      const L = this.state.L;
      if (!L) return [];
      const opt = this.opt();
      return L.candidates.filter((c) => this.itemOf(c).on).map((c) => {
        const it = this.itemOf(c);
        const x = { id: c.id, code: c.code, score: c.score, grade: c.grade, kind: KIND[kindOf(c)][0], points: it.points, reason: it.reason, tmt: it.tmt, vars: it.vars, note: it.note, scores: c.scores, tags: c.tags };
        if (opt[1]) x.comment = c.comment;
        if (opt[2]) x.annotations = c.annotations;
        x.sig = hash(JSON.stringify([x, opt, this.state.data.scope ?? 1])); // 등록 후 바뀐 내용 확인용
        return x;
      });
    }
    async registerBook() {
      const L = this.state.L;
      if (!L || this.state.regBusy) return;
      const book = this.book();
      if (!book.length) { this.setState({ msg: '자료집에 넣을 답안을 체크하세요 (왼쪽 상자)' }); this.flash(); return; }
      this.setState({ regBusy: true });
      clearTimeout(this.saveT);
      try {
        const opt = this.opt();
        // 제출 시점 버전: 각 답안의 승인 방책 도/서식을 그대로 사본으로 · 식별정보 제거를 끄면 이름도 함께
        const dets = await Promise.all(book.map((x) => (this.cache[x.id] && this.cache[x.id] !== 'loading' ? this.cache[x.id] : api.get(`/submissions/${x.id}`))));
        dets.forEach((d, i) => {
          if (!this.cache[book[i].id] || this.cache[book[i].id] === 'loading') this.cache[book[i].id] = d;
          const coa = approvedCoa(d.submission.steps);
          book[i].coa = coa;
          book[i].map = layerData(d.submission.overlays, coa);
          book[i].submittedAt = d.submission.submittedAt;
          if (!opt[0] && d.submission.student) book[i].student = d.submission.student.name;
        });
        const scope = Number.isInteger(this.state.data.scope) ? this.state.data.scope : 1;
        await new Promise((res) => this.setState((st) => ({ data: { ...st.data, book, bookScope: scope, bookOpt: opt } }), res));
        await this.save(true);
        if (this.alive) { this.setState({ regBusy: false, msg: `학습 자료집에 ${book.length}건을 추가했습니다 · 공개 범위 ${SCOPES[scope]}` }); this.flash(); }
      } catch (e) {
        if (this.alive) { this.setState({ regBusy: false, msg: '자료집에 추가하지 못했습니다 · ' + e.message }); this.flash(); }
      }
    }
  }
  Learn.displayName = 'Wired' + (Gen.displayName || Gen.name);
  return Learn;
}
register('InstLearn', learnOf(GenInstLearn, false));
register('DefInstLearn', learnOf(GenDefInstLearn, true));
