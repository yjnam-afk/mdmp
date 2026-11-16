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

function StudentsPanel() {
  const [list, setList] = useState(null);
  const [q, setQ] = useState('');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const load = () => api.get('/students').then(setList).catch((e) => { setErr(e.message); setList([]); });
  useEffect(() => { load(); }, []);
  const run = async (f, ok) => { setErr(''); setMsg(''); try { const r = await f(); setMsg(typeof ok === 'function' ? ok(r) : ok); await load(); } catch (e) { setErr(e.message); } };
  // 비밀번호 찾기 요청이 온 학생을 맨 위에 (태블릿 로그인 화면 「비밀번호 찾기」 — 초기화하면 요청이 닫힌다)
  const shown = (list || []).filter((u) => !q.trim() || u.serial.includes(q.trim()) || u.name.includes(q.trim()))
    .sort((a, b) => (b.pwRequestAt ? 1 : 0) - (a.pwRequestAt ? 1 : 0));
  return (
    <section style={panel}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <b style={{ fontSize: 15 }}>학생장교 {list ? list.length : '…'}명</b>
        <input aria-label="찾기" placeholder="아이디 · 이름 찾기" value={q} onChange={(e) => setQ(e.target.value)} style={{ ...inp, width: 200 }} />
        <span style={{ flex: 1 }} />
        <span style={{ fontSize: 13, color: C.sub }}>학생 추가와 이름 수정은 관리자 웹</span>
      </div>
      {err && <Notice kind="error">{err}</Notice>}
      {msg && !err && <Notice>{msg}</Notice>}
      {list === null ? <Loading /> : (
        <div className="st-grid" style={{ display: 'grid', gap: 6 }}>
          {shown.map((u) => (
            <div key={u.id} style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 52, padding: '4px 10px', border: `1px solid ${C.line}`, borderRadius: 10 }}>
              <span style={{ fontFamily: mono, fontSize: 14, width: 86, flex: 'none' }}>{u.serial}</span>
              <span style={{ flex: 1, minWidth: 0, fontSize: 14 }}>{u.name}{u.pwRequestAt && <span title="태블릿 로그인 화면에서 비밀번호 찾기 요청 — 「비밀번호 초기화」 로 처리" style={{ marginLeft: 8, padding: '2px 8px', borderRadius: 6, background: '#FFF3E0', color: '#C24700', fontSize: 12, fontWeight: 700 }}>비밀번호 찾기 요청</span>}</span>
              <button type="button" onClick={() => { if (window.confirm(`${u.serial} ${u.name}\n비밀번호를 초기화할까요?`)) run(() => api.put(`/students/${u.id}`, { resetPassword: true }), (r) => `${u.serial} 비밀번호 초기화, 초기 비밀번호 ${r.initPw}`); }} style={smallBtn(false)}>비밀번호 초기화</button>
            </div>
          ))}
          {!shown.length && <span style={{ color: C.sub }}>없음</span>}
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
