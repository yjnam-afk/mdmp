// 교관 메인 › 설정 (/i/settings/:tab — 교관 2026-11-01 「설정에 루브릭 외엔 있을 게 없나」 → 루브릭 · 시나리오 · 문서 보관함 · 학생 명단):
//   rubrics   — 공격 · 방어 루브릭 템플릿 (pages/inst/Rubric RubricsPanel)
//   scenarios — 과제에 넣은 상급부대 계획 · 명령 (GET /scenarios — 같은 명령은 한 줄, 어느 과제에 쓰였는지 · 그 과제 출제로)
//   students  — 학생장교 명단 보기 · 찾기 · 비밀번호 찾기 요청 표시 · 비밀번호 초기화 (GET /students · PUT resetPassword)
//               계정 추가 · 이름 고치기는 관리자 웹 (/admin) 으로만 (사용자 2026-11-12 「어드민도 생겼는데」 → 「명단은 필요」 → 보기 + 초기화)
//               초기화하면 공통 초기 비밀번호 (서버 INIT_PW) — 학생이 다음 로그인 때 새 비밀번호를 정한다
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../../data/api.js';
import { C, font, mono, smallBtn, chip, Frame, Notice, Loading, TYPE, STATUS } from '../ui.jsx';
import { RubricsPanel } from './Rubric.jsx';

const TABS = [['rubrics', '루브릭'], ['scenarios', '시나리오 · 문서 보관함'], ['students', '학생 명단']];
const panel = { background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 16, padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 12 };
const inp = { boxSizing: 'border-box', height: 44, padding: '0 10px', border: `1px solid ${C.input}`, borderRadius: 10, fontSize: 14, fontFamily: font, color: C.ink, background: '#FFFFFF' };

function ScenariosPanel() {
  const nav = useNavigate();
  const [list, setList] = useState(null);
  const [f, setF] = useState('전체');
  const [err, setErr] = useState('');
  const [more, setMore] = useState({}); // 쓴 과제를 다 펼친 시나리오
  useEffect(() => { api.get('/scenarios').then(setList).catch((e) => { setErr(e.message); setList([]); }); }, []);
  const shown = (list || []).filter((s) => f === '전체' || TYPE[s.type][0] === f);
  return (
    <section style={panel}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        {/* 하나 고르기 = 회색 묶음 (단추 규칙 ①) — 사용자 2026-11-16 「시나리오 보관함은 왜 저리 엉망이래」 */}
        <span role="group" aria-label="과제 종류" style={{ display: 'inline-flex', padding: 3, gap: 2, borderRadius: 10, background: '#F2F4F6' }}>
          {['전체', '공격', '방어'].map((x) => <button key={x} type="button" aria-pressed={f === x} onClick={() => setF(x)} style={{ height: 38, padding: '0 16px', border: 'none', borderRadius: 8, background: f === x ? '#FFFFFF' : 'transparent', boxShadow: f === x ? '0 1px 2px rgba(0,0,0,0.08)' : 'none', color: f === x ? '#191F28' : '#6B7684', fontSize: 14, fontWeight: f === x ? 700 : 500, fontFamily: 'inherit', cursor: 'pointer' }}>{x}</button>)}
        </span>
        <span style={{ fontSize: 13, color: C.sub }}>{shown.length}개</span>
      </div>
      {err && <Notice kind="error">{err}</Notice>}
      {list === null ? <Loading /> : !shown.length ? <span style={{ color: C.sub }}>없음</span> : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 10, alignItems: 'start' }}>
          {shown.map((s) => (
            <article key={s.from} style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={chip(TYPE[s.type][1], TYPE[s.type][2])}>{TYPE[s.type][0]}</span>
                <b style={{ flex: 1, minWidth: 0, fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.hqOrderNo || s.name}</b>
              </div>
              {s.scenario && <span style={{ fontSize: 13 }}>{s.scenario}</span>}
              <span style={{ fontSize: 12, color: C.sub }}>{[s.unit, s.area].filter(Boolean).join(' · ')}</span>
              {s.sheets.length > 0 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>{s.sheets.map((n) => <span key={n} style={{ ...chip('#F2F4F6', C.sub), fontWeight: 500 }}>{n}</span>)}</div>}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', marginTop: 2 }}>
                <span style={{ fontSize: 12, color: C.sub }}>쓴 과제 {s.usedBy.length}개</span>
                {/* 최근 넷만 · 나머지는 「n개 더」 (과제 120여 개가 칩으로 늘어섰다) */}
                {(more[s.from] ? s.usedBy : [...s.usedBy].sort((a, b) => b.id - a.id).slice(0, 4)).map((u) => <button key={u.id} type="button" onClick={() => nav(`/i/${u.id}/Author`)} style={{ ...smallBtn(false), height: 40, fontFamily: mono }}>{u.code} <span style={{ fontFamily: font, fontSize: 11, color: C.sub }}>{(STATUS[u.status] || [''])[0]}</span></button>)}
                {s.usedBy.length > 4 && <button type="button" onClick={() => setMore({ ...more, [s.from]: !more[s.from] })} style={{ height: 40, padding: '0 12px', border: 'none', borderRadius: 10, background: '#F2F4F6', color: '#333D4B', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>{more[s.from] ? '접기' : `${s.usedBy.length - 4}개 더`}</button>}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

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
    <Frame title="설정" menu={TABS.map(([k, l]) => [l, `/i/settings/${k}`])} current={cur[1]}>
      {cur[0] === 'rubrics' && <RubricsPanel />}
      {cur[0] === 'scenarios' && <ScenariosPanel />}
      {cur[0] === 'students' && <StudentsPanel />}
    </Frame>
  );
}
