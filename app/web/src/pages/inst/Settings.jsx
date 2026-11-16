// 교관 이름 메뉴 › 루브릭 · 학생 명단 (/i/settings/:tab — 화면 하나씩 · 시나리오 · 문서 보관함 칸은 2026-11-16 뺐다):
//   rubrics   — 공격 · 방어 루브릭 템플릿 (pages/inst/Rubric RubricsPanel)
//   students  — 학생장교 명단 보기 · 찾기 · 비밀번호 찾기 요청 표시 · 비밀번호 초기화 (GET /students · PUT resetPassword)
//               계정 추가 · 이름 고치기는 관리자 웹 (/admin) 으로만 (사용자 2026-11-12 「어드민도 생겼는데」 → 「명단은 필요」 → 보기 + 초기화)
//               초기화하면 공통 초기 비밀번호 (서버 INIT_PW) — 학생이 다음 로그인 때 새 비밀번호를 정한다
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
  const [f, setF] = useState('all');
  const [page, setPage] = useState(0);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const load = () => api.get('/students').then(setList).catch((e) => { setErr(e.message); setList([]); });
  useEffect(() => { load(); }, []);
  const run = async (fn, ok) => { setErr(''); setMsg(''); try { const r = await fn(); setMsg(typeof ok === 'function' ? ok(r) : ok); await load(); } catch (e) { setErr(e.message); } };
  const all = list || [];
  const req = all.filter((u) => u.pwRequestAt);
  const key = q.trim();
  // 비밀번호 찾기 요청이 온 학생을 맨 위에 (태블릿 로그인 화면 「비밀번호 찾기」 — 초기화하면 요청이 닫힌다)
  const hit = (f === 'req' ? req : all).filter((u) => !key || u.serial.includes(key) || u.name.includes(key))
    .sort((x, y) => (y.pwRequestAt ? 1 : 0) - (x.pwRequestAt ? 1 : 0));
  const pages = Math.max(1, Math.ceil(hit.length / PAGE));
  const p = Math.min(page, pages - 1);
  const shown = hit.slice(p * PAGE, p * PAGE + PAGE);
  const COLS = '120px minmax(0, 1fr) 180px 150px';
  const seg = (k, label, n) => <button key={k} type="button" aria-pressed={f === k} onClick={() => { setF(k); setPage(0); }} style={{ height: 38, padding: '0 14px', border: 'none', borderRadius: 8, background: f === k ? '#FFFFFF' : 'transparent', boxShadow: f === k ? '0 1px 2px rgba(0,0,0,0.08)' : 'none', color: f === k ? '#191F28' : '#6B7684', fontSize: 14, fontWeight: f === k ? 700 : 500, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' }}>{label} <span style={{ opacity: 0.6 }}>{n}</span></button>;
  const nb = (dis) => ({ height: 40, minWidth: 44, border: 'none', borderRadius: 10, background: '#F2F4F6', color: '#333D4B', fontSize: 16, fontFamily: 'inherit', cursor: dis ? 'default' : 'pointer', opacity: dis ? 0.4 : 1 });
  return (
    <section style={panel}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <span role="group" aria-label="학생 거르기" style={{ display: 'inline-flex', padding: 3, gap: 2, borderRadius: 10, background: '#F2F4F6' }}>
          {seg('all', '전체', all.length)}{seg('req', '비밀번호 찾기 요청', req.length)}
        </span>
        <input aria-label="찾기" placeholder="아이디 · 이름 찾기" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} style={{ ...inp, width: 220 }} />
        <span style={{ flex: 1 }} />
        <span style={{ fontSize: 13, color: C.sub }}>학생 추가와 이름 수정은 관리자 웹</span>
      </div>
      {err && <Notice kind="error">{err}</Notice>}
      {msg && !err && <Notice>{msg}</Notice>}
      {list === null ? <Loading /> : (
        <div role="table" aria-label="학생 명단" style={{ border: `1px solid ${C.line}`, borderRadius: 12, overflow: 'hidden' }}>
          <div role="row" style={{ display: 'grid', gridTemplateColumns: COLS, gap: 10, alignItems: 'center', height: 40, padding: '0 14px', background: '#FAFBFC', borderBottom: `1px solid ${C.line}`, fontSize: 12, fontWeight: 600, color: C.sub }}>
            <span>아이디</span><span>이름</span><span>비밀번호 찾기 요청</span><span />
          </div>
          {shown.map((u, i) => (
            <div key={u.id} role="row" style={{ display: 'grid', gridTemplateColumns: COLS, gap: 10, alignItems: 'center', minHeight: 48, padding: '0 14px', borderTop: i ? `1px solid ${C.line}` : 'none', fontSize: 14 }}>
              <span style={{ fontFamily: mono }}>{u.serial}</span>
              <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{u.name}</span>
              <span style={{ fontSize: 13, fontWeight: u.pwRequestAt ? 700 : 400, color: u.pwRequestAt ? '#C24700' : '#B0B8C1' }}>{u.pwRequestAt ? u.pwRequestAt.slice(5, 16).replace('T', ' ') : '—'}</span>
              <button type="button" onClick={() => { if (window.confirm(`${u.serial} ${u.name}\n비밀번호를 초기화할까요?`)) run(() => api.put(`/students/${u.id}`, { resetPassword: true }), (r) => `${u.serial} 비밀번호 초기화, 초기 비밀번호 ${r.initPw}`); }} style={{ ...smallBtn(false), justifySelf: 'end', height: 40 }}>비밀번호 초기화</button>
            </div>
          ))}
          {!shown.length && <div style={{ padding: 16, color: C.sub, fontSize: 14 }}>{key ? '찾는 학생 없음' : f === 'req' ? '비밀번호 찾기 요청 없음' : '학생 없음'}</div>}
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
