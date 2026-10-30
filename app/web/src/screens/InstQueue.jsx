// 답안 목록 · 진행 현황 (InstQueue / DefInstQueue) — 교관
//   머리글 · 상단 메뉴 → 이 과제 [code] title, 답안 목록 / 답안 평가 / 학습자료 (nav)
//   진행 현황 4칸 → GET /tasks/:id/queue counts (제출 n / 전체 · 채점 완료 · 채점 중 · 2차 채점 필요)
//   필터 7종 · 블라인드 채점(답안 코드로 표시, 단말에 기억) · 답안 행(제출 시각 · 소요(분) · 단계별 필수 산출물 1~7 ·
//   상태 · 점수/등급) → queue rows; 산출물이 빠진 단계는 속 빈 황색 점 + 이름 아래 사유
//   점수 분포 · 평균 → 채점 완료 답안 / 선택 답안 미리보기 → GET /submissions/:id 의 승인 방책 도/서식
//   평가 시작 · 다음 미채점 답안 → 답안 평가(sub) / 루브릭 편집 → 팝업 → PUT /tasks/:id/rubric
//   2차 채점 표본 → 2차 채점 요청 답안 수 · 2차 채점 완료분의 영역 등급 일치도
//   모범답안 (footer, after 루브릭 편집) → the task's 답안지 in the student 1~7단계 screens (/k/:id/…) · 작성 항목 n / 28 —
//   the AI compares each answer with it; it can be written before or after 배포
import { useEffect, useState } from 'react';
import { register } from './registry.jsx';
import GenInstQueue from './gen/InstQueue.jsx';
import GenDefInstQueue from './gen/DefInstQueue.jsx';
import { wire, field } from '../dc/wire.js';
import { C, HomeLink, InstLinks } from './common.jsx';
import { layerData } from './maps.jsx';
import { api, hhmm } from '../data/api.js';
import { RUBRIC_DEFAULT } from '../../../shared/mdmp.js';

// 모범답안 (답안지 · 학생 답안 양식) — progress from GET /tasks/:id/keysub, opens /k/:id/Main
function KeyButton({ taskId }) {
  const [sub, setSub] = useState(null);
  useEffect(() => { api.get(`/tasks/${taskId}/keysub`).then((r) => setSub(r.submission)).catch(() => {}); }, [taskId]);
  const prog = sub?.progress || [];
  const have = prog.reduce((n, p) => n + p.have, 0), req = prog.reduce((n, p) => n + p.req, 0);
  return (
    <a href={`/k/${taskId}/Main`} onClick={() => { try { sessionStorage.setItem('mdmp.keyBack.' + taskId, `/i/${taskId}/InstQueue`); } catch { /* 비공개 창 */ } }} style={{ height: 48, padding: '0 16px', boxSizing: 'border-box', borderRadius: 8, border: '1px solid #4A6B2F', background: '#F1F5EC', color: '#2A3F1A', fontSize: 15, fontWeight: 600, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 8 }}>
      모범답안{sub && <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 12, fontWeight: 500 }}>{have}/{req}</span>}
    </a>
  );
}

const BLIND_KEY = 'mdmp.inst.blind';
const readBlind = () => { try { const v = localStorage.getItem(BLIND_KEY); return v === null ? true : v === '1'; } catch { return true; } };
const writeBlind = (on) => { try { localStorage.setItem(BLIND_KEY, on ? '1' : '0'); } catch { /* storage blocked */ } };

const CHIP = { '완료': ['#DCE7D0', '#2A3F1A'], '채점 중': ['#F6E7C8', '#7A4700'], '미채점': ['#E2E6DF', '#3D4640'], '2차 필요': ['#FBE9E7', '#8C1D17'] };
const BINS = [['~59', 0, 59, '#B3261E'], ['60s', 60, 69, '#C98A1A'], ['70s', 70, 79, '#8DA879'], ['80s', 80, 89, '#4A6B2F'], ['90~', 90, 999, '#2A3F1A']];
// prototype styles copied where an element needs one more property (list scroll · sticky head · rows that must not shrink)
const LIST_STYLE = { flex: 'none', background: '#FFFFFF', border: '1px solid #D3D8D0', borderRadius: '12px', padding: '8px 10px 10px', display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '533px', overflowY: 'auto', boxSizing: 'border-box' };
// 열: 답안 · 제출 · 소요 · 단계 점 · 상태 · 점수 — 시안 폭 (150 · 58 · 54 · 96 · 70) 은 태블릿 가로 (목록 칸 ~650px) 에서 점수가 잘렸다
const COLS = '136px 52px 44px minmax(0, 1fr) 84px 44px';
const HEAD_STYLE = { display: 'grid', gridTemplateColumns: COLS, gap: '8px', padding: '0 8px', fontSize: '11px', fontWeight: '600', color: '#59625C', position: 'sticky', top: '-8px', zIndex: 1, background: '#FFFFFF', boxShadow: '0 -8px 0 #FFFFFF, 0 4px 0 #FFFFFF', flexShrink: 0 };
const ROW_STYLE = { height: '58px', flexShrink: 0, display: 'grid', gridTemplateColumns: COLS, gap: '8px', alignItems: 'center', padding: '0 8px', borderRadius: '8px', textAlign: 'left' };
const DOT = (bad) => ({ width: '16px', height: '16px', boxSizing: 'border-box', borderRadius: '50%', background: bad ? '#FFFFFF' : '#4A6B2F', border: `2px solid ${bad ? '#B8860B' : '#4A6B2F'}`, flex: 'none' });

// 승인된 방책 (5·6단계 결심 → 건의 → 4단계 분석 방책 → 1)
export function approvedCoa(steps = {}) {
  const pick = (s) => { const m = String(s || '').match(/방책\s*(\d)/); return m ? m[1] : null; };
  return pick(steps.dec?.decision) || pick(steps.dec?.recommend) || (steps.war?.coa ? String(steps.war.coa) : null) || '1';
}
// short reason under the name: one step → 「n단계 산출물 k종 미작성」, more → 「3·4·6단계 산출물 미작성」
function weakNote(progress = []) {
  const w = progress.filter((p) => p.have < p.req);
  if (!w.length) return '';
  return w.length === 1 ? `${w[0].n}단계 산출물 ${w[0].req - w[0].have}종 미작성` : `${w.map((p) => p.n).join('·')}단계 산출물 미작성`;
}
const nav = (ctx, screen, q) => (e) => { if (e) e.preventDefault(); ctx.nav(screen, q); };

// ── 루브릭 편집 팝업
const inp = { boxSizing: 'border-box', border: `1px solid ${C.input}`, borderRadius: 8, fontSize: 14, color: C.ink, background: '#FFFFFF', fontFamily: 'inherit' };
const btn = (primary) => ({ height: 48, padding: '0 18px', borderRadius: 8, fontSize: 15, fontWeight: primary ? 700 : 500, border: primary ? 'none' : `1px solid ${C.input}`, background: primary ? C.green : '#FFFFFF', color: primary ? '#FFFFFF' : C.ink });
function RubricDialog({ self, task }) {
  const d = self.state.rub;
  if (!d) return null;
  const set = (patch) => self.setState({ rub: { ...self.state.rub, ...patch }, rubErr: '' });
  const setArea = (i, patch) => { const a = d.areas.map((x, k) => (k === i ? { ...x, ...patch } : x)); set({ areas: a }); };
  const sum = d.areas.reduce((x, a) => x + (Number.isInteger(a.w) ? a.w : 0), 0);
  const addTag = () => { const t = (d.newTag || '').trim(); if (!t) return; if (d.fatal.includes(t)) return set({ newTag: '' }); if (d.fatal.length >= 12) return self.setState({ rubErr: '치명적 오류 태그는 12개까지입니다' }); set({ fatal: [...d.fatal, t], newTag: '' }); };
  const save = async () => {
    if (d.areas.some((a) => !a.name.trim())) return self.setState({ rubErr: '평가 영역 이름을 모두 입력하세요' });
    if (d.areas.some((a) => !Number.isInteger(a.w) || a.w < 0)) return self.setState({ rubErr: '가중치는 0 이상의 정수입니다' });
    if (sum !== 100) return self.setState({ rubErr: `가중치 합계가 ${sum}입니다 — 100으로 맞추세요` });
    self.setState({ rubBusy: true, rubErr: '' });
    try {
      await api.put(`/tasks/${task.id}/rubric`, { areas: d.areas, fatal: d.fatal });
      self.setState({ rub: null, rubBusy: false, msg: '루브릭을 저장했습니다 · 채점 완료 답안의 총점도 새 가중치로 다시 계산됩니다' });
      self.flash();
      self.load();
    } catch (e) { self.setState({ rubBusy: false, rubErr: e.message }); }
  };
  const def = RUBRIC_DEFAULT[task.type] || RUBRIC_DEFAULT.atk;
  return (
    <div role="dialog" aria-modal="true" aria-label="루브릭 편집" onClick={(e) => { if (e.target === e.currentTarget && !self.state.rubBusy) self.setState({ rub: null }); }}
      style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(31,42,36,0.45)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', paddingTop: 70, fontFamily: "'IBM Plex Sans KR', sans-serif", color: C.ink }}>
      <div style={{ width: 720, maxHeight: 'calc(100dvh / var(--z, 1) - 100px)', overflowY: 'auto', boxSizing: 'border-box', background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 12, padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 10, boxShadow: '0 12px 32px rgba(0,0,0,0.25)' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: 18, flex: 1 }}>루브릭 편집</h2>
          <span style={{ fontSize: 12, color: C.sub }}>과제 [{task.code}] {task.title} · 평가 영역 6개 · 가중치 합계 100</span>
        </div>
        {d.areas.map((a, i) => (
          <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr 96px', gap: 6, padding: '8px 10px', border: `1px solid ${C.line}`, borderRadius: 8, background: '#FAFBF8' }}>
            <input aria-label={`평가 영역 ${i + 1} 이름`} {...field(a.name, (x) => setArea(i, { name: x }))} style={{ ...inp, height: 44, padding: '0 10px', fontWeight: 600 }} />
            <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, color: C.sub }}>
              <input aria-label={`평가 영역 ${i + 1} 가중치`} inputMode="numeric" value={Number.isInteger(a.w) ? String(a.w) : ''} onChange={(e) => { const t = e.target.value.replace(/[^0-9]/g, ''); setArea(i, { w: t === '' ? null : Math.min(100, Number(t)) }); }}
                style={{ ...inp, height: 44, width: 64, padding: '0 8px', textAlign: 'right', fontFamily: "'IBM Plex Mono', monospace", fontSize: 15, fontWeight: 700 }} />점
            </label>
            <textarea aria-label={`평가 영역 ${i + 1} 설명`} rows={2} {...field(a.desc, (x) => setArea(i, { desc: x }))} placeholder="평가 기준 · 확인할 산출물" style={{ ...inp, gridColumn: '1 / -1', padding: '6px 10px', fontSize: 13, resize: 'none', lineHeight: 1.4 }} />
          </div>
        ))}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
          <span style={{ flex: 1, color: C.sub }}>가중치는 영역 등급 환산점에 곱해 총점(100)을 냅니다.</span>
          <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontWeight: 700, color: sum === 100 ? C.green : C.red }}>합계 {sum} / 100</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, borderTop: `1px solid ${C.line}`, paddingTop: 10 }}>
          <span style={{ fontSize: 14, fontWeight: 700 }}>치명적 오류 태그 <span style={{ fontSize: 12, fontWeight: 400, color: C.sub }}>(붙으면 등급 상한 B- · 최대 12개)</span></span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {d.fatal.map((t) => (
              <span key={t} style={{ display: 'flex', alignItems: 'center', gap: 2, height: 44, padding: '0 4px 0 12px', borderRadius: 999, background: '#FBE9E7', color: C.red, fontSize: 13, fontWeight: 600 }}>
                {t}
                <button aria-label={`${t} 삭제`} onClick={() => set({ fatal: d.fatal.filter((x) => x !== t) })} style={{ width: 36, height: 36, borderRadius: 999, border: 'none', background: 'transparent', color: C.red, fontSize: 18 }}>×</button>
              </span>
            ))}
            {!d.fatal.length && <span style={{ fontSize: 13, color: C.sub }}>태그 없음</span>}
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <input aria-label="새 치명적 오류 태그" placeholder="예: 예비대 운용 계획 부재" {...field(d.newTag, (x) => set({ newTag: x }))} onKeyDown={(e) => { if (e.key === 'Enter') addTag(); }} style={{ ...inp, flex: 1, height: 44, padding: '0 12px' }} />
            <button onClick={addTag} style={{ ...btn(false), height: 44 }}>태그 추가</button>
          </div>
        </div>
        {self.state.rubErr && <span role="alert" style={{ fontSize: 13, color: C.red }}>{self.state.rubErr}</span>}
        <div style={{ display: 'flex', gap: 8, borderTop: `1px solid ${C.line}`, paddingTop: 10 }}>
          <button onClick={() => set({ areas: def.areas.map((a) => ({ ...a })), fatal: def.fatal.slice() })} style={btn(false)}>기본값으로</button>
          <span style={{ flex: 1 }} />
          <button onClick={() => self.setState({ rub: null, rubErr: '' })} disabled={self.state.rubBusy} style={btn(false)}>취소</button>
          <button onClick={save} disabled={self.state.rubBusy} style={{ ...btn(true), opacity: self.state.rubBusy ? 0.6 : 1 }}>{self.state.rubBusy ? '저장 중…' : '루브릭 저장'}</button>
        </div>
      </div>
    </div>
  );
}

function queueOf(Gen, def) {
  const Wired = wire(Gen, (self, v) => {
    const ctx = self.context;
    if (!ctx || ctx.role !== 'instructor') return {};
    const { task } = ctx;
    const s = self.state;
    const q = s.q;
    const head = `교관 모드 · 과제 [${task.code}] ${task.title}`;
    const menu = {
      'a:답안 목록': { onClick: nav(ctx, 'InstQueue') },
      'a:답안 평가': { onClick: nav(ctx, 'Instructor', s.selId ? { sub: s.selId } : undefined) },
      'a:학습자료': { onClick: nav(ctx, 'InstLearn') }
    };
    const titleText = { '교관 모드 · 과제 [A-03] 대대 공격': head, '교관 모드 · 과제 [D-02] 대대 방어': head };
    if (!q) {
      // loading / error: the prototype's sample rows are not shown
      return {
        tiles: v.tiles.map((t) => ({ ...t, value: '…' })), rows: [], bins: v.bins.map((b) => ({ ...b, n: '', h: '0%' })), avg: '—', sel: { name: '답안', code: '—' },
        $t: (k) => titleText[k] ?? (k === '2차 채점 표본 3건 · 평가자 간 일치도 계산에 사용' ? (s.err || '답안 목록을 불러오는 중…') : k === '점수 분포 (채점 완료 12)' ? '점수 분포' : undefined),
        $el: (k) => menu[k] || (k === 'dc-import#46' ? { data: {} } : undefined)
      };
    }
    const rows = q.rows;
    const c = q.counts;
    const blind = s.blind;
    const nameOf = (r) => (blind || !r.student ? '답안 ' + r.code : r.student.name);
    const match = (r) => s.f === '전체' || r.status === s.f || (s.f === '학습자료 후보' && r.candidate) || (s.f === '단계 부실' && r.weak.length > 0);
    const shown = rows.filter(match);
    const sel = rows.find((r) => r.id === s.selId) || null;
    const done = rows.filter((r) => r.status === '완료' && r.score !== null);
    const dist = BINS.map((b) => done.filter((r) => r.score >= b[1] && r.score <= b[2]).length);
    const mx = Math.max(1, ...dist);
    const avg = done.length ? Math.round(done.reduce((x, r) => x + r.score, 0) / done.length) : '—';
    const detail = sel && self.cache[sel.id];
    const coa = detail ? approvedCoa(detail.submission.steps) : null;

    // 2차 채점 표본 · 평가자 간 일치도 (영역 등급이 같은 비율, 2차 채점이 끝난 표본 기준)
    const sample = rows.filter((r) => r.secondReq);
    const pairs = sample.map((r) => self.cache[r.id]).filter((d) => d && d.second && d.second.done && d.grade);
    let same = 0, cmp = 0;
    for (const d of pairs) for (const [k, g] of Object.entries(d.grade.scores || {})) { const g2 = d.second.scores?.[k]; if (g === null || g === undefined || g2 === null || g2 === undefined) continue; cmp += 1; if (g === g2) same += 1; }
    const note = s.msg || (!sample.length ? '' // 설명 문장 없음 (모바일 검수 2026-10-30)
      : pairs.length && cmp ? `2차 채점 ${sample.length}건 · 일치도 ${Math.round(same / cmp * 100)}%`
        : `2차 채점 ${sample.length}건`);

    const nextUngraded = () => {
      const r = rows.find((x) => x.status === '미채점');
      if (r) ctx.nav('Instructor', { sub: r.id });
      else { self.setState({ msg: '남은 미채점 답안이 없습니다' }); self.flash(); }
    };
    const openRubric = () => {
      const rb = q.task.rubric || RUBRIC_DEFAULT[task.type];
      self.setState({ rub: { areas: rb.areas.map((a) => ({ name: a.name, w: a.w, desc: a.desc || '' })), fatal: (rb.fatal || []).slice(), newTag: '' }, rubErr: '' });
    };

    return {
      tiles: [
        { label: '제출', value: `${c.submitted} / ${c.total}`, color: '#1A211D' },
        { label: '채점 완료', value: String(c.done), color: '#2A3F1A' },
        { label: '채점 중', value: String(c.grading), color: '#9A5B00' },
        { label: '2차 채점 필요', value: String(c.second), color: '#8C1D17' }
      ],
      blind, blindBox: blind ? '#4A6B2F' : '#FFFFFF',
      toggleBlind: () => { writeBlind(!blind); self.setState({ blind: !blind }); },
      rows: shown.map((r) => {
        const on = r.id === s.selId;
        const miss = weakNote(r.progress);
        const ch = CHIP[r.status] || CHIP['미채점'];
        return {
          id: r.id, row: r,
          name: nameOf(r), note: miss || (r.candidate ? '학습자료 후보' : (r.secondReq ? '2차 채점 요청' : '')), noteColor: miss ? '#9A5B00' : '#3E5A27',
          time: hhmm(r.submittedAt), min: r.minutes ?? '—',
          dots: r.progress.map((p) => (p.have < p.req ? { bg: '#FFFFFF', bd: '#B8860B' } : { bg: '#4A6B2F', bd: '#4A6B2F' })),
          status: r.status, chipBg: ch[0], chipFg: ch[1],
          score: r.score === null ? '—' : <>{r.score}{r.grade && <span style={{ fontSize: 11, fontWeight: 600, marginLeft: 3, color: C.sub }}>{r.grade.replace('(상한)', '')}</span>}</>,
          pick: () => self.pick(r.id),
          bg: on ? '#F1F5EC' : '#FFFFFF', border: on ? '2px solid #4A6B2F' : '1px solid #E2E6DF'
        };
      }),
      avg,
      bins: BINS.map((b, i) => ({ label: b[0], n: dist[i], h: Math.round(dist[i] / mx * 100) + '%', c: b[3] })),
      sel: sel ? { name: blind || !sel.student ? '답안' : sel.student.name, code: sel.code + (coa ? ` · 방책 ${coa}` : '') } : { name: '답안', code: '—' },
      $t: (k) => {
        if (titleText[k]) return titleText[k];
        if (k === '점수 분포 (채점 완료 12)') return `점수 분포 (채점 완료 ${done.length})`;
        if (k === '단계별 필수 산출물 (1~7)') return '단계별 산출물'; // 머리가 두 줄로 접혔다 (태블릿 점검)
        if (k === '2차 채점 표본 3건 · 평가자 간 일치도 계산에 사용') return note;
        return undefined;
      },
      $el: (k, idx) => {
        if (k === 'main#6') return { className: 'g-queue' }; // 가로: 목록 | 점수 분포 · 미리보기 두 칸이 화면을 채움 (styles.css)
        if (menu[k]) return menu[k];
        switch (k) {
          case 'section:제출 답안 목록': return { style: LIST_STYLE };
          case 'div#14': return { style: HEAD_STYLE };
          case 'button#21': { const r = shown[idx[0]]; const on = r && r.id === s.selId; return { style: { ...ROW_STYLE, background: on ? '#F1F5EC' : '#FFFFFF', border: on ? '2px solid #4A6B2F' : '1px solid #E2E6DF' }, 'aria-pressed': on, 'aria-label': r ? `${nameOf(r)} · ${r.status}` : undefined }; }
          case 'span#24': { const r = shown[idx[0]]; return r && r.weak.length ? { title: r.weak.join('\n') } : undefined; }
          case 'span#28': { const r = shown[idx[0]]; const p = r && r.progress[idx[1]]; return p ? { style: DOT(p.have < p.req), title: `${p.n}단계 ${p.name} · 필수 산출물 ${p.have} / ${p.req}` } : undefined; }
          case 'span#30': { const r = shown[idx[0]]; return r && r.grade && r.grade.includes('(상한)') ? { title: '치명적 오류 태그 — 등급 상한 B- 적용' } : undefined; }
          case 'dc-import#46': return { data: detail ? layerData(detail.submission.overlays, coa) : {}, lite: true }; // 작은 미리보기 칸: 편집기 도구줄 없이 지도만 (태블릿 점검 — 도구줄이 칸 밖으로 잘렸다)
          // 답안이 없으면 누를 수 없게 (모바일 검수 2026-10-30) · 채점 완료가 없으면 점수 분포 칸 없음
          case 'section#32': return done.length ? undefined : { style: { display: 'none' }, 'aria-hidden': true };
          case 'a:평가 시작': return { onClick: nav(ctx, 'Instructor', sel ? { sub: sel.id } : undefined), 'aria-disabled': !sel, ...(!sel ? { style: { flex: 'none', height: '48px', boxSizing: 'border-box', borderRadius: '8px', background: '#4A6B2F', color: '#FFFFFF', padding: '0 20px', display: 'inline-flex', alignItems: 'center', textDecoration: 'none', fontWeight: 700, opacity: 0.4, pointerEvents: 'none' } } : {}) };
          // 주 단추 = 학생 화면 · 다른 교관 화면과 같은 초록 (시안은 검정 — 교관 2026-10-30 「단추 색 · 모양 통일」)
          case 'a:다음 미채점 답안': { const st = { height: '48px', padding: '0 24px', boxSizing: 'border-box', borderRadius: '8px', background: '#4A6B2F', color: '#FFFFFF', fontSize: '16px', fontWeight: 700, textDecoration: 'none', display: 'flex', alignItems: 'center' };
            return { onClick: (e) => { e.preventDefault(); nextUngraded(); }, style: rows.length ? st : { ...st, opacity: 0.4, pointerEvents: 'none' }, ...(!rows.length ? { 'aria-disabled': true } : {}) }; }
          case 'button:루브릭 편집': return { onClick: openRubric, 'aria-haspopup': 'dialog' };
          default: return undefined;
        }
      },
      $after: (k) => {
        if (k === 'div#3') return [<InstLinks key="lead" id={task.id} part="lead" />, <HomeLink key="home" />];
        if (k === 'a:학습자료') return <InstLinks key="tail" id={task.id} part="tail" />;
        if (k === 'button:루브릭 편집') return <KeyButton key="key" taskId={task.id} />;
        if (k === 'div#1' && s.rub) return <RubricDialog self={self} task={{ ...task, ...(q.task || {}) }} />;
        return null;
      }
    };
  }, (self, props, ctx) => { self.cache = {}; return { blind: readBlind(), q: null, err: '', selId: ctx?.params?.sub ? Number(ctx.params.sub) : null, rub: null, rubErr: '', rubBusy: false, msg: '' }; });

  class Queue extends Wired {
    componentDidMount() {
      this.alive = true;
      this.load();
      this.timer = setInterval(() => { if (!this.state.rub) this.load(); }, 30000);
    }
    componentWillUnmount() { this.alive = false; clearInterval(this.timer); clearTimeout(this.msgT); }
    flash() { clearTimeout(this.msgT); this.msgT = setTimeout(() => { if (this.alive) this.setState({ msg: '' }); }, 4000); }
    async load() {
      const ctx = this.context;
      if (!ctx || ctx.role !== 'instructor') return;
      try {
        const q = await api.get(`/tasks/${ctx.task.id}/queue`);
        if (!this.alive) return;
        const selId = q.rows.some((r) => r.id === this.state.selId) ? this.state.selId : (q.rows.find((r) => r.status === '미채점') || q.rows[0])?.id ?? null;
        this.setState({ q, err: '', selId });
        // 2차 채점 표본은 1·2차 채점 등급을 비교하려고 상세를 받는다 (목록을 새로 받을 때마다)
        for (const r of q.rows) if (r.secondReq) this.detail(r.id, true);
        if (selId) this.detail(selId);
      } catch (e) { if (this.alive) this.setState({ err: e.message }); }
    }
    async detail(id, refresh) {
      if (this.cache[id] && !refresh) return;
      try {
        const d = await api.get(`/submissions/${id}`);
        this.cache[id] = d;
        if (this.alive) this.forceUpdate();
      } catch { /* preview stays empty */ }
    }
    pick(id) {
      this.setState({ selId: id });
      this.detail(id);
    }
  }
  Queue.displayName = 'Wired' + (Gen.displayName || Gen.name);
  return Queue;
}
register('InstQueue', queueOf(GenInstQueue, false));
register('DefInstQueue', queueOf(GenDefInstQueue, true));
