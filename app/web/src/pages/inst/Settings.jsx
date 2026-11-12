// 교관 메인 › 설정 (/i/settings/:tab — 교관 2026-11-01 「설정에 루브릭 외엔 있을 게 없나」 → 루브릭 · 시나리오 · 문서 보관함 · 학생 명단):
//   rubrics   — 공격 · 방어 루브릭 템플릿 (pages/inst/Rubric RubricsPanel)
//   scenarios — 과제에 넣은 상급부대 계획 · 명령 (GET /scenarios — 같은 명령은 한 줄, 어느 과제에 쓰였는지 · 그 과제 출제로)
//   students  — 학생장교 계정 (GET /students · POST · PUT 이름 / 비밀번호 초기화) — 지우기 없음 (답안이 남는다)
//               추가 · 초기화하면 공통 초기 비밀번호 (서버 INIT_PW) — 학생이 첫 로그인 때 새 비밀번호를 정한다 (2026-11-11)
import { useEffect, useState } from 'react';
import { idInput, NAME_MAX } from '../../../../shared/account.js';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../../data/api.js';
import { C, font, mono, btn, smallBtn, chip, Frame, Notice, Loading, TYPE, STATUS } from '../ui.jsx';
import { RubricsPanel } from './Rubric.jsx';

const TABS = [['rubrics', '루브릭'], ['scenarios', '시나리오 · 문서 보관함'], ['students', '학생 명단']];
const panel = { background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 16, padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 12 };
const inp = { boxSizing: 'border-box', height: 44, padding: '0 10px', border: `1px solid ${C.input}`, borderRadius: 10, fontSize: 14, fontFamily: font, color: C.ink, background: '#FFFFFF' };

function ScenariosPanel() {
  const nav = useNavigate();
  const [list, setList] = useState(null);
  const [f, setF] = useState('전체');
  const [err, setErr] = useState('');
  useEffect(() => { api.get('/scenarios').then(setList).catch((e) => { setErr(e.message); setList([]); }); }, []);
  const shown = (list || []).filter((s) => f === '전체' || TYPE[s.type][0] === f);
  return (
    <section style={panel}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        {['전체', '공격', '방어'].map((x) => <button key={x} type="button" aria-pressed={f === x} onClick={() => setF(x)} style={smallBtn(f === x)}>{x}</button>)}
        <span style={{ flex: 1, minWidth: 220, fontSize: 13, color: C.sub, textAlign: 'right' }}>과제 출제 › 문제지에서 넣은 상급부대 계획 · 명령 — 새 과제에서는 「시나리오 보관함에서 추가」로 가져옵니다</span>
      </div>
      {err && <Notice kind="error">{err}</Notice>}
      {list === null ? <Loading /> : !shown.length ? <span style={{ color: C.sub }}>없음</span> : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 10 }}>
          {shown.map((s) => (
            <article key={s.from} style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={chip(TYPE[s.type][1], TYPE[s.type][2])}>{TYPE[s.type][0]}</span>
                <b style={{ flex: 1, minWidth: 0, fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.hqOrderNo || s.name}</b>
              </div>
              <span style={{ fontSize: 13 }}>{s.scenario || '—'}</span>
              <span style={{ fontSize: 12, color: C.sub }}>{[s.unit, s.area].filter(Boolean).join(' · ')}</span>
              {s.sheets.length > 0 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>{s.sheets.map((n) => <span key={n} style={{ ...chip('#F2F4F6', C.sub), fontWeight: 500 }}>{n}</span>)}</div>}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', marginTop: 2 }}>
                <span style={{ fontSize: 12, color: C.sub }}>쓴 과제</span>
                {s.usedBy.map((u) => <button key={u.id} type="button" onClick={() => nav(`/i/${u.id}/Author`)} style={{ ...smallBtn(false), height: 40, fontFamily: mono }}>{u.code} <span style={{ fontFamily: font, fontSize: 11, color: C.sub }}>{(STATUS[u.status] || [''])[0]}</span></button>)}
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
  const [add, setAdd] = useState({ serial: '', name: '' });
  const [edit, setEdit] = useState(null); // { id, name }
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const load = () => api.get('/students').then(setList).catch((e) => { setErr(e.message); setList([]); });
  useEffect(() => { load(); }, []);
  const run = async (f, ok) => { setErr(''); setMsg(''); try { const r = await f(); setMsg(typeof ok === 'function' ? ok(r) : ok); await load(); } catch (e) { setErr(e.message); } };
  // 비밀번호 찾기 요청이 온 학생을 맨 위에 (태블릿 로그인 화면 「비밀번호 찾기」 — 초기화하면 요청이 닫힌다)
  const shown = (list || []).filter((u) => !q.trim() || u.serial.includes(q.trim()) || u.name.includes(q.trim()))
    .sort((a, b) => (b.pwRequestAt ? 1 : 0) - (a.pwRequestAt ? 1 : 0));
  // 아이디: 영문 소문자 · 숫자 (shared/account.js — 실제 군번은 받지 않는다 · 개인정보 보호)
  return (
    <section style={panel}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <b style={{ fontSize: 15 }}>학생장교 {list ? list.length : '…'}명</b>
        <input aria-label="찾기" placeholder="아이디 · 이름 찾기" value={q} onChange={(e) => setQ(e.target.value)} style={{ ...inp, width: 200 }} />
        <span style={{ flex: 1 }} />
        <input aria-label="새 학생 아이디" placeholder="아이디 (예: stu31)" autoCapitalize="none" spellCheck={false} value={add.serial} onChange={(e) => setAdd({ ...add, serial: idInput(e.target.value) })} style={{ ...inp, width: 150, fontFamily: mono }} />
        <input aria-label="새 학생 이름" placeholder="이름" maxLength={NAME_MAX} value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value })} style={{ ...inp, width: 140 }} />
        <button type="button" onClick={() => run(async () => { const r = await api.post('/students', add); setAdd({ serial: '', name: '' }); return r; }, (r) => `추가했습니다 · 초기 비밀번호 ${r.initPw} — 처음 로그인하면 새 비밀번호를 정합니다`)} style={btn(true, { height: 44 })}>학생 추가</button>
      </div>
      {err && <Notice kind="error">{err}</Notice>}
      {msg && !err && <Notice>{msg}</Notice>}
      {list === null ? <Loading /> : (
        <div className="st-grid" style={{ display: 'grid', gap: 6 }}>
          {shown.map((u) => (
            <div key={u.id} style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 52, padding: '4px 10px', border: `1px solid ${C.line}`, borderRadius: 10 }}>
              <span style={{ fontFamily: mono, fontSize: 14, width: 86, flex: 'none' }}>{u.serial}</span>
              {edit?.id === u.id ? (
                <>
                  <input aria-label={`${u.serial} 이름`} autoFocus maxLength={NAME_MAX} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') run(() => api.put(`/students/${u.id}`, { name: edit.name }).then(() => setEdit(null)), '이름을 고쳤습니다'); }} style={{ ...inp, flex: 1, minWidth: 0 }} />
                  <button type="button" onClick={() => run(() => api.put(`/students/${u.id}`, { name: edit.name }).then(() => setEdit(null)), '이름을 고쳤습니다')} style={smallBtn(true)}>저장</button>
                  <button type="button" onClick={() => setEdit(null)} style={smallBtn(false)}>취소</button>
                </>
              ) : (
                <>
                  <span style={{ flex: 1, minWidth: 0, fontSize: 14 }}>{u.name}{u.pwRequestAt && <span title="태블릿 로그인 화면에서 비밀번호 찾기 요청 — 「비밀번호 초기화」 로 처리" style={{ marginLeft: 8, padding: '2px 8px', borderRadius: 6, background: '#FFF3E0', color: '#C24700', fontSize: 12, fontWeight: 700 }}>비밀번호 찾기 요청</span>}</span>
                  <button type="button" onClick={() => setEdit({ id: u.id, name: u.name })} style={smallBtn(false)}>이름</button>
                  <button type="button" onClick={() => { if (window.confirm(`${u.serial} ${u.name} — 비밀번호를 초기 비밀번호로 초기화할까요? (로그인 중이면 로그아웃되고, 다음 로그인 때 새 비밀번호를 정합니다)`)) run(() => api.put(`/students/${u.id}`, { resetPassword: true }), (r) => `${u.serial} 비밀번호를 초기 비밀번호 ${r.initPw} 로 초기화했습니다`); }} style={smallBtn(false)}>비밀번호 초기화</button>
                </>
              )}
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
    <Frame title="설정" sub="교관 모드 · 루브릭 · 시나리오 · 문서 보관함 · 학생 명단" menu={TABS.map(([k, l]) => [l, `/i/settings/${k}`])} current={cur[1]}>
      {cur[0] === 'rubrics' && <RubricsPanel />}
      {cur[0] === 'scenarios' && <ScenariosPanel />}
      {cur[0] === 'students' && <StudentsPanel />}
    </Frame>
  );
}
