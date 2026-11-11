// 교관 · 과제 출제 (/i/new → 작전 유형을 고르면 초안을 만들고 /i/<id>/Author 로 바꿔 보여 줌 · /i/:taskId/Author)
//   1 과제 기본 (작전 유형 · 과제명 · 작전 부대 · 제한시간) · 2 훈련 시나리오 (시나리오명 · 상급부대 계획·명령 번호 · 작전 지역)
//   3 상황 자료 (상급부대 계획: 문서 가져오기 또는 직접 작성 — 작전명령서 편집기가 아래에 열림; 적 상황은 투명도; 현행작전평가 결과
//     → 학생 1·2단계) · 4 대상 학생 (GET /students)
//   5 답안지 (평가용 · 학생 비공개: 문서 가져오기 · 직접 작성 — 작전명령서 편집기) · 6 루브릭 (6개 영역 · 가중치 · 치명적 오류 → PUT /tasks/:id/rubric, 합계 100) · 7 배포 (공개 · 마감 시각, GET /tasks/:id/checks,
//   POST publish · unpublish · DELETE 초안). 입력은 바로 자동 저장(PUT /tasks/:id, 0.8초 뒤).
//   공개 후(진행 중 · 마감 · 결과 공개)에는 내용은 읽기 전용, 마감 시각(연장)과 대상 학생만 바꿈 — 서버 규칙과 같음.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, getToken, hhmm, mdhm } from '../../data/api.js';
import { RUBRIC_DEFAULT } from '../../../../shared/mdmp.js';
import HqImport from './HqImport.jsx';
import { C, mono, card, btn, smallBtn, chip, input, textarea, label, h2, TYPE, STATUS, Frame, Notice, ConfirmButton, Loading } from '../ui.jsx';

const p2 = (n) => String(n).padStart(2, '0');
// ISO ↔ <input type="datetime-local"> (단말 시각)
const toLocal = (iso) => { if (!iso) return ''; const d = new Date(iso); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`; };
const fromLocal = (v) => { if (!v) return null; const d = new Date(v); return Number.isNaN(d.getTime()) ? null : d.toISOString(); };
const fmtMin = (m) => (m % 60 ? `${Math.floor(m / 60)}시간 ${m % 60}분` : `${m / 60}시간`);
// 작전 부대 (제대) — the choices of the InstAuthor prototype
const UNITS = ['중대', '보병대대(증강)', '연대'];
const FIELDS = ['type', 'title', 'unit', 'minutes', 'scenario', 'hqOrderNo', 'area', 'hqOrder', 'enemyInfo', 'currentEval', 'targets'];
const ro = (on) => (on ? { background: '#F2F4F6', color: C.sub } : {});
const Num = ({ n, children }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
    <span style={{ width: 26, height: 26, borderRadius: '50%', background: C.dark, color: '#E5E8EB', fontFamily: mono, fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>{n}</span>
    <h2 style={{ ...h2, flex: 1 }}>{children}</h2>
  </div>
);
const Radio = ({ on, onClick, children, disabled }) => (
  <button type="button" disabled={disabled} onClick={onClick} aria-pressed={on} style={{ ...smallBtn(on), opacity: disabled ? 0.5 : 1, cursor: disabled ? 'default' : 'pointer' }}>{children}</button>
);

// ── /i/new: 작전 유형을 먼저 고른다 (과제 코드 A-xx / D-xx 가 유형으로 정해짐)
function NewTask() {
  const nav = useNavigate();
  const [type, setType] = useState('atk');
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const make = async () => {
    setBusy(true); setErr('');
    try { const t = await api.post('/tasks', { type, ...(title.trim() ? { title: title.trim() } : {}) }); nav(`/i/${t.id}/Author`, { replace: true }); }
    catch (e) { setErr(e.message); setBusy(false); }
  };
  return (
    <Frame title="새 과제 출제" sub="보병학교 · 교관 모드 · 출제 · 채점 · 결과 공개">
      <section style={card}>
        <Num n={1}>작전 유형</Num>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          {Object.entries(TYPE).map(([k, [l, bg, fg]]) => (
            <button key={k} type="button" onClick={() => setType(k)} aria-pressed={type === k}
              style={{ minHeight: 88, borderRadius: 12, border: type === k ? `2px solid ${C.green}` : `1px solid ${C.input}`, background: type === k ? C.greenL : '#FFFFFF', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 6, padding: '12px 16px', cursor: 'pointer', fontFamily: 'inherit' }}>
              <span style={chip(bg, fg)}>{l}</span>
              <span style={{ fontSize: 15, fontWeight: 700, color: C.ink }}>대대 {l} 작전명령</span>
              <span style={{ fontSize: 12, color: C.sub }}>{k === 'atk' ? '공격 준비 · 공격개시선 · 목표 확보' : '경계지대 · 주방어지대 · 예비/역습'}</span>
            </button>
          ))}
        </div>
        <label style={label}>과제명
          <input style={input} value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder={type === 'def' ? '대대 방어 작전명령' : '대대 공격 작전명령'} />
        </label>
        {err && <Notice kind="error">{err}</Notice>}
      </section>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
        <button style={btn(false)} onClick={() => nav('/')}>취소</button>
        <button style={{ ...btn(true), opacity: busy ? 0.6 : 1 }} disabled={busy} onClick={make}>{busy ? '만드는 중…' : '초안 만들기'}</button>
      </div>
    </Frame>
  );
}

// ── 5 루브릭 (요약 + 고치기)
function Rubric({ task, onSaved, locked }) {
  const [ed, setEd] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const r = task.rubric || RUBRIC_DEFAULT[task.type];
  const start = () => { setEd({ areas: r.areas.map((a) => ({ ...a })), fatal: [...r.fatal], tag: '' }); setErr(''); };
  const sum = (ed ? ed.areas : r.areas).reduce((x, a) => x + (Number.isInteger(a.w) ? a.w : 0), 0);
  const setArea = (i, patch) => setEd({ ...ed, areas: ed.areas.map((a, k) => (k === i ? { ...a, ...patch } : a)) });
  const addTag = () => {
    const t = ed.tag.trim();
    if (!t) return;
    if (ed.fatal.includes(t)) return setEd({ ...ed, tag: '' });
    if (ed.fatal.length >= 12) return setErr('치명적 오류는 12개까지입니다');
    setEd({ ...ed, fatal: [...ed.fatal, t], tag: '' });
  };
  const save = async () => {
    if (ed.areas.some((a) => !a.name.trim())) return setErr('평가 영역 이름을 모두 입력하세요');
    if (ed.areas.some((a) => !Number.isInteger(a.w) || a.w < 0)) return setErr('가중치는 0 이상의 정수입니다');
    if (sum !== 100) return setErr(`가중치 합계 ${sum} (100이어야 함)`);
    setBusy(true); setErr('');
    try { const rub = await api.put(`/tasks/${task.id}/rubric`, { areas: ed.areas, fatal: ed.fatal }); setEd(null); onSaved(rub); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <section style={card}>
      <Num n={6}>루브릭 · 평가 영역 6개</Num>
      {!ed ? (
        <>
          <div style={{ display: 'flex', flexDirection: 'column', border: `1px solid ${C.line}`, borderRadius: 12, overflow: 'hidden' }}>
            {r.areas.map((a, i) => (
              <div key={i} style={{ display: 'grid', gridTemplateColumns: '140px 56px 1fr', gap: 10, alignItems: 'center', padding: '8px 12px', borderTop: i ? `1px solid ${C.line}` : 'none', fontSize: 13 }}>
                <span style={{ fontWeight: 600 }}>{a.name}</span>
                <span style={{ fontFamily: mono, fontSize: 15, textAlign: 'right' }}>{a.w}%</span>
                <span style={{ color: C.sub }}>{a.desc}</span>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, color: C.sub }}>치명적 오류 (총점 상한 C)</span>
            {r.fatal.map((f) => <span key={f} style={chip(C.redBg, C.red)}>{f}</span>)}
            {!r.fatal.length && <span style={{ fontSize: 13, color: C.sub }}>없음</span>}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ flex: 1, fontSize: 12, color: C.sub }}>가중치 합계 <b style={{ fontFamily: mono }}>{sum}</b></span>
            {locked ? <span style={{ fontSize: 12, color: C.sub }}>{locked}</span> : <button style={btn(false)} onClick={start}>루브릭 고치기</button>}
          </div>
        </>
      ) : (
        <>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {ed.areas.map((a, i) => (
              <div key={i} style={{ display: 'grid', gridTemplateColumns: '170px 90px 1fr', gap: 8 }}>
                <input style={input} aria-label={`영역 ${i + 1} 이름`} value={a.name} maxLength={30} onChange={(e) => setArea(i, { name: e.target.value })} />
                <input style={{ ...input, fontFamily: mono, textAlign: 'right' }} aria-label={`영역 ${i + 1} 가중치`} inputMode="numeric" value={Number.isInteger(a.w) ? a.w : ''} onChange={(e) => setArea(i, { w: e.target.value === '' ? NaN : Math.trunc(Number(e.target.value.replace(/\D/g, ''))) })} />
                <input style={input} aria-label={`영역 ${i + 1} 설명`} value={a.desc} maxLength={200} onChange={(e) => setArea(i, { desc: e.target.value })} />
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, color: C.sub }}>치명적 오류</span>
            {ed.fatal.map((f) => (
              <button key={f} type="button" onClick={() => setEd({ ...ed, fatal: ed.fatal.filter((x) => x !== f) })} aria-label={`${f} 빼기`}
                style={{ ...chip(C.redBg, C.red), height: 36, border: 'none', cursor: 'pointer', fontFamily: 'inherit' }}>{f} ✕</button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <input style={input} value={ed.tag} maxLength={40} placeholder="치명적 오류 추가 (예: 통제수단 미설정)" onChange={(e) => setEd({ ...ed, tag: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') addTag(); }} />
            <button style={{ ...btn(false), flex: 'none' }} onClick={addTag}>추가</button>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ flex: 1, fontSize: 13, color: sum === 100 ? C.greenD : C.red }}>가중치 합계 <b style={{ fontFamily: mono }}>{sum}</b> / 100</span>
            <button style={btn(false)} onClick={() => { setEd({ areas: RUBRIC_DEFAULT[task.type].areas.map((a) => ({ ...a })), fatal: [...RUBRIC_DEFAULT[task.type].fatal], tag: '' }); setErr(''); }}>기본값</button>
            <button style={btn(false)} onClick={() => { setEd(null); setErr(''); }}>취소</button>
            <button style={{ ...btn(true), opacity: busy || sum !== 100 ? 0.6 : 1 }} disabled={busy} onClick={save}>루브릭 저장</button>
          </div>
        </>
      )}
      {err && <Notice kind="error">{err}</Notice>}
    </section>
  );
}

// ── 4 대상 학생
function Targets({ students, value, onChange, disabled }) {
  const [pick, setPick] = useState(value.length > 0);
  const set = new Set(value);
  const toggle = (id) => onChange(set.has(id) ? value.filter((x) => x !== id) : [...value, id].sort((a, b) => a - b));
  const all = students && students.length > 0 && students.every((s) => set.has(s.id));
  return (
    <>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <Radio on={!pick} disabled={disabled} onClick={() => { setPick(false); if (value.length) onChange([]); }}>전체 학생{students ? ` · ${students.length}명` : ''}</Radio>
        <Radio on={pick} disabled={disabled} onClick={() => setPick(true)}>선택한 학생만{value.length ? ` · ${value.length}명` : ''}</Radio>
      </div>
      {pick && (
        <>
          {!value.length && <Notice kind="warn">선택한 학생 없음 → 전체 공개</Notice>}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ flex: 1, fontSize: 12, color: C.sub }}>{value.length} / {students?.length || 0}명 선택</span>
            <button type="button" disabled={disabled} style={smallBtn(all)} onClick={() => onChange(all ? [] : students.map((s) => s.id))}>{all ? '모두 해제' : '모두 선택'}</button>
          </div>
          {!students ? <span style={{ fontSize: 13, color: C.sub }}>학생 명단을 불러오는 중…</span> : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6, maxHeight: 300, overflowY: 'auto' }}>
              {students.map((s) => (
                <label key={s.id} style={{ height: 44, display: 'flex', alignItems: 'center', gap: 8, padding: '0 10px', borderRadius: 10, border: set.has(s.id) ? `2px solid ${C.green}` : `1px solid ${C.line}`, background: set.has(s.id) ? C.greenL : '#FFFFFF', fontSize: 13, cursor: disabled ? 'default' : 'pointer', boxSizing: 'border-box' }}>
                  <input type="checkbox" checked={set.has(s.id)} disabled={disabled} onChange={() => toggle(s.id)} style={{ width: 20, height: 20, accentColor: C.green }} />
                  <span style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.2, minWidth: 0 }}>
                    <span>{s.name}</span><span style={{ fontFamily: mono, fontSize: 11, color: C.sub }}>{s.serial}</span>
                  </span>
                </label>
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}

function Author() {
  const { taskId } = useParams();
  const nav = useNavigate();
  const [task, setTask] = useState(null);
  const [form, setForm] = useState(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState(null); // [kind, text]
  const [checks, setChecks] = useState(null);
  const [students, setStudents] = useState(null);
  const [savedAt, setSavedAt] = useState(null);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [customMin, setCustomMin] = useState(false);
  // 배포: 공개 · 마감
  const [openMode, setOpenMode] = useState('now');
  const [openAt, setOpenAt] = useState('');
  const [closeMode, setCloseMode] = useState('limit');
  const [closeAt, setCloseAt] = useState('');
  const [extend, setExtend] = useState('');
  const pending = useRef({});
  const timer = useRef(null);

  const loadChecks = useCallback(() => api.get(`/tasks/${taskId}/checks`).then(setChecks).catch(() => {}), [taskId]);
  const take = useCallback((t) => {
    setTask(t);
    setForm(Object.fromEntries(FIELDS.map((k) => [k, t[k] ?? ''])));
    setCustomMin(![120, 180, 240].includes(t.minutes));
    if (t.status === 'scheduled') { setOpenMode('at'); setOpenAt(toLocal(t.openAt)); }
    if (t.closeAt && ['draft', 'scheduled'].includes(t.status)) { setCloseMode('at'); setCloseAt(toLocal(t.closeAt)); }
    setExtend(toLocal(t.closeAt));
  }, []);
  useEffect(() => {
    setTask(null); setErr('');
    api.get(`/tasks/${taskId}`).then(take).catch((e) => setErr(e.message));
    loadChecks();
    api.get('/students').then(setStudents).catch(() => setStudents([]));
  }, [taskId, take, loadChecks]);

  // 자동 저장 — 고친 칸만 모아 0.8초 뒤 PUT
  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const patch = pending.current;
    if (!Object.keys(patch).length) return true;
    pending.current = {};
    setSaving(true);
    try {
      const t = await api.put(`/tasks/${taskId}`, patch);
      setTask(t); setSavedAt(new Date().toISOString()); setErr('');
      if (patch.type) setForm((f) => ({ ...f, type: t.type }));
      loadChecks();
      return true;
    } catch (e) { setErr('저장하지 못했습니다 · ' + e.message); pending.current = { ...patch, ...pending.current }; return false; }
    finally { setSaving(false); }
  }, [taskId, loadChecks]);
  useEffect(() => () => { // 화면을 떠날 때 남은 입력 저장
    clearTimeout(timer.current);
    const patch = pending.current;
    if (Object.keys(patch).length) fetch(`/api/tasks/${taskId}`, { method: 'PUT', keepalive: true, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + getToken() }, body: JSON.stringify(patch) }).catch(() => {});
  }, [taskId]);
  const edit = (patch, now) => {
    setForm((f) => ({ ...f, ...patch }));
    pending.current = { ...pending.current, ...patch };
    clearTimeout(timer.current);
    if (now) flush(); else timer.current = setTimeout(flush, 800);
  };

  if (err && !task) return <Frame title="과제 출제" sub="보병학교 · 교관 모드"><Notice kind="error">{err}</Notice><button style={btn(false, { alignSelf: 'flex-start' })} onClick={() => nav('/')}>첫 화면으로</button></Frame>;
  if (!task || !form) return <Loading />;

  const st = task.status;
  const editable = st === 'draft' || st === 'scheduled';
  const id = task.id;
  const [sl, sbg, sfg] = STATUS[st] || STATUS.draft;
  const menu = editable ? [['과제 출제', `/i/${id}/Author`]]
    : [['과제 출제', `/i/${id}/Author`], ['답안 목록', `/i/${id}/InstQueue`], ['결과 공개', `/i/${id}/Release`], ['질문 답변', `/i/${id}/QnA`]];
  const R = !editable; // 내용 읽기 전용
  const hqHead = task.hq?.header || {};

  // 배포 시각 계산
  const openIso = openMode === 'now' ? new Date().toISOString() : fromLocal(openAt);
  const closeIso = closeMode === 'limit' ? (openIso ? new Date(Date.parse(openIso) + (Number(form.minutes) || 0) * 60000).toISOString() : null) : fromLocal(closeAt);
  const timeProblems = [];
  if (openMode === 'at' && !openIso) timeProblems.push('공개 시각을 고르세요');
  if (openMode === 'at' && openIso && Date.parse(openIso) <= Date.now()) timeProblems.push('예약 공개 시각 지남');
  if (closeMode === 'at' && !closeIso) timeProblems.push('마감 시각을 고르세요');
  if (openIso && closeIso && Date.parse(closeIso) <= Date.parse(openIso)) timeProblems.push('마감 시각은 공개 시각 뒤여야 합니다');
  const missing = (checks || []).filter((c) => !c.ok).map((c) => c.name);
  const reasons = [...missing.map((m) => `${m} 미입력`), ...timeProblems];
  const canPublish = editable && checks && !reasons.length && !busy;

  const publish = async () => {
    setBusy(true); setMsg(null);
    try {
      if (!(await flush())) return;
      const t = await api.post(`/tasks/${id}/publish`, { openAt: openMode === 'now' ? undefined : openIso, closeAt: closeIso || undefined });
      take(t); loadChecks();
      setMsg(['ok', t.status === 'open' ? `배포 · 마감 ${mdhm(t.closeAt)}` : `공개 예정 ${mdhm(t.openAt)}`]);
    } catch (e) { setMsg(['error', e.message]); loadChecks(); } finally { setBusy(false); }
  };
  const unpublish = async () => {
    setBusy(true); setMsg(null);
    try { const t = await api.post(`/tasks/${id}/unpublish`); take(t); setOpenMode('at'); setMsg(['ok', '공개 예정 취소 · 초안']); }
    catch (e) { setMsg(['error', e.message]); } finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true);
    clearTimeout(timer.current); pending.current = {};
    try {
      const r = await fetch(`/api/tasks/${id}`, { method: 'DELETE', headers: { authorization: 'Bearer ' + getToken() } });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || '지우지 못했습니다');
      nav('/', { replace: true });
    } catch (e) { setMsg(['error', e.message]); setBusy(false); }
  };
  const saveClose = async () => {
    const iso = fromLocal(extend);
    if (!iso) return setMsg(['error', '마감 시각을 고르세요']);
    setBusy(true); setMsg(null);
    try {
      const t = await api.put(`/tasks/${id}`, { closeAt: iso });
      take(t); setSavedAt(new Date().toISOString());
      setMsg(['ok', st === 'closed' && t.status === 'open' ? `마감 연장 ${mdhm(t.closeAt)} · 진행 중` : `마감 ${mdhm(t.closeAt)}`]);
    } catch (e) { setMsg(['error', e.message]); } finally { setBusy(false); }
  };

  const why = st === 'open' ? '진행 중 · 내용 수정 불가 (마감 시각 · 대상 학생만 변경)'
    : st === 'closed' ? '마감 · 내용 수정 불가 (마감 연장 · 대상 학생만 변경)'
    : st === 'released' ? '결과 공개 · 내용 · 마감 수정 불가 (대상 학생만 변경)'
    : st === 'scheduled' ? `공개 예정 ${mdhm(task.openAt)}` : null;

  const T = (k, l, max, ph, extra) => (
    <label style={label}>{l}<input style={{ ...input, ...ro(R) }} readOnly={R} value={form[k]} maxLength={max} placeholder={ph} onChange={(e) => edit({ [k]: e.target.value })} {...extra} /></label>
  );
  const Big = (k, l, help, ph, min) => (
    <label style={label}>
      <span style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}><span style={{ flex: 1, fontSize: 13, fontWeight: 600, color: C.ink }}>{l}</span><span style={{ fontFamily: mono, fontSize: 11 }}>{String(form[k]).trim().length}자{min ? ` · ${min}자 이상` : ''}</span></span>
      <span>{help}</span>
      <textarea style={{ ...textarea, minHeight: 180, lineHeight: 1.6, ...ro(R) }} readOnly={R} value={form[k]} maxLength={20000} placeholder={ph} onChange={(e) => edit({ [k]: e.target.value })} />
    </label>
  );

  return (
    <Frame title="과제 출제" sub={`${task.school || '보병학교'} · 교관 모드 · [${task.code}] ${task.title}`} menu={menu} current="과제 출제"
      footer={
        <>
          <span style={{ flex: 1, fontSize: 12, color: C.sub }} aria-live="polite">
            {saving ? '저장 중…' : savedAt ? `자동 저장됨 ${hhmm(savedAt)}` : ''}
            {editable && checks && (reasons.length ? ` · 배포 전 남은 항목 ${reasons.length}개` : ' · 배포 가능')}
          </span>
          {editable ? (
            <>
              <button style={btn(false)} onClick={() => document.getElementById('deploy')?.scrollIntoView({ behavior: 'smooth' })}>배포 설정</button>
              <button style={{ ...btn(true), opacity: canPublish ? 1 : 0.5, cursor: canPublish ? 'pointer' : 'not-allowed' }} disabled={!canPublish} onClick={publish}>{busy ? '처리 중…' : st === 'scheduled' ? '공개 시각 다시 배포' : openMode === 'now' ? '배포 · 지금 공개' : '배포 · 예약 공개'}</button>
            </>
          ) : (
            <>
              <button style={btn(false)} onClick={() => nav(`/i/${id}/InstQueue`)}>답안 목록</button>
              <button style={btn(true)} onClick={() => nav(`/i/${id}/Release`)}>{st === 'open' ? '마감 · 결과 공개' : '결과 공개'}</button>
            </>
          )}
        </>
      }>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={chip(TYPE[task.type][1], TYPE[task.type][2])}>{TYPE[task.type][0]}</span>
        <h2 style={{ margin: 0, fontSize: 18, flex: 1 }}>[{task.code}] {task.title || '(과제명 없음)'}</h2>
        <span style={chip(sbg, sfg)}>{sl}</span>
      </div>
      {why && <Notice kind={editable ? 'info' : 'warn'}>{why}</Notice>}
      {err && <Notice kind="error">{err}</Notice>}

      <section style={card}>
        <Num n={1}>과제 기본</Num>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 12, color: C.sub }}>작전 유형</span>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {Object.entries(TYPE).map(([k, [l]]) => <Radio key={k} on={form.type === k} disabled={R} onClick={() => form.type !== k && edit({ type: k }, true)}>{l}</Radio>)}
          </div>
        </div>
        {T('title', '과제명', 80, '예: 대대 공격 작전명령')}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 12, color: C.sub }}>작전 부대 (제대)</span>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {UNITS.map((u) => <Radio key={u} on={form.unit === u} disabled={R} onClick={() => form.unit !== u && edit({ unit: u }, true)}>{u}</Radio>)}
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 12, color: C.sub }}>제한시간</span>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {[120, 180, 240].map((m) => <Radio key={m} on={!customMin && form.minutes === m} disabled={R} onClick={() => { setCustomMin(false); edit({ minutes: m }); }}>{m / 60}시간</Radio>)}
            <Radio on={customMin} disabled={R} onClick={() => setCustomMin(true)}>분으로 입력</Radio>
            {customMin && (
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input style={{ ...input, width: 110, fontFamily: mono, textAlign: 'right', ...ro(R) }} readOnly={R} inputMode="numeric" aria-label="제한시간(분)" value={form.minutes}
                  onChange={(e) => { const v = e.target.value.replace(/\D/g, ''); setForm((f) => ({ ...f, minutes: v === '' ? '' : Number(v) })); const n = Number(v); if (n >= 30 && n <= 1440) edit({ minutes: n }); }} />
                <span style={{ fontSize: 13 }}>분</span>
              </span>
            )}
            <span style={{ fontSize: 12, color: Number(form.minutes) >= 30 && Number(form.minutes) <= 1440 ? C.sub : C.red }}>
              {Number(form.minutes) >= 30 && Number(form.minutes) <= 1440 ? `= ${fmtMin(Number(form.minutes))}` : '30 ~ 1440분'}
            </span>
          </div>
        </div>
      </section>

      <section style={card}>
        <Num n={2}>훈련 시나리오</Num>
        {T('scenario', '훈련 시나리오명', 120, '예: 2026-가 연합 기동훈련 · ○○ 일대 공격')}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          {/* the higher order's 표제 fills these (명령 번호 · 참조 지도) */}
          {T('hqOrderNo', hqHead.order_number ? '상급부대 계획 · 명령 번호 · 작전명령 표제에서' : '상급부대 계획 · 명령 번호', 60, '예: 작전명령 제 26-03호', hqHead.order_number ? { readOnly: true, style: { ...input, ...ro(true) } } : undefined)}
          {T('area', hqHead.map_ref ? '작전 지역 · 도엽 · 축척 · 작전명령 표제에서' : '작전 지역 · 도엽 · 축척', 80, '예: 도엽 NJ 52-13 · 1:50,000', hqHead.map_ref ? { readOnly: true, style: { ...input, ...ro(true) } } : undefined)}
        </div>
      </section>

      <section style={card}>
        <Num n={3}>상황 자료</Num>
        <HqImport task={task} readOnly={R} onTask={(t) => { setTask(t); setForm((f) => ({ ...f, hqOrderNo: t.hqOrderNo, area: t.area })); loadChecks(); }} />
        {Big('currentEval', '현행작전평가 결과', '2단계 임무분석 · 선택', '예: 아 대대 전투력 85% · 탄약 B급 …')}
      </section>

      <section style={card}>
        <Num n={4}>대상 학생</Num>
        <Targets key={task.id} students={students} value={form.targets || []} onChange={(v) => edit({ targets: v })} />
      </section>

      <section style={card}>
        <Num n={5}>답안지</Num>
        <HqImport mode="key" task={task} readOnly={st === 'released'} onTask={(t) => setTask(t)} />
      </section>

      <Rubric task={task} locked={st === 'released' ? '결과 공개 · 수정 불가' : ''} onSaved={(rub) => { setTask((t) => ({ ...t, rubric: rub })); setSavedAt(new Date().toISOString()); setMsg(['ok', '루브릭 저장']); }} />

      <section style={card} id="deploy">
        <Num n={7}>배포</Num>
        {editable ? (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 12, color: C.sub }}>공개 시각</span>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <Radio on={openMode === 'now'} onClick={() => setOpenMode('now')}>지금 공개</Radio>
                <Radio on={openMode === 'at'} onClick={() => { setOpenMode('at'); if (!openAt) setOpenAt(toLocal(new Date(Date.now() + 3600000).toISOString())); }}>예약</Radio>
                {openMode === 'at' && <input type="datetime-local" aria-label="공개 시각" style={{ ...input, width: 240, fontFamily: mono }} value={openAt} onChange={(e) => setOpenAt(e.target.value)} />}
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 12, color: C.sub }}>마감 시각</span>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <Radio on={closeMode === 'limit'} onClick={() => setCloseMode('limit')}>공개 + 제한시간</Radio>
                <Radio on={closeMode === 'at'} onClick={() => { setCloseMode('at'); if (!closeAt) setCloseAt(toLocal(closeIso || new Date(Date.now() + 86400000).toISOString())); }}>날짜 지정</Radio>
                {closeMode === 'at' && <input type="datetime-local" aria-label="마감 시각" style={{ ...input, width: 240, fontFamily: mono }} value={closeAt} onChange={(e) => setCloseAt(e.target.value)} />}
              </div>
              <span style={{ fontSize: 13 }}>
                공개 <b style={{ fontFamily: mono }}>{openMode === 'now' ? '배포 즉시' : mdhm(openIso)}</b> → 마감 <b style={{ fontFamily: mono }}>{closeIso ? mdhm(closeIso) : '—'}</b>
                {closeMode === 'limit' && <span style={{ color: C.sub }}> (공개 + {fmtMin(Number(form.minutes) || 0)})</span>}
              </span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 12, color: C.sub }}>배포 전 확인</span>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                {(checks || []).map((c) => (
                  <div key={c.name} style={{ minHeight: 36, display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: c.ok ? C.ink : C.red }}>
                    <span aria-hidden style={{ width: 20, height: 20, borderRadius: '50%', flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, background: c.ok ? C.green : '#FFFFFF', color: c.ok ? '#FFFFFF' : C.red, border: `2px solid ${c.ok ? C.green : C.red}`, boxSizing: 'border-box' }}>{c.ok ? '✓' : '!'}</span>
                    <span>{c.name}</span>
                    <span style={{ fontSize: 12, color: c.ok ? C.sub : C.red }}>{c.ok ? '입력됨' : c.name.includes('원문') ? '20자 이상 입력' : c.name.includes('적 상황') ? '10자 이상 입력' : '미입력'}</span>
                  </div>
                ))}
                {!checks && <span style={{ fontSize: 13, color: C.sub }}>확인 중…</span>}
              </div>
            </div>
            {reasons.length > 0 ? <Notice kind="warn">배포 전 남은 항목 · {reasons.join(' · ')}</Notice>
              : <Notice kind="ok">배포 가능 · {openMode === 'now' ? '즉시 공개' : `${mdhm(openIso)} 공개`}</Notice>}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              {st === 'scheduled' && <ConfirmButton style={btn(false)} disabled={busy} danger={false} ask="공개 예정을 취소하고 초안으로 돌릴까요?" onConfirm={unpublish}>공개 예정 취소</ConfirmButton>}
              {st === 'draft' && <ConfirmButton style={btn(false, { color: C.red })} disabled={busy} ask="이 초안을 삭제할까요?" onConfirm={remove}>초안 삭제</ConfirmButton>}
            </div>
          </>
        ) : (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12, fontSize: 14 }}>
              {[['공개', mdhm(task.openAt)], ['마감', task.closeAt ? mdhm(task.closeAt) : '교관이 직접 마감'], ['결과 공개', task.releasedAt ? mdhm(task.releasedAt) : '—']].map(([k, v]) => (
                <div key={k} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}><span style={{ fontSize: 12, color: C.sub }}>{k}</span><span style={{ fontFamily: mono, fontSize: 16 }}>{v}</span></div>
              ))}
            </div>
            {st !== 'released' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ fontSize: 12, color: C.sub }}>{st === 'closed' ? '마감 연장' : '마감 시각 변경'}</span>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <input type="datetime-local" aria-label="새 마감 시각" style={{ ...input, width: 240, fontFamily: mono }} value={extend} onChange={(e) => setExtend(e.target.value)} />
                  {[1, 2, 24].map((h) => <button key={h} type="button" style={smallBtn(false)} onClick={() => setExtend(toLocal(new Date(Math.max(Date.now(), Date.parse(task.closeAt || 0) || 0) + h * 3600000).toISOString()))}>+{h}시간</button>)}
                  <button style={btn(true)} disabled={busy || !extend || fromLocal(extend) === task.closeAt} onClick={saveClose}>마감 시각 저장</button>
                </div>
              </div>
            ) : <span style={{ fontSize: 13, color: C.sub }}>결과 공개 · 마감 변경 불가</span>}
          </>
        )}
        {msg && <Notice kind={msg[0]}>{msg[1]}</Notice>}
      </section>
    </Frame>
  );
}

export default function Page() {
  const { taskId } = useParams();
  return taskId ? <Author key={taskId} /> : <NewTask />;
}
