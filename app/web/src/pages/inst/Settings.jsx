// 교관 이름 메뉴 › 루브릭 · 학생 명단 (/i/settings/:tab — 화면 하나씩 · 시나리오 · 문서 보관함 칸은 2026-11-16 뺐다):
//   rubrics   — 공격 · 방어 루브릭 템플릿 (pages/inst/Rubric RubricsPanel)
//   students  — 학생장교 명단 보기 · 찾기 · 비밀번호 초기화 (GET /students · PUT resetPassword) — 비밀번호 찾기 요청은 관리자 콘솔
//               계정 추가 · 이름 고치기는 관리자 웹 (/admin) 으로만 (사용자 2026-11-12 「어드민도 생겼는데」 → 「명단은 필요」 → 보기 + 초기화)
//               초기화하면 공통 초기 비밀번호 (서버 INIT_PW) — 학생이 다음 로그인 때 새 비밀번호를 정한다
import { ask } from '../Dialog.jsx';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../../data/api.js';
import { C, font, mono, smallBtn, Frame, Notice, Loading } from '../ui.jsx';
import { RubricsPanel } from './Rubric.jsx';

// 루브릭 · 학생 명단 — 이름 메뉴에서 바로 연다 (「설정」 묶음 · 탭 없음 — 사용자 2026-11-16 「설정, 학생 명단, 근데 설정 들어가면 더 있고.. 정리 좀」)
const TABS = [['rubrics', '루브릭'], ['students', '학생 명단']];
const panel = { background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 16, padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 12 };
const inp = { boxSizing: 'border-box', height: 44, padding: '0 10px', border: `1px solid ${C.input}`, borderRadius: 10, fontSize: 14, fontFamily: font, color: C.ink, background: '#FFFFFF' };

// 학생 명단 (사용자 2026-11-16 「학생 명단은 1000명 되면 어칼라고 이런 구조지」): 표 한 줄에 한 명 · 찾기 · 거르기 (전체 | 비밀번호 요청) · 50명씩 쪽 넘김
const PAGE = 50;
function StudentsPanel() {
  const [list, setList] = useState(null);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const load = () => api.get('/students').then(setList).catch((e) => { setErr(e.message); setList([]); });
  // 반 (사용자 2026-11-19 「교관 학생 명단에도 반 업데이트」): 반 칸 · 반으로 거르기 (내 담당 반 표시) — 반을 바꾸는 것은 관리자 콘솔 (학생 계정 관리)
  const [classes, setClasses] = useState([]);
  const [cf, setCf] = useState('');
  useEffect(() => { load(); api.get('/classes').then((r) => setClasses([...r].sort((a, b) => Number(b.mine) - Number(a.mine)))).catch(() => setClasses([])); }, []);
  const run = async (fn, ok) => { setErr(''); setMsg(''); try { const r = await fn(); setMsg(typeof ok === 'function' ? ok(r) : ok); await load(); } catch (e) { setErr(e.message); } };
  const all = list || [];
  const key = q.trim();
  // 비밀번호 찾기 요청 칸 · 거르기는 뺐다 — 요청은 관리자 콘솔 (학생 계정 관리) 이 받는다 (사용자 2026-11-16 「교관에 학생 명단에 비밀번호 찾기 요청이 왜 있냐고」)
  const mineIds = new Set(classes.filter((x) => x.mine).map((x) => x.id));
  const inCls = (u) => !cf || (cf === 'mine' ? mineIds.has(u.classId) : cf === 'none' ? u.classId == null : String(u.classId ?? '') === cf);
  const hit = all.filter((u) => (!key || u.serial.includes(key) || u.name.includes(key)) && inCls(u));
  const pages = Math.max(1, Math.ceil(hit.length / PAGE));
  const p = Math.min(page, pages - 1);
  const shown = hit.slice(p * PAGE, p * PAGE + PAGE);
  const COLS = classes.length ? '120px minmax(0, 1fr) 140px 150px' : '120px minmax(0, 1fr) 150px';
  const nb = (dis) => ({ height: 40, minWidth: 44, border: 'none', borderRadius: 10, background: '#F2F4F6', color: '#333D4B', fontSize: 16, fontFamily: 'inherit', cursor: dis ? 'default' : 'pointer', opacity: dis ? 0.4 : 1 });
  return (
    <section style={panel}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <input aria-label="찾기" placeholder="아이디 · 이름 찾기" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} style={{ ...inp, width: 220 }} />
        {classes.length > 0 && (
          <select aria-label="반으로 거르기" value={cf} onChange={(e) => { setCf(e.target.value); setPage(0); }} style={{ ...inp, width: 180 }}>
            <option value="">모든 반</option>
            {mineIds.size > 0 && <option value="mine">내 담당 반</option>}
            {classes.map((x) => <option key={x.id} value={String(x.id)}>{x.name}{x.mine ? ' (담당)' : ''}</option>)}
            <option value="none">반 없음</option>
          </select>
        )}
        <span style={{ flex: 1 }} />
        {list && <span style={{ fontSize: 14, color: C.sub }}>{key || cf ? '조건에 맞는' : '전체'} <b style={{ color: C.ink }}>{hit.length}명</b></span>}
      </div>
      {err && <Notice kind="error">{err}</Notice>}
      {msg && !err && <Notice>{msg}</Notice>}
      {list === null ? <Loading /> : (
        <div role="table" aria-label="학생 명단" style={{ border: `1px solid ${C.line}`, borderRadius: 12, overflow: 'hidden' }}>
          <div role="row" style={{ display: 'grid', gridTemplateColumns: COLS, gap: 10, alignItems: 'center', height: 40, padding: '0 14px', background: '#FAFBFC', borderBottom: `1px solid ${C.line}`, fontSize: 12, fontWeight: 600, color: C.sub }}>
            <span>아이디</span><span>이름</span>{classes.length > 0 && <span>반</span>}<span />
          </div>
          {shown.map((u, i) => (
            <div key={u.id} role="row" style={{ display: 'grid', gridTemplateColumns: COLS, gap: 10, alignItems: 'center', minHeight: 48, padding: '0 14px', borderTop: i ? `1px solid ${C.line}` : 'none', fontSize: 14 }}>
              <span style={{ fontFamily: mono }}>{u.serial}</span>
              <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{u.name}</span>
              {classes.length > 0 && <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: u.className ? C.ink : C.sub }}>{u.className || '—'}</span>}
              <button type="button" onClick={async () => { if (await ask(`${u.serial} ${u.name}\n비밀번호를 초기화할까요?`, { ok: '초기화' })) run(() => api.put(`/students/${u.id}`, { resetPassword: true }), (r) => `${u.serial} 비밀번호 초기화, 초기 비밀번호 ${r.initPw}`); }} style={{ ...smallBtn(false), justifySelf: 'end', height: 40 }}>비밀번호 초기화</button>
            </div>
          ))}
          {!shown.length && <div style={{ padding: 16, color: C.sub, fontSize: 14 }}>{key || cf ? '조건에 맞는 학생 없음' : '학생 없음'}</div>}
        </div>
      )}
      {hit.length > PAGE && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
          <button type="button" aria-label="이전 쪽" disabled={p === 0} onClick={() => setPage(p - 1)} style={nb(p === 0)}>‹</button>
          <span style={{ fontSize: 14, color: C.sub, fontVariantNumeric: 'tabular-nums' }}>{p * PAGE + 1}–{Math.min(hit.length, p * PAGE + PAGE)} / {hit.length}명</span>
          <button type="button" aria-label="다음 쪽" disabled={p >= pages - 1} onClick={() => setPage(p + 1)} style={nb(p >= pages - 1)}>›</button>
        </div>
      )}
    </section>
  );
}

export default function Settings() {
  const { tab = 'rubrics' } = useParams();
  const cur = TABS.find(([k]) => k === tab) || TABS[0];
  return (
    <Frame title={cur[1]}>
      {cur[0] === 'rubrics' && <RubricsPanel />}
      {cur[0] === 'students' && <StudentsPanel />}
    </Frame>
  );
}
