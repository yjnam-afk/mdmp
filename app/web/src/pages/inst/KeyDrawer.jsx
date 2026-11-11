// 답안지 (모범답안) 서랍 — 과제 출제 3단계 산출물에서 학생 화면으로 가지 않고 그 자리에서 쓴다 (교관 2026-10-28 「학생화면 다녀오는 수밖에 없네」).
// 저장 모양은 학생 답안지와 똑같다 (is_key 제출의 steps.<rcv|msn|coa|war|dec|ord> — shared/mdmp.js answerItems 가 읽는 칸): 글 칸은 여기서,
// 표 · 지도 꼴 (과업 목록 · 전투력 비교 · 작전의 틀 · 기록표 · 평가요소 · 부록 도/서식) 은 「학생 화면에서 쓰기」로.
// 저장: PUT /submissions/:id/steps { key, data } (칸을 벗어날 때 · 0.8 s 뒤) → onSaved(progress) 로 진행 n/m 갱신
import { useEffect, useRef, useState } from 'react';
import { api } from '../../data/api.js';
import { C } from '../ui.jsx';
import { DTPick } from '../../screens/Main.jsx';

// 방책 = 답안지에서 만든 방책 (steps.coa.coas — 학생처럼 3단계에서 「+」 로 늘린다, 최대 5)
const coasOf = (steps) => { const c = steps?.coa?.coas; return Array.isArray(c) && c.length ? c.map(String) : ['1', '2', '3']; };
// 단계 → 저장 키 · 칸 [경로, 이름, 꼴 (short · text · check · dt = 학생과 같은 날 · 시각 고르기 · coa · ro = 읽기 전용)] · 학생 화면에서만 쓰는 항목 — 학생 화면이 저장하는 칸 그대로
const ACTS = ['참모·주요직위자 현상황 고지', '현행작전평가', '최초 상황평가']; // 학생 1단계 주요 활동 글자 그대로
const FIELDS = {
  // 1단계: 학생 화면은 현상황 고지 · 현행작전평가 · 최초 상황평가가 체크 (rcv.acts) — 시각 칸은 학생과 같은 날 · 시각 고르기
  1: { key: 'rcv', items: () => [...ACTS.map((n, i) => [`acts.${i}`, n, 'check']), ['guide', '지휘관 최초 계획지침', 'text'], ['tRecv', '최초 시간사용계획 · 명령 수령 시각', 'dt'], ['tH', 'H시 (작전 개시 · 방어 준비 완료)', 'dt'], ['tIssue', '작전명령 하달 시각 (대대 계획 마감)', 'dt'], ['wnoMission', '준비명령 · 임무', 'short'], ['wnoOrder', '준비명령 · 지시 사항', 'text']] },
  2: { key: 'msn', items: () => [['who', '재기술 임무 · 누가', 'short'], ['when', '언제', 'short'], ['where', '어디서', 'short'], ['what', '무엇을', 'short'], ['why', '왜', 'short'], ['problem', '문제규정', 'text'], ['must', '제한사항 · 준수', 'text'], ['mustNot', '제한사항 · 금지', 'text'], ['facts', '사실 · 가정', 'text'], ['intent', '최초 지휘관 의도', 'text'], ['guide2', '계획지침', 'text'], ['ccir', 'CCIR · EEFI', 'text']], only: ['과업 목록 (명시 · 묵시 · 필수)'] },
  3: { key: 'coa', items: (coas) => coas.map((k) => [`concept.${k}`, `방책 ${k} 작전개념`, 'text']), only: ['상대적 전투력 비교', '작전의 틀', '도/서식'] },
  4: { key: 'war', items: (coas) => coas.map((k) => [`revised.${k}`, `보완된 방책 ${k}`, 'text']), only: ['행동–대응–역대응 기록표', '통합전투력운용도표', '통합화력운용도표', '통합지속지원도표'] },
  5: { key: 'dec', items: (coas) => [...coas.flatMap((k) => [[`pros.${k}.pro`, `방책 ${k} 장점`, 'text'], [`pros.${k}.con`, `방책 ${k} 단점`, 'text']]), ['recommend', '건의 방책 · 근거', 'text']], only: ['평가요소 · 가중치 비교표'] },
  6: { key: 'dec', items: (coas) => [['approved', '승인 방책', 'coa'], ['decision', '지휘관 결심', 'text'], ['adjust', '조정 · 보완된 방책 사항', 'text']] },
  // 7단계: 학생은 작전명령서 편집기 (steps.ord.doc) 에서 쓰고 칸은 그 문서에서 뽑힌다 — 여기서는 읽기만 (편집기는 「학생 화면에서 쓰기」)
  7: { key: 'ord', items: () => [['sitEnemy', '1. 상황 가. 적군', 'ro'], ['sitOwn', '1. 상황 나. 아군', 'ro'], ['sitAttach', '1. 상황 다. 배속 및 파견', 'ro'], ['mission', '2. 임무', 'ro'], ['intent', '지휘관 의도 · 목적', 'ro'], ['keytasks', '핵심과업', 'ro'], ['endstate', '최종상태', 'ro'], ['concept.0', '3.가 작전개념 1)', 'ro'], ['concept.1', '3.가 작전개념 2)', 'ro'], ['concept.2', '3.가 작전개념 3)', 'ro'], ['subTasks', '3.나 예하부대 과업', 'ro'], ['coord', '3.다 협조지시', 'ro'], ['sustain', '4. 지속지원', 'ro'], ['c2', '5. 지휘통신', 'ro']], only: ['부록 (도/서식 · 전투편성)'] }
};
const get = (o, path) => path.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);
const set = (o, path, v) => {
  const ks = path.split('.'); const out = Array.isArray(o) ? [...o] : { ...(o || {}) };
  let cur = out;
  for (let i = 0; i < ks.length - 1; i++) { const k = ks[i], nk = ks[i + 1]; const next = cur[k]; cur[k] = Array.isArray(next) ? [...next] : next && typeof next === 'object' ? { ...next } : /^\d+$/.test(nk) ? [] : {}; cur = cur[k]; }
  cur[ks[ks.length - 1]] = v;
  return out;
};
const inp = { width: '100%', boxSizing: 'border-box', padding: '8px 10px', borderRadius: 8, border: `1px solid ${C.input}`, fontSize: 14, fontFamily: 'inherit', background: '#FFFFFF', color: C.ink, lineHeight: 1.5 };

export default function KeyDrawer({ task, stage, onClose, onSaved, onScreen }) {
  const f = FIELDS[stage];
  const [sub, setSub] = useState(null);
  const coas = coasOf(sub?.steps);
  const [data, setData] = useState(null);   // steps[f.key]
  const [state, setState] = useState('');
  const timer = useRef(0), dirty = useRef(false);
  useEffect(() => { let on = true; api.get(`/tasks/${task.id}/keysub`).then((r) => { if (!on) return; setSub(r.submission); setData((r.submission?.steps || {})[f.key] || {}); }).catch((e) => setState(e.message)); return () => { on = false; }; }, [task.id, f.key]);
  const save = async (d) => {
    if (!sub || !dirty.current) return;
    dirty.current = false; setState('저장 중…');
    try { const r = await api.put(`/submissions/${sub.id}/steps`, { key: f.key, data: d }); setState('저장됨'); onSaved?.(r.progress); } catch (e) { setState('저장 실패 · ' + e.message); dirty.current = true; }
  };
  const change = (path, v) => { setData((d) => { const n = set(d, path, v); dirty.current = true; clearTimeout(timer.current); timer.current = setTimeout(() => save(n), 800); return n; }); };
  useEffect(() => () => clearTimeout(timer.current), []);
  const name = ['', '계획·명령수령', '임무분석', '방책수립', '방책분석', '방책비교', '방책승인', '명령완성·하달'][stage];
  return (
    <div role="dialog" aria-label={`${stage}단계 답안지`} style={{ position: 'fixed', top: 0, right: 0, bottom: 0, width: 'min(560px, 100vw)', background: '#FFFFFF', boxShadow: '-8px 0 24px rgba(0,0,0,0.18)', zIndex: 60, display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 16px', borderBottom: `1px solid ${C.line}`, flex: 'none' }}>
        <b style={{ fontSize: 16, flex: 1 }}>{stage}단계 {name} · 답안지 (모범답안)</b>
        <span role="status" style={{ fontSize: 12, color: /실패/.test(state) ? '#8A1420' : C.sub }}>{state}</span>
        <button type="button" aria-label="닫기" onClick={() => { clearTimeout(timer.current); save(data).finally(onClose); }} style={{ height: 40, padding: '0 12px', borderRadius: 10, border: `1px solid ${C.input}`, background: '#FFFFFF', fontSize: 14, fontFamily: 'inherit', cursor: 'pointer' }}>✕ 닫기</button>
      </div>
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <span style={{ fontSize: 12, color: C.sub }}>학생 답안지와 같은 칸입니다 · 학생에게는 보이지 않고 AI 비교의 기준이 됩니다 · 칸을 벗어나면 저장</span>
        {!data ? <span style={{ fontSize: 13, color: C.sub }}>불러오는 중…</span> : f.items(coas).map(([path, label, kind]) => {
          const val = get(data, path);
          const commit = () => { clearTimeout(timer.current); save(data); };
          if (kind === 'check') return (
            <label key={path} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, fontSize: 14, color: C.ink, cursor: 'pointer' }}>
              <input type="checkbox" checked={!!val} onChange={(e) => { change(path, e.target.checked); }} onBlur={commit} style={{ width: 22, height: 22, accentColor: '#3182F6', flex: 'none' }} />{label}
            </label>
          );
          if (kind === 'dt') return (
            <div key={path} style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: C.sub }}>{label}
              <DTPick value={val || ''} onChange={(x) => change(path, x)} label={label} days={path === 'tIssue' ? [-3, -2, -1, 0, 1, 2] : path === 'tH' ? (task.type === 'def' ? [-1, 0] : [0, 1, 2]) : undefined} />
            </div>
          );
          if (kind === 'coa') return (
            <div key={path} role="group" aria-label={label} style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: C.sub }}>{label}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{coas.map((k) => { const on = String(val || '') === k; return <button key={k} type="button" aria-pressed={on} onClick={() => change(path, on ? '' : k)} style={{ height: 40, minWidth: 72, padding: '0 12px', borderRadius: 10, border: `1.5px solid ${on ? '#3182F6' : C.input}`, background: on ? '#E8F3FF' : '#FFFFFF', color: C.ink, fontWeight: on ? 700 : 500, fontSize: 14, fontFamily: 'inherit', cursor: 'pointer' }}>방책 {k}</button>; })}</div>
            </div>
          );
          if (kind === 'ro') return (
            <div key={path} style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: C.sub }}>{label}
              <div style={{ ...inp, background: '#F2F4F6', whiteSpace: 'pre-wrap', wordBreak: 'keep-all', overflowWrap: 'anywhere', color: String(val || '').trim() ? C.ink : C.sub }}>{String(val || '').trim() || '(미작성)'}</div>
            </div>
          );
          return (
            <label key={path} style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: C.sub }}>{label}
              {kind === 'short'
                ? <input value={val ?? ''} onChange={(e) => change(path, e.target.value)} onBlur={commit} style={{ ...inp, height: 44 }} />
                : <textarea rows={3} value={val ?? ''} onChange={(e) => change(path, e.target.value)} onBlur={commit} style={{ ...inp, resize: 'vertical' }} />}
            </label>
          );
        })}
        {f.only?.length > 0 && (
          <div style={{ marginTop: 4, padding: '10px 12px', borderRadius: 10, background: '#F2F4F6', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 13, flex: 1, minWidth: 160 }}>표 · 지도 항목 — {f.only.join(' · ')}</span>
            <button type="button" onClick={onScreen} style={{ height: 40, padding: '0 12px', borderRadius: 10, border: '1px solid #3182F6', background: '#E8F3FF', color: '#027648', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>학생 화면에서 쓰기</button>
          </div>
        )}
      </div>
    </div>
  );
}
