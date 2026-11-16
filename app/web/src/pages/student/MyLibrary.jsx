// 학생 · 도/서식 보관함 (/s/library — 첫 화면 이름 메뉴, 교관 「루브릭 · 학생 명단」 처럼 따로 들어가는 화면)
//   (사용자 2026-11-16 「도서식 보관함은 따로 메뉴를 파야하지 않을까 · 메인에서 이름 누르면 나오는 그곳에」 · 「그거는 따로 메뉴를 만들어서, 설정 처럼 들어가야」 ·
//    「보관함에서 편집, 삭제, 복제 등도 가능해야」)
//   내가 모든 과제에서 그린 도/서식 (답안 · 방책 · 종류마다 마지막 버전 — GET /me/overlays) 을 원본 보관함처럼 카드 격자로:
//   썸네일 · 이름 · 종류 · 과제 · 객체 수 · 저장 시각 / 거르기 = 종류 하나 고르기 + 과제
//   편집 → 그 답안의 도/서식 편집기 (쓰는 중인 답안 · 제출 · 마감 뒤는 보기) · 복제 → 쓰는 중인 답안의 방책으로 새 버전 · 삭제 → 그 방책의 그 도/서식 (쓰는 중인 답안만)
//   그리는 중에 바로 쓰는 것은 편집기 머리줄 「보관함」 서랍 (screens/overlay/ImportPanel) 그대로
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, when } from '../../data/api.js';
import { coasOf } from '../../data/answer.js';
import { MAP_LAYERS } from '../../../../shared/mdmp.js';
import { TAB_NAME, LAYER_COLOR } from '../../map/layers.js';
import { coaLabel } from '../../screens/overlay/doc.js';
import { Thumb, copyOf } from '../../screens/overlay/ImportPanel.jsx';
import { C, Frame, Notice, Loading } from '../ui.jsx';
import { notify } from '../LiveNotice.jsx';

const TAG = { enemy: ['#FFD4D6', '#A51926'], friendly: ['#C9E2FF', '#194AA6'], intel: ['#E6DDF0', '#4B2E73'], fire: ['#F7E3CF', '#7A2E00'], obstacle: ['#EADFCF', '#4A2E15'], sustain: ['#E5E8EB', '#025A37'], c2: ['#E5E8EB', '#333D4B'] };
const gray = (on = true) => ({ flex: 1, height: 44, border: 'none', borderRadius: 10, background: '#F2F4F6', color: on ? '#333D4B' : '#B0B8C1', fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: on ? 'pointer' : 'default' });
const segBtn = (on) => ({ height: 40, padding: '0 14px', border: 'none', borderRadius: 8, background: on ? '#FFFFFF' : 'transparent', boxShadow: on ? '0 1px 2px rgba(0,0,0,0.08)' : 'none', color: on ? '#191F28' : '#6B7684', fontSize: 14, fontWeight: on ? 700 : 500, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' });

export default function MyLibrary() {
  const nav = useNavigate();
  const [list, setList] = useState(null);
  const [err, setErr] = useState('');
  const [kind, setKind] = useState('');
  const [task, setTask] = useState('');
  const [dup, setDup] = useState(null); // 복제 창: 고른 도/서식
  const [targets, setTargets] = useState(null); // 쓰는 중인 답안 [{ sid, code, title, coas }]
  const [busy, setBusy] = useState(false);
  const load = () => api.get('/me/overlays').then(setList).catch((e) => { setErr(e.message); setList([]); });
  useEffect(() => { load(); }, []);
  // 복제할 곳: 쓰는 중인 답안 (진행 중 과제 · 제출 전) 과 그 답안의 방책
  const openDup = async (o) => {
    setDup(o); setTargets(null);
    try {
      const ts = (await api.get('/tasks')).filter((t) => t.status === 'open' && t.mine?.status === 'draft');
      const out = [];
      for (const t of ts) { const r = await api.get(`/tasks/${t.id}/mine`); out.push({ sid: r.submission.id, code: t.code, title: t.title, coas: o.layer === 'enemy' ? ['common'] : ['common', ...coasOf(r.submission)] }); }
      setTargets(out);
    } catch (e) { setErr(e.message); setTargets([]); }
  };
  const copyTo = async (t, coa) => {
    if (busy) return;
    setBusy(true);
    try {
      const { shapes, layers } = copyOf(dup, dup.submissionId === t.sid && String(dup.coa) === String(coa));
      await api.post(`/submissions/${t.sid}/overlays`, { layer: dup.layer, coa, name: dup.name || '', format: 'geo', shapes, layers, auto: false });
      notify(`[${t.code}] ${coaLabel(coa)} ${TAB_NAME[dup.layer]}에 복제`);
      setDup(null); await load();
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  const remove = async (o) => {
    if (!window.confirm(`[${o.taskCode}] ${coaLabel(o.coa)} ${TAB_NAME[o.layer]}\n모든 버전을 지웁니다. 되돌릴 수 없습니다.`)) return;
    try { await api.post(`/submissions/${o.submissionId}/sheet/delete`, { layer: o.layer, coa: o.coa }); notify('도/서식 삭제'); await load(); } catch (e) { setErr(e.message); }
  };

  const all = list || [];
  const tasks = [...new Map(all.map((o) => [o.taskId, `${o.taskCode} ${o.taskTitle}`])).entries()];
  const shown = all.filter((o) => (!kind || o.layer === kind) && (!task || String(o.taskId) === task));
  return (
    <Frame title="도/서식 보관함">
      <div style={{ columnSpan: 'all', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div role="group" aria-label="종류" style={{ display: 'inline-flex', flexWrap: 'wrap', padding: 3, gap: 2, borderRadius: 10, background: '#F2F4F6' }}>
            {[['', '전체'], ...MAP_LAYERS.map((k) => [k, TAB_NAME[k]])].map(([k, n]) => <button key={k || 'all'} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} style={segBtn(kind === k)}>{n}</button>)}
          </div>
          <select aria-label="과제" value={task} onChange={(e) => setTask(e.target.value)} style={{ height: 44, padding: '0 10px', borderRadius: 10, border: `1px solid ${C.input}`, background: '#FFFFFF', fontSize: 14, fontFamily: 'inherit', color: C.ink, maxWidth: 280 }}>
            <option value="">모든 과제</option>
            {tasks.map(([id, n]) => <option key={id} value={String(id)}>{n}</option>)}
          </select>
          <span style={{ flex: 1 }} />
          <span style={{ fontSize: 13, color: C.sub }}>{shown.length}개</span>
        </div>
        {err && <Notice kind="error">{err}</Notice>}
        {list === null ? <Loading /> : !shown.length ? <span style={{ fontSize: 14, color: C.sub, padding: '12px 4px' }}>{all.length ? '조건에 맞는 도/서식 없음' : '그린 도/서식 없음'}</span> : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 10 }}>
            {shown.map((o) => {
              const [bg, fg] = TAG[o.layer] || ['#F2F4F6', '#333D4B'];
              return (
                <article key={o.id} style={{ background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 16, padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div className="lib-thumb" style={{ borderRadius: 10, overflow: 'hidden', background: '#F2F4F6', aspectRatio: '3 / 2' }}><Thumb shapes={o.shapes} color={LAYER_COLOR[o.layer] || '#191F28'} /></div>
                  <b style={{ fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{o.name || `${TAB_NAME[o.layer]} (${coaLabel(o.coa)})`}</b>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ padding: '1px 8px', borderRadius: 999, fontSize: 11, fontWeight: 600, background: bg, color: fg }}>{TAB_NAME[o.layer]}</span>
                    <span style={{ fontSize: 12, color: o.writable ? '#1957C2' : C.sub }}>{o.writable ? '작성 중' : '제출함'}</span>
                  </span>
                  <span style={{ fontSize: 12, color: C.sub, lineHeight: 1.45, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>[{o.taskCode}] {coaLabel(o.coa)} | 객체 {(o.shapes || []).length} | {when(o.createdAt)}</span>
                  <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
                    <button type="button" style={gray()} onClick={() => nav(`/s/${o.taskId}/Overlay?layer=${o.layer}&coa=${o.coa}&back=lib`)}>{o.writable ? '편집' : '보기'}</button>
                    <button type="button" style={gray()} onClick={() => openDup(o)}>복제</button>
                    <button type="button" style={{ ...gray(o.writable), color: o.writable ? '#8A1420' : '#B0B8C1' }} disabled={!o.writable} title={o.writable ? undefined : '제출 · 마감한 답안은 지울 수 없습니다'} onClick={() => remove(o)}>삭제</button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
      {dup && (
        <div role="dialog" aria-label="복제할 곳" onClick={() => setDup(null)} style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(25,31,40,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: 520, maxWidth: '100%', maxHeight: '80vh', overflowY: 'auto', background: '#FFFFFF', borderRadius: 16, padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <b style={{ fontSize: 17, flex: 1 }}>복제할 곳</b>
              <button type="button" onClick={() => setDup(null)} style={{ height: 40, padding: '0 12px', borderRadius: 10, border: `1px solid ${C.input}`, background: '#FFFFFF', fontFamily: 'inherit', fontSize: 14, cursor: 'pointer' }}>닫기</button>
            </div>
            <span style={{ fontSize: 13, color: C.sub }}>[{dup.taskCode}] {coaLabel(dup.coa)} {TAB_NAME[dup.layer]} → 고른 방책의 {TAB_NAME[dup.layer]} 새 버전</span>
            {targets === null ? <Loading /> : !targets.length ? <span style={{ fontSize: 14, color: C.sub }}>쓰는 중인 답안 없음</span> : targets.map((t) => (
              <div key={t.sid} style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingTop: 6, borderTop: `1px solid ${C.line}` }}>
                <b style={{ fontSize: 14 }}>[{t.code}] {t.title}</b>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{t.coas.map((c) => <button key={c} type="button" disabled={busy} onClick={() => copyTo(t, c)} style={{ ...gray(!busy), flex: 'none', padding: '0 14px' }}>{coaLabel(c)}</button>)}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </Frame>
  );
}
