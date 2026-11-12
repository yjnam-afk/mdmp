// 과제 출제 › 문제지 (교관 출제 · 학생 1단계 보기 전용이 같이 쓴다 — 그래서 pages/problem) — the three things a student opens in 1단계, one tab each, so what is written here is what they read:
//   상급부대 계획 · 명령  the order itself in the 작전명령서 편집기 (표제 · 1. 상황 … 5. 지휘 및 통신 · 부록 — its 별지 투명도 are
//                        도면 drawn on the map, 투명도 편집) + 우리 부대 (one of its 3.다 예하부대 과업). The 핵심 항목 students read
//                        (임무 · 의도 · 작전개념 · 예하부대 과업 · 협조지시 · 적군) are taken from it by the server (task.brief).
//   작전지역 지도 · 적 상황 · 정보  (aetem IPB 1/5 · 2/5 — 학생은 IPB를 하지 않는다, 교관이 준다) 전술 지도 (명령서의 투명도 + IPB 1
//                        작전지역 · 관심지역) | 패널: 작전지역 식별 (우리 부대의 대대 구역 — 그림 판독이 작전투명도 지경선으로 자른 것) ·
//                        관심지역 식별 (여유 km) · 도엽 / 적 상황 (EnemyEval: 적 편제 · 적 부대 배치). 세로로 들면 위아래.
//   별지 그림 (문서의 투명도 그림)은 지도에 덮지 않는다 — 문서 › 투명도 그림 판독 (server figureRead)이 읽은 도형으로 그린다.
// The maps here are previews (no toolbar · tool rail: .pb-mini) so they get the height; 지도 크게 보기 has the controls.
// Top row: 훈련 시나리오명 · 「문서 ▾」 (작전명령 문서 가져오기: HWPX · PDF · DOC · DOCX · HWP · 작전계획 도구 JSON → POST
// /tasks/:id/hq/import · 시나리오 보관함 · 원문 보기 · 빼기). Everything autosaves: the editor → PUT /tasks/:id/hq (keep: drawing — the
// 투명도 편집기 saves with keep: order, so neither overwrites the other) · the rest → edit(patch) (PUT /tasks/:id).
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { api } from '../../data/api.js';
import { hqBundle, enemySheets, useHqImages } from '../../data/hq.js';
import { GeoEditorMap, hqOverlays } from '../../map/geo.jsx';
import { field } from '../../dc/wire.js';
import { C, ConfirmButton, FrameTitle } from '../ui.jsx';
import EnemyEval from '../EnemyEval.jsx';
import { ROLE } from '../../role.js';
import { tacLayersFor, enemyImagesFor } from '../../data/tacLayers.js';
import TacMap from './TacMap.jsx';

// 교관만 여는 창 (시나리오 보관함 · 적 상황 편집) — 학생 앱 빌드에는 들어가지 않는다 (src/role.js)
const ScenarioShelf = ROLE === 'student' ? null : lazy(() => import('../inst/ScenarioShelf.jsx'));
const HqSheets = ROLE === 'student' ? null : lazy(() => import('../inst/HqSheets.jsx'));
const OrderDoc = lazy(() => import('../OrderDoc.jsx'));
const OpordHost = lazy(() => import('../../opord/OpordHost.jsx'));
// 문제지는 상급부대 계획 · 명령 · 작전지역 지도 · 적 상황 · 정보 셋 — 「아군 현황」 탭은 뺐다 (교관 2026-10-30 「아군현황이 왜 질문지에 들어간거지」 「아군현황 빼고」)
const TABS = ['상급부대 계획 · 명령', '작전지역 지도', '적 상황 · 정보'];
const box = { boxSizing: 'border-box', border: `1px solid ${C.input}`, borderRadius: 10, padding: '8px 10px', fontSize: 14, lineHeight: 1.5, color: C.ink, fontFamily: 'inherit', background: '#FFFFFF' };
const btn = (primary) => ({ height: 44, padding: '0 14px', borderRadius: 10, fontSize: 14, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', border: primary ? 'none' : `1px solid ${C.input}`, background: primary ? C.green : '#FFFFFF', color: primary ? '#FFFFFF' : C.ink, display: 'inline-flex', alignItems: 'center' });
const filled = (x) => !!String(x || '').trim();
// 「문서 ▾」 메뉴 한 줄 — 모든 줄이 같은 모양 (아이콘 · 이름 · 설명 한 줄, 높이 56) (사용자 2026-11-12 「문서 드롭다운 선택지들이 레벨도 안 맞고 우후죽순」:
//   빼기만 빨간 글자 한 줄 · 설명 없는 줄과 있는 줄이 섞였다) · 무리 (가져오기 · 이 문서) 는 작은 회색 머리로 나눈다
const MI = { minHeight: 56, width: '100%', padding: '8px 12px', border: 'none', background: 'transparent', textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', borderRadius: 10, display: 'flex', alignItems: 'center', gap: 12 };
const ICONS = {
  file: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M12 18v-6M9 15l3 3 3-3" /></>,
  shelf: <><rect x="3" y="4" width="18" height="6" rx="1.5" /><rect x="3" y="14" width="18" height="6" rx="1.5" /></>,
  view: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  map: <><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z" /><path d="M9 4v14M15 6v14" /></>,
  trash: <><path d="M4 7h16M10 11v6M14 11v6" /><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></>
};
const MenuBody = ({ icon, sub, danger, children }) => <>
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={danger ? C.red : '#4E5968'} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none' }}>{ICONS[icon]}</svg>
  <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
    <span style={{ fontSize: 15, fontWeight: 600, color: danger ? C.red : C.ink }}>{children}</span>
    {sub && <span style={{ fontSize: 12, color: C.sub, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 280 }}>{sub}</span>}
  </span>
</>;
const MenuItem = ({ onClick, ...rest }) => <button type="button" role="menuitem" onClick={onClick} style={MI} className="hdr-item"><MenuBody {...rest} /></button>;
const MenuHead = ({ children }) => <span style={{ padding: '8px 12px 2px', fontSize: 12, fontWeight: 600, color: '#8B95A1' }}>{children}</span>;
const wait = <div style={{ flex: 1, color: C.sub, fontSize: 13, padding: 12 }}>불러오는 중…</div>;

// 명령서 읽기 결과 창 (가져오기 뒤 — 사용자 2026-11-12 「업로드할 때 뭐가 더 필요한지 명확히 안내 · 그 외는 직접 입력」):
//   직접 넣을 것 (✕) → 확인할 것 (!) → 읽은 것 (✓) 차례 · 줄마다 넣는 곳 + 그 탭으로 가기
const MARK = { ok: ['✓', '#0E8A55', '#E3F6EC'], warn: ['!', '#C24700', '#FFF1E0'], no: ['✕', '#D22030', '#FDE8EA'] };
function ImportReport({ report, onClose, onGo }) {
  const rows = report.rows || [];
  const groups = [['no', '직접 넣어야 할 것'], ['warn', '확인할 것'], ['ok', '읽은 것']].map(([k, n]) => [k, n, rows.filter((r) => r.ok === k)]).filter(([, , l]) => l.length);
  const cnt = (k) => rows.filter((r) => r.ok === k).length;
  return (
    <div role="dialog" aria-label="명령서 읽기 결과" style={{ position: 'fixed', inset: 0, zIndex: 70, background: 'rgba(0,0,0,.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: 'min(620px, 100%)', maxHeight: '88vh', display: 'flex', flexDirection: 'column', background: '#FFFFFF', borderRadius: 16, boxShadow: '0 12px 32px rgba(0,0,0,.25)', overflow: 'hidden' }}>
        <div style={{ padding: '16px 18px 12px', borderBottom: `1px solid ${C.line}`, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <b style={{ fontSize: 17 }}>명령서 읽기 결과</b>
          <span style={{ fontSize: 13, color: C.sub, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{report.name}</span>
          <span style={{ fontSize: 14, color: C.ink }}>읽음 <b style={{ color: MARK.ok[1] }}>{cnt('ok')}</b> · 확인 <b style={{ color: MARK.warn[1] }}>{cnt('warn')}</b> · 직접 입력 <b style={{ color: MARK.no[1] }}>{cnt('no')}</b></span>
        </div>
        <div style={{ overflowY: 'auto', padding: '6px 18px 12px', display: 'flex', flexDirection: 'column', gap: 4 }}>
          {groups.map(([k, n, l]) => (
            <div key={k} style={{ display: 'flex', flexDirection: 'column' }}>
              <b style={{ fontSize: 13, color: MARK[k][1], margin: '10px 0 4px' }}>{n} {l.length}</b>
              {l.map((r) => (
                <div key={r.label} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '8px 0', borderTop: `1px solid ${C.line}` }}>
                  <span aria-hidden="true" style={{ flex: 'none', width: 22, height: 22, borderRadius: '50%', background: MARK[k][2], color: MARK[k][1], fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{MARK[k][0]}</span>
                  <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <span style={{ fontSize: 14, fontWeight: 600, color: C.ink }}>{r.label}</span>
                    <span style={{ fontSize: 13, color: C.sub, overflowWrap: 'anywhere' }}>{r.value}</span>
                    {k !== 'ok' && r.fix && <span style={{ fontSize: 12, color: C.ink }}>넣는 곳: {r.fix}</span>}
                  </div>
                  {k !== 'ok' && r.tab != null && <button type="button" onClick={() => onGo(r.tab)} style={{ ...btn(false), flex: 'none', height: 34, fontSize: 13, padding: '0 10px' }}>{TABS[r.tab]} ›</button>}
                </div>
              ))}
            </div>
          ))}
        </div>
        <div style={{ padding: 12, borderTop: `1px solid ${C.line}`, display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" onClick={onClose} style={{ ...btn(true), minWidth: 120, justifyContent: 'center' }}>확인</button>
        </div>
      </div>
    </div>
  );
}

// 도식 → 지도 결과 카드 (사내 AI 가 별지 그림 속 지명을 명령서 좌표와 맞춰 그림을 지도에 겹치고 부대 부호를 찾는다 — server figureRead)
//   요약 한 줄 (겹친 그림 n/m · 찾은 부호 · 대대 구역) → 그림마다 한 줄 (✓ 겹침 / ✗ 못 겹침 — 까닭) → 전투편성 그림 줄. ✕ 로 닫는다
function FigResult({ fig, onClose }) {
  const box = { display: 'flex', flexDirection: 'column', gap: 8, padding: '12px 14px', borderRadius: 12, border: `1px solid ${C.line}`, background: '#FFFFFF', fontSize: 13, color: C.ink };
  const x = <button type="button" aria-label="결과 닫기" onClick={onClose} style={{ marginLeft: 'auto', width: 32, height: 32, border: 'none', borderRadius: 8, background: 'transparent', color: C.sub, fontSize: 16, cursor: 'pointer' }}>✕</button>;
  if (fig.state === 'running') return <div role="status" style={{ ...box, flexDirection: 'row', alignItems: 'center' }}><b>도식을 지도에 겹치는 중…</b><span style={{ color: C.sub }}>사내 AI · 1~2분 걸립니다</span></div>;
  if (fig.state === 'failed') return <div role="alert" style={{ ...box, borderColor: '#FEAFB4' }}><div style={{ display: 'flex', alignItems: 'center' }}><b style={{ color: C.red }}>도식을 지도에 겹치지 못했습니다</b>{x}</div><span style={{ color: C.sub }}>{fig.error}</span></div>;
  const rep = fig.report || [], ok = rep.filter((r) => r.ok).length;
  const red = rep.reduce((a, r) => a + (r.red || 0), 0), blue = rep.reduce((a, r) => a + (r.blue || 0), 0);
  const chip = (t, col) => <span style={{ padding: '3px 10px', borderRadius: 999, background: '#F2F4F6', fontWeight: 600, color: col || C.ink, whiteSpace: 'nowrap' }}>{t}</span>;
  return (
    <div role="status" style={box}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <b style={{ fontSize: 14 }}>도식 → 지도 결과</b>
        {chip(`지도에 겹침 ${ok} / ${rep.length}장`, ok === rep.length ? '#027648' : ok ? '#B25E00' : C.red)}
        {fig.library ? chip('투명도: 보관함 (사람이 그린 것)') : chip(`적 부호 ${red} · 아군 부호 ${blue}`)}
        {fig.sectors?.length > 0 && chip(`대대 구역 ${fig.sectors.join(' · ')}`)}
        {x}
      </div>
      {rep.length > 0 && <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {rep.map((r, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'baseline', gap: 8, lineHeight: 1.5 }}>
            <span style={{ flex: 'none', fontWeight: 700, color: r.ok ? '#027648' : C.red }}>{r.ok ? '✓' : '✗'}</span>
            <span style={{ flex: 'none', fontWeight: 600 }}>{r.title}</span>
            <span style={{ color: C.sub }}>{r.ok ? `지도에 겹침${r.red || r.blue ? ` · 부호 ${(r.red || 0) + (r.blue || 0)}개` : ''}` : r.why}</span>
          </div>
        ))}
      </div>}
      {fig.taskOrg && <span style={{ color: C.sub }}>전투편성 그림: {fig.taskOrg.ok ? `전투편성표로 읽음 (${fig.taskOrg.kind === 'chart' ? '편성도' : '표'} · 부호 ${fig.taskOrg.units ?? '?'}개) — 원문과 맞는지 확인하세요` : `읽지 못함 (${fig.taskOrg.why})`}</span>}
    </div>
  );
}

// student: 학생 문제지 반쪽 (pages/student/ProblemPane.jsx) 이 이 같은 화면을 보기 전용으로 쓴다 — 교관이 출제에서 본 그대로 (교관 2026-10-29
//   「교관 문제출제 영역이 변경되었는데 왜 학생쪽은 이렇게 나오나」). 머리 줄은 시나리오명 입력 · 문서 메뉴 대신 과제 요약 (유형 · 시나리오명 ·
//   작전 부대 · 상급부대 명령 · 작전 지역 · 제한시간 — 1단계 답안지의 요약 카드가 이리로) + 「접기」 (onFold). 편집 단추 · 입력은 글로.
export default function ProblemSheet({ task, editable, edit, setTask, rerender, student = false, onFold, tab0 = 0, onTab }) {
  const [tab, setTabState] = useState(Math.min(TABS.length - 1, tab0));
  const setTab = (i) => { setTabState(i); onTab?.(i); };
  if (student) editable = false;
  const [pop, setPop] = useState(null); // 'shelf' | 'sheets'
  const [doc, setDoc] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  // the editor is mounted once per document: a new one (가져오기 · 보관함 · 빼기) bumps epoch; its own saves don't remount it
  const [epoch, setEpoch] = useState(0);
  const [menu, setMenu] = useState(false);
  const fileRef = useRef(null);
  const mounted = useRef(-1);
  const brief = task.brief || {};
  const hq = task.hq;
  const bundle = hq ? hqBundle(task, rerender) : null;
  const enemyIds = bundle ? enemySheets(bundle, task) : [];
  // 별지 그림 (문서에서 가져온 투명도 그림) · 정보 부록의 그림 = 적 작전예상도 …
  const images = useHqImages(task.id, bundle);
  // 우리 부대 선택지: 명령서 예하부대 과업의 부대 + 그림 판독 (작전투명도) 이 구역을 자른 대대 (미군식 명령서처럼 과업 표가 안 읽힌 문서)
  const ukey = (u) => String(u || '').replace(/\s/g, '').replace(/^제/, '');
  const units = [...(brief.units || []).filter((u) => filled(u.unit)),
    ...(bundle?.sectors || []).filter((s) => s?.unit && !(brief.units || []).some((u) => ukey(u.unit) === ukey(s.unit))).map((s) => ({ unit: s.unit, fig: true }))];
  const run = async (fn, replaces = false) => {
    setBusy(true); setErr('');
    try { setTask(await fn()); if (replaces) setEpoch((n) => n + 1); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const pick = (e) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    run(async () => {
      const { importReport, ...t } = await api.upload(`/tasks/${task.id}/hq/import?name=${encodeURIComponent(f.name)}`, f);
      if (importReport) { setReport(importReport); setReportOpen(true); }
      return t;
    }, true);
  };
  // 명령서 읽기 결과 (가져오기 뒤 창): 읽은 것 · 확인할 것 · 직접 넣을 것 — 「문서 ▾ › 읽기 결과」 로 다시
  const [report, setReport] = useState(null);
  const [reportOpen, setReportOpen] = useState(false);
  // 별지 그림 판독 (사내 AI — server figureRead): starts after a document import, or from 문서 ▾; its state polled while it runs,
  // the order (editor) reloaded when it is done
  const [fig, setFig] = useState(null);
  const [figKick, setFigKick] = useState(0);
  useEffect(() => {
    let dead = false, t = 0;
    const poll = async (was) => {
      const f = await api.get(`/tasks/${task.id}/hq/figures`).catch(() => null);
      if (dead || !f) return;
      setFig(f);
      if (was === 'running' && f.state !== 'running') { setTask(await api.get(`/tasks/${task.id}`)); setEpoch((n) => n + 1); }
      if (f.state === 'running') t = setTimeout(() => poll('running'), 3000);
    };
    if (hq && editable) poll(fig?.state);
    return () => { dead = true; clearTimeout(t); };
  }, [task.id, hq?.savedAt, busy, figKick]);
  const readFigs = () => api.post(`/tasks/${task.id}/hq/figures`, {}).then((f) => { setFig(f); setFigKick((n) => n + 1); }).catch((e) => setErr(e.message));
  // 도식 → 지도 결과: 한 줄에 다 이어 붙이면 못 읽는다 (사용자 2026-11-12 「결과 메시지 저렇게 나오면 알아보냐」) → 결과 카드 (FigResult)
  const [figHide, setFigHide] = useState(false);
  useEffect(() => { if (fig?.state === 'running') setFigHide(false); }, [fig?.state]);
  const saveOrder = async (b) => setTask(await api.put(`/tasks/${task.id}/hq`, { bundle: b, name: hq?.name || '직접 작성 · 상급부대 작전명령', keep: 'drawing' }));
  const viewDoc = async () => { try { setDoc((await api.get(`/tasks/${task.id}/hq`)).bundle); } catch (e) { setErr(e.message); } };
  const done = [filled(brief.mission) && filled(task.hqOrderNo), filled(task.area) && hq?.show.length > 0, filled(brief.enemy) || enemyIds.length > 0, filled(task.currentEval)];
  const map = (ids, label, imgs = []) => !hq ? <div style={{ flex: 1, minHeight: 200, borderRadius: 10, border: `1.5px dashed ${C.input}`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: C.sub, fontSize: 13 }}>투명도 없음</div>
    : !bundle ? wait
    : <div style={{ flex: 1, minHeight: 200, borderRadius: 10, overflow: 'hidden', border: `1px solid ${C.line}`, position: 'relative' }}>
        <GeoEditorMap key={label + (hq.savedAt || '') + ids.join()} className="pb-mini" overlays={hqOverlays(bundle, ids)} images={imgs} height="100%" chip={label} docKey={'pb' + task.id + label} label={label} />
      </div>;
  // 투명도 편집 (명령서의 별지 투명도 · IPB 시트): 「상급부대 계획 · 명령」 머리 줄 · 작전지역 / 적 상황 탭에서는 그 탭 이름으로
  // 전술 지도 (aetem IPB): the order's 투명도 (별지 sheets) + IPB 1 작전지역 · 관심지역 — every sheet with something on it
  // (화력 · 장애물 투명도는 같은 바탕 그림이라 겹친다 — 전술 지도에는 작전투명도 · 적 작전예상도만, aetem 전술 지도처럼)
  // 탭마다 다른 지도: 작전지역 지도 = 작전지역 · 관심지역 · 책임지역 구역 · 통제수단 (지경선 · 전단) / 적 상황 = 적 작전예상도 · 작전지역 윤곽
  // 레이어는 학생 문제지 반쪽 (pages/student/ProblemPane) 과 같은 모듈 (data/tacLayers.js) — 교관이 본 그대로를 학생이 본다
  const tacLayers = !hq ? [] : tab === 1 ? tacLayersFor(hq, 'ao') : tacLayersFor(hq, 'enemy', enemyIds);
  const tacIds = tacLayers.map((l) => l.id);
  // 적 상황 탭: 지도에 맞춘 적 상황판 그림 (sheetGeo) 을 부호 아래 깐다 — 그림 판독은 부대 부호만 도형으로 뽑으므로 화살표 · 선은 그림으로 본다
  const tacImages = tab === 2 ? enemyImagesFor(bundle, images, enemyIds) : [];
  // 작전지역 편집 · 관심지역 편집 (aetem): 이 전술 지도에서 정점을 끌어 고친다 → brief.aoManual · aoiManual (서버가 구역 · 관심지역을 다시)
  const [aoEdit, setAoEdit] = useState(null); // 'ao' | 'aoi'
  // 적 부대 배치: 적 상황 탭의 「지도에 배치」 · 「위치 찍기」 — 전술 지도를 누른 자리 (TacMap pick)
  const [mapPick, setMapPick] = useState(null);
  useEffect(() => setMapPick(null), [tab]);
  const aoTimer = useRef(0);
  // 작전지역이 안 나온 문서 (좌표가 가려진 명령서 · 지경선 없는 그림 투명도): 투명도 도형 한가운데 (없으면 기본 지역) 에 4 km 네모를 놓고 편집을 연다
  const drawAo = () => {
    const pts = (bundle?.drawing?.shapes || []).flatMap((x) => x.points || []).filter((p) => Array.isArray(p) && Number.isFinite(p[0]));
    const [cx, cy] = pts.length ? [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length] : [128.2, 37.9];
    const dx = 0.023, dy = 0.018; // ≈ 2 km
    const ring = [[cx - dx, cy + dy], [cx + dx, cy + dy], [cx + dx, cy - dy], [cx - dx, cy - dy]];
    edit({ brief: { ...brief, aoManual: ring } });
  };
  const saveRing = (k, pts) => { clearTimeout(aoTimer.current); aoTimer.current = setTimeout(() => edit({ brief: { ...brief, [k]: pts } }), 700); };
  const aoShapes = (bundle?.drawing?.shapes || []).filter((x) => x.layer === 'ipb_ao' && x.type === 'polygon');
  const aoShape = aoShapes.find((x) => x.id === 'auto-z-ao') || aoShapes.find((x) => /^auto-fig-ao/.test(x.id) && !/aoi/.test(x.id)) || aoShapes.find((x) => /작전지역/.test(x.label?.text || ''));
  const aoiShape = aoShapes.find((x) => x.id === 'auto-z-aoi' || x.id === 'auto-fig-aoi') || aoShapes.find((x) => /관심지역/.test(x.label?.text || ''));
  // 책임지역 구역 (aetem ao_zones — server drawArea): 구역 넓이 · 깊이 · 경고
  const az = bundle?.aoZones;
  // 우리 부대 선택지: 작전투명도의 지경선 표기에서 면이 닫히는 대대만 작전지역이 나온다 (aetem 은 대대가 시나리오에 고정) — 안 닫히는 대대는 표시
  const bnOf = (u) => String(u || '').match(/(\d+)\s*대대/)?.[1] || null;
  const faceless = (u) => az && az.battalions?.length > 0 && bnOf(u) && !az.battalions.includes(bnOf(u));
  const unitOpts = units.map((u) => <option key={u.unit} value={u.unit}>{u.unit}{faceless(u.unit) ? ' · 투명도에 면 없음' : ''}</option>);
  // 깊이: 끄는 동안은 화면만 (dz), 멈추면 한 번 저장 → 서버가 구역을 다시 자르고 지도가 바뀐다. 경계지역 깊이는 전방 한계보다 앞으로 못 간다 (aetem 검증과 같음)
  const [dz, setDz] = useState(null);
  const zd = dz || brief.zoneDepths || {};
  const dzTimer = useRef(0);
  const frontOf = (z) => z.forward_limit_km ?? az?.params?.front_edge_km ?? az?.params?.security_km ?? 5;
  const setDepth = (k, v) => {
    const n = { ...zd };
    if (v === '' || !(Number(v) > 0)) delete n[k]; else n[k] = Number(v);
    if (n.security_depth_km != null && n.security_depth_km >= frontOf(n)) n.security_depth_km = Math.max(0.2, Math.round((frontOf(n) - 0.1) * 10) / 10);
    setDz(n);
    clearTimeout(dzTimer.current);
    dzTimer.current = setTimeout(() => { edit({ brief: { ...brief, zoneDepths: n } }); setDz(null); }, 600);
  };
  const panel = { background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 12, padding: 12, display: 'flex', flexDirection: 'column', gap: 8 };
  // 작전지역 편집 (ipb_ao) · 적 상황 편집 (the 적 sheets) — the order's 투명도 are edited in its 부록 도면 (열기)
  const editSheets = (label, only) => editable && <button style={{ ...btn(false), flex: 'none' }} onClick={() => setPop({ label, only })}>{label}</button>;
  // 지도 크게 보기: the same map full screen (닫기)
  const [big, setBig] = useState(null); // { ids, label }
  const bigBtn = (ids, label, imgs = []) => hq && bundle && <button style={btn(false)} onClick={() => setBig({ ids, label, imgs })}>지도 크게 보기</button>;
  // the editor: wait for the stored document once, then keep it mounted (its autosave updates task.hq)
  const editorReady = mounted.current === epoch || !hq || !!bundle;
  if (tab === 0 && editorReady) mounted.current = epoch;

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* 훈련 시나리오명 · 「문서 ▾」 · the tabs (학생 1단계의 세 버튼) — one row in landscape, two in portrait (.pb-head) */}
      <div className="pb-head">
        {student ? (
          // 과제 요약 (학생): 유형 · 시나리오명 / 작전 부대 · 상급부대 계획 · 명령 · 작전 지역 · 제한시간 — 작전명령서 위
          <div className="pb-scn pb-sum" style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <span style={{ flex: 'none', padding: '2px 9px', borderRadius: 999, fontSize: 12, fontWeight: 600, background: task.type === 'def' ? '#C9E2FF' : '#FFD4D6', color: task.type === 'def' ? '#194AA6' : '#A51926' }}>{task.type === 'def' ? '방어' : '공격'}</span>
              {/* 과제명 (시나리오명은 과제명과 하나로 — 사용자 2026-11-12) */}
              <b style={{ fontSize: 14, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>[{task.code}] {task.title}</b>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 14px', fontSize: 12, color: C.sub }}>
              {[['작전 부대', task.unit], ['우리 부대 (명령서의)', brief.oursUnit], ['상급부대 계획 · 명령', task.hqOrderNo], ['작전 지역', task.area], ['제한시간', task.minutes ? (task.minutes % 60 ? `${Math.floor(task.minutes / 60)}시간 ${task.minutes % 60}분` : `${task.minutes / 60}시간`) : '']]
                .filter(([, v]) => filled(v)).map(([n, v]) => <span key={n}>{n} <b style={{ color: C.ink }}>{v}</b></span>)}
            </div>
          </div>
        ) : (
        // 교관: 훈련 시나리오명 입력 칸 없음 — 과제명과 하나로 (사용자 2026-11-12 「과제명과 훈련시나리오명을 달리해야 해??」 → ㅇㅇ).
        //   자리는 비워 두어 「문서 ▾」 · 탭이 같은 줄 오른쪽에 그대로 (과제명은 위 머리줄에 있다)
        <span className="pb-scn" style={{ minWidth: 0 }} />
        )}
        {student && onFold && <button type="button" className="pb-fold pp-fold" onClick={onFold} title="문제지 접기 — 답안지를 넓게" style={{ ...btn(false), height: 36, padding: '0 10px', fontSize: 13, flex: 'none' }}>접기 ▴</button>}
        <input ref={fileRef} type="file" accept=".hwpx,.pdf,.doc,.docx,.hwp,.odt,.rtf,.json" disabled={busy} onChange={pick} style={{ display: 'none' }} />
        {/* 문서: 가져오기 · 보관함 · 원문 · 빼기 in one menu */}
        {!student && <div style={{ position: 'relative', flex: 'none' }}>
          <button type="button" aria-expanded={menu} onClick={() => setMenu(!menu)} style={{ ...btn(!hq && editable), minWidth: 120, justifyContent: 'center' }}>{busy ? '문서 읽는 중…' : hq ? '문서 ▾' : '문서 가져오기 ▾'}</button>
          {menu && <>
            <div onClick={() => setMenu(false)} style={{ position: 'fixed', inset: 0, zIndex: 40 }} />
            <div role="menu" style={{ position: 'absolute', right: 0, top: 48, zIndex: 41, minWidth: 260, background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 12, boxShadow: '0 8px 24px rgba(0,0,0,.18)', padding: 6, display: 'flex', flexDirection: 'column' }}>
              {editable && <MenuHead>가져오기</MenuHead>}
              {editable && <MenuItem icon="file" onClick={() => { setMenu(false); fileRef.current?.click(); }} sub="HWPX · PDF · DOCX · HWP · 작전계획 도구 JSON">명령서 가져오기</MenuItem>}
              {editable && <MenuItem icon="shelf" onClick={() => { setMenu(false); setPop('shelf'); }} sub="다른 과제에서 쓴 명령 · 투명도">보관함에서 가져오기</MenuItem>}
              {hq && <MenuHead>이 문서{hq.name ? ` · ${hq.name}` : ''}</MenuHead>}
              {hq && hq.hasOrder !== false && <MenuItem icon="view" onClick={() => { setMenu(false); viewDoc(); }} sub="가져온 명령서를 읽기 전용으로">원문 보기</MenuItem>}
              {hq && report && <MenuItem icon="view" onClick={() => { setMenu(false); setReportOpen(true); }} sub="읽은 것 · 직접 넣어야 할 것">읽기 결과</MenuItem>}
              {editable && bundle?.sheetImages && <MenuItem icon="map" onClick={() => { setMenu(false); readFigs(); }} sub="별지 그림 속 지명으로 지도에 겹치고 부대 부호 찾기 (사내 AI)">도식을 지도에 겹치기</MenuItem>}
              {editable && hq && <>
                <span aria-hidden="true" style={{ height: 1, background: C.line, margin: '4px 6px' }} />
                <ConfirmButton style={MI} className="hdr-item" disabled={busy} ask="명령서와 그 문서로 만든 투명도 · 적 편제 · 작전지역을 뺄까요?" onConfirm={() => { setMenu(false); run(() => api.delete(`/tasks/${task.id}/hq`), true); }}>
                  <MenuBody icon="trash" danger sub="명령서 · 투명도 · 별지 그림 · 적 편제 · 작전지역을 이 과제에서 뺍니다">문서 빼기</MenuBody>
                </ConfirmButton>
              </>}
            </div>
          </>}
        </div>}
      <div role="tablist" aria-label="문제지" className="pb-tabs" style={{ display: 'flex', gap: 6 }}>
        {TABS.map((n, i) => (
          <button key={n} role="tab" aria-selected={tab === i} onClick={() => setTab(i)}
            style={{ flex: 1, minWidth: 0, height: 44, whiteSpace: 'nowrap', borderRadius: 12, fontSize: 14, fontWeight: tab === i ? 700 : 500, fontFamily: 'inherit', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
              background: tab === i ? C.dark : '#FFFFFF', color: tab === i ? '#FFFFFF' : C.ink, border: `1.5px solid ${tab === i ? C.dark : C.input}` }}>
            {n}<span aria-label={done[i] ? '입력됨' : '비어 있음'} style={{ width: 8, height: 8, borderRadius: '50%', background: done[i] ? '#15C47E' : '#D1D6DB' }} />
          </button>
        ))}
      </div>
      </div>
      {err && <span role="alert" style={{ fontSize: 12, color: C.red }}>{err}</span>}
      {fig && fig.state !== 'none' && !figHide && <FigResult fig={fig} onClose={() => setFigHide(true)} />}
      {reportOpen && report && <ImportReport report={report} onClose={() => setReportOpen(false)} onGo={(i) => { setReportOpen(false); setTab(i); }} />}

      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {tab === 0 && <>
          <div style={{ flex: 1, minHeight: 0, display: 'flex' }}>
            {/* 학생: 편집기가 아니라 보기 전용 명령서 (기본문 · 부록 · 투명도 — 목차 레일) — 교관 2026-10-29 「에디터가 바로 들어가면 어카냐, 학생 화면이야」 */}
            {student ? (!bundle ? wait : <Suspense fallback={wait}><OrderDoc inline bundle={bundle} title={hq?.name} taskId={task.id} onClose={null} heading={{ issuing_unit: String(task.hqOrderNo || '').replace(/\s*작전\s*(명령|계획).*$/, ''), order_number: task.hqOrderNo, map_ref: task.area }} /></Suspense>)
            : editorReady ? (
              <Suspense fallback={wait}>
                <OpordHost key={epoch} embed minBody kind="higher" title="상급부대 작전명령" bundle={hq ? bundle : null} readOnly={!editable} onSave={saveOrder} images={images}
                  headingExtra={<>{student && brief.oursUnit && <span style={{ flex: 'none', fontSize: 12, color: C.sub }}>우리 부대 <b style={{ padding: '2px 8px', borderRadius: 999, background: C.greenL, color: C.ink, fontSize: 12 }}>{brief.oursUnit}</b></span>}
                    {!student && units.length > 0 &&
                    // 우리 부대: one of the order's 예하부대 (3. 실시 다. 예하부대 과업) — students get its 과업 as theirs (작전지역 · 관심지역 = 그 대대 구역)
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: C.sub, flex: 'none' }}>우리 부대
                      <select value={brief.oursUnit || ''} disabled={!editable || !units.length} onChange={(e) => edit({ brief: { ...brief, oursUnit: e.target.value } })} aria-label="우리 부대"
                        style={{ height: 36, maxWidth: 200, padding: '0 8px', borderRadius: 10, border: `1.5px solid ${brief.oursUnit ? C.green : C.input}`, background: brief.oursUnit ? C.greenL : '#FFFFFF', fontSize: 14, fontWeight: 600, fontFamily: 'inherit', color: C.ink }}>
                        <option value="">고르기</option>
                        {unitOpts}
                      </select>
                    </label>}
                  </>} />
              </Suspense>
            ) : wait}
          </div>
        </>}
        {/* 작전지역 지도 · 적 상황 (aetem IPB 1/5 · 2/5): 전술 지도 (명령서의 투명도 + 작전지역 · 관심지역) | 오른쪽 패널 — 세로로 들면 위아래 */}
        {(tab === 1 || tab === 2) && (
          <div className="pb-split" style={{ flex: 1, minHeight: 0 }}>
            <div style={{ flex: 1.5, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <b style={{ color: C.ink, fontSize: 13 }}>전술 지도</b>
              {!hq ? map([], '전술 지도') : !bundle ? wait : (
                <TacMap key={tab} student={student} bundle={bundle} layers={tacLayers} images={tacImages} pick={tab === 2 ? mapPick : null} docKey={'tac' + task.id + ':' + tab + ':' + (hq.savedAt || '')} label="전술 지도"
                  // 크게: 교관 (고칠 수 있을 때) = 그 탭의 투명도를 편집기 (그리기 도구 · 레이어 — HqSheets) 로 · 학생 · 읽기 전용 = 보기 지도
                  // (교관 2026-10-30 「크게 보는데 왜 편집기 툴이 안 보이는데」 — editSheets 가 정의만 있고 이어진 곳이 없었다)
                  // 작전지역 지도는 그리기 편집기가 필요 없다 (사용자 2026-11-12) — 작전지역 · 관심지역은 오른쪽 「작전지역 편집」으로 꼭짓점만 고친다 → 늘 보기 지도
                  onBig={() => (editable && tab === 2
                    ? setPop({ label: '적 상황 편집', only: [...new Set([...tacLayers.map((l) => l.of || l.id), 'ipb_enemy'])] })
                    : setBig({ tac: tacLayers, label: tab === 1 ? '작전지역 지도' : '적 상황', imgs: tacImages }))}
 />
              )}
            </div>
            {/* 학생: 작전지역 지도의 속성 패널 (작전지역 · 관심지역 · 구역 수치) 은 없다 — 지도만 (교관 2026-10-29 「지도의 속성정보는 안 나와도 돼」) */}
            {!(student && tab === 1) && <div className="pb-side" style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 8, overflowY: 'auto' }}>
              {tab === 1 ? <>
                <div style={panel}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><b style={{ flex: 1, fontSize: 15 }}>작전지역 식별</b>
                    {editable && aoShape && <button type="button" aria-pressed={aoEdit === 'ao'} onClick={() => setAoEdit(aoEdit === 'ao' ? null : 'ao')} style={{ ...btn(aoEdit === 'ao'), flex: 'none' }}>{aoEdit === 'ao' ? '작전지역 편집 종료' : '작전지역 편집'}</button>}
                    {editable && hq && !aoShape && <button type="button" onClick={drawAo} style={{ ...btn(true), flex: 'none' }}>작전지역 그리기</button>}</div>
                  {editable && brief.aoManual && <button type="button" onClick={() => { setAoEdit(null); edit({ brief: { ...brief, aoManual: null } }); }} style={{ ...btn(false), height: 36, fontSize: 13 }}>자동 시드로 되돌리기 (책임지역을 단순화한 고리)</button>}
                  {/* aetem: 작전지역 (AO) 고리 n지점 · 책임지역 = 지경선으로 자른 면 (구역은 이 면에서) */}
                  <span style={{ fontSize: 13, color: aoShape ? C.ink : C.sub }}>{aoShape ? `${aoShape.label?.text || '작전지역'} · ${aoShape.points.length}지점${brief.aoManual ? ' · 직접 고침' : ' · 자동 시드'}` : '작전지역 없음'}</span>
                  {/* 근사 작전지역 (지경선 · 「작전지역은 …연하는」 문구가 없어 과업 좌표 · 지도 모서리로) — aetem 시드 사슬과 같음 */}
                  {aoShape && !brief.aoManual && az?.guess && <span style={{ fontSize: 12, color: '#C24700' }}>※ {az.guess.note}입니다 — 명령서에 지경선이나 「작전지역은 …을 연하는」 문구가 없어서입니다. 「작전지역 편집」으로 꼭짓점을 맞추세요</span>}
                  {aoShape && !student && !brief.oursUnit && <span style={{ fontSize: 12, color: C.sub }}>우리 부대를 아직 안 골라 제1대대 기준으로 그렸습니다 (aetem 기본)</span>}
                  {az?.sectorKm2 != null && <span style={{ fontSize: 12, color: C.sub }}>책임지역 (작전투명도의 지경선으로 자른 제{az.battalion}대대 면) · {az.sectorKm2} km² — 구역 넷은 이 면에서 자릅니다{az.battalions?.length > 1 ? ` · 면이 닫히는 대대: ${az.battalions.map((x) => '제' + x + '대대').join(' · ')}` : ''}</span>}
                  {az && !aoShape && az.warnings?.map((w, i) => <span key={i} role="alert" style={{ fontSize: 12, color: '#C24700' }}>※ {w}</span>)}
                  {az && !aoShape && az.battalions?.length > 0 && <span style={{ fontSize: 12, color: C.sub }}>이 작전투명도의 지경선 표기로 면이 닫히는 대대: {az.battalions.map((x) => '제' + x + '대대').join(' · ')} — 우리 부대를 그중에서 고르거나, 상급부대 계획 · 명령의 작전투명도 도면에서 지경선의 좌 · 우 부대 표기를 채우세요</span>}
                  {!az && !aoShape && <span style={{ fontSize: 12, color: C.sub }}>작전투명도에 지경선 (좌 · 우 대대 표기) · 전단 · 전투초가 그려지면 그 선으로 대대 면을 자릅니다</span>}
                  {student && brief.oursUnit && <span style={{ fontSize: 13, color: C.sub }}>우리 부대 <b style={{ color: C.ink }}>{brief.oursUnit}</b></span>}
                  {!student && units.length > 0 && <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: C.sub }}>우리 부대
                    <select value={brief.oursUnit || ''} disabled={!editable} onChange={(e) => edit({ brief: { ...brief, oursUnit: e.target.value } })} aria-label="우리 부대 (작전지역)"
                      style={{ height: 40, flex: 1, padding: '0 8px', borderRadius: 10, border: `1.5px solid ${brief.oursUnit ? C.green : C.input}`, background: brief.oursUnit ? C.greenL : '#FFFFFF', fontSize: 14, fontWeight: 600, fontFamily: 'inherit', color: C.ink }}>
                      <option value="">고르기</option>
                      {unitOpts}
                    </select></label>}
                </div>
                <div style={panel}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><b style={{ flex: 1, fontSize: 15 }}>관심지역 식별</b>
                    {editable && aoiShape && <button type="button" aria-pressed={aoEdit === 'aoi'} onClick={() => setAoEdit(aoEdit === 'aoi' ? null : 'aoi')} style={{ ...btn(aoEdit === 'aoi'), flex: 'none' }}>{aoEdit === 'aoi' ? '관심지역 편집 종료' : '관심지역 편집'}</button>}</div>
                  {editable && brief.aoiManual && <span style={{ fontSize: 12, color: C.sub }}>직접 고친 관심지역이라 여유 km를 바꿔도 다시 그리지 않습니다 · <button type="button" onClick={() => { setAoEdit(null); edit({ brief: { ...brief, aoiManual: null } }); }} style={{ border: 'none', background: 'none', color: '#1957c2', fontSize: 12, cursor: 'pointer', padding: 0, fontFamily: 'inherit' }}>새 값으로 다시 그리기</button></span>}
                  <span style={{ fontSize: 13, color: aoiShape ? C.ink : C.sub }}>{aoiShape ? `${aoiShape.label?.text || '관심지역'} · ${aoiShape.points.length}지점` : '없음 · 작전지역이 생기면 그 둘레를 여유 km만큼 넓혀 그립니다'}</span>
                  {student ? <span style={{ fontSize: 13, color: C.sub }}>옆 · 앞 · 뒤 여유 (중대 커버) <b style={{ color: C.ink }}>{brief.aoiKm ?? '2'} km</b></span>
                  : <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: C.sub }}>옆 · 앞 · 뒤 여유 (중대 커버) km
                    <input type="number" min="0" max="20" step="0.5" value={brief.aoiKm ?? '2'} disabled={!editable} aria-label="관심지역 여유 km"
                      onChange={(e) => edit({ brief: { ...brief, aoiKm: e.target.value } })} style={{ ...box, width: 80, height: 40, padding: '0 8px', fontSize: 14 }} /></label>}
                </div>
                {az?.zones?.length > 0 && <div style={panel}>
                  <b style={{ fontSize: 15 }}>책임지역 구역</b>
                  {!student && [['security_depth_km', '경계지역 깊이 (전단 앞)'], ['mba_depth_km', '주방어 깊이 (전단 뒤)'], ['forward_limit_km', '전방 한계 (전단 앞)']].map(([k, n]) => (
                    <label key={k} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: C.sub }}>
                      <span style={{ flex: '0 0 150px' }}>{n}</span>
                      <input type="range" min="0.2" max={k === 'security_depth_km' ? Math.max(0.3, Math.round((frontOf(zd) - 0.1) * 10) / 10) : 10} step="0.1" value={zd[k] ?? (k === 'forward_limit_km' ? az.params?.front_edge_km ?? 3 : k === 'mba_depth_km' ? az.params?.mba_km ?? 3 : 1.5)} disabled={!editable}
                        onChange={(e) => setDepth(k, e.target.value)} style={{ flex: 1, minWidth: 0 }} aria-label={n} />
                      <input type="number" min="0.2" max="20" step="0.1" value={zd[k] ?? ''} placeholder="자동" disabled={!editable} onChange={(e) => setDepth(k, e.target.value)}
                        style={{ ...box, width: 70, height: 36, padding: '0 6px', fontSize: 13 }} /> km
                    </label>
                  ))}
                  {editable && <button type="button" onClick={() => { clearTimeout(dzTimer.current); setDz(null); edit({ brief: { ...brief, zoneDepths: {} } }); }} style={{ ...btn(false), height: 40 }}>구역 깊이 기본값으로</button>}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {az.zones.map((q) => <span key={q.kind} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}><span style={{ width: 10, height: 10, borderRadius: '50%', background: q.color }} />{q.label}<span style={{ color: C.sub }}>{q.area_km2} km²</span></span>)}
                  </div>
                  {az.warnings?.length > 0 && <span style={{ fontSize: 12, color: '#C24700' }}>※ {az.warnings.join(' · ')}</span>}
                </div>}
              </> : <>
                <div style={{ ...panel, flex: 1, minHeight: 280 }}>
                  {/* 적 상황 편집: 표에서 바로 (aetem 적 상황 패널) — 적 편제 → brief.enemyOob · 적 부대 배치 → 적 작전예상도의 적 부호 */}
                  <b style={{ fontSize: 15 }}>적 상황</b>
                  <EnemyEval brief={brief} editable={editable} style={{ flex: 1 }}
                    onPick={(label, got) => setMapPick({ label, onPick: (ll) => { setMapPick(null); got(ll); }, onCancel: () => setMapPick(null) })}
                    onOob={(list) => edit({ brief: { ...brief, enemyOob: list } })}
                    onUnits={(list) => api.put(`/tasks/${task.id}/hq/enemy`, { units: list }).then(setTask).catch((e) => setErr(e.message))} />
                </div>
              </>}
            </div>}
          </div>
        )}
      </div>

      {/* 작전지역 편집 · 관심지역 편집: 전체 화면 전술 지도에서 (aetem 작전지역 편집) */}
      {aoEdit && bundle && (aoEdit === 'ao' ? aoShape : aoiShape) && (
        <div role="dialog" aria-label={aoEdit === 'ao' ? '작전지역 편집' : '관심지역 편집'} style={{ position: 'fixed', inset: 0, zIndex: 60, background: C.bg, display: 'flex', flexDirection: 'column' }}>
          <header style={{ borderBottom: '1px solid #E5E8EB', height: 64, flex: 'none', boxSizing: 'border-box', padding: '0 24px', display: 'flex', alignItems: 'center', gap: 10, background: '#FFFFFF', color: '#191F28' }}>
            <FrameTitle title={aoEdit === 'ao' ? '작전지역 편집' : '관심지역 편집'} />
            <button onClick={() => setAoEdit(null)} style={{ height: 44, padding: '0 14px', borderRadius: 10, border: '1px solid #D1D6DB', background: 'transparent', color: '#191F28', fontSize: 14, display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
              <span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>✕</span>편집 종료
            </button>
          </header>
          <div style={{ flex: 1, minHeight: 0, display: 'flex' }}>
            <TacMap full bundle={bundle} layers={tacLayers} docKey={'tacedit' + task.id + aoEdit} label="전술 지도"
              editing={{ label: aoEdit === 'ao' ? '작전지역' : '관심지역', color: aoEdit === 'ao' ? '#22d3ee' : '#ffa927',
                points: (aoEdit === 'ao' ? aoShape : aoiShape).points,
                onChange: (pts) => saveRing(aoEdit === 'ao' ? 'aoManual' : 'aoiManual', pts), onDone: () => setAoEdit(null) }} />
          </div>
        </div>
      )}
      {big && (
        <div role="dialog" aria-label={big.label} style={{ position: 'fixed', inset: 0, zIndex: 60, background: C.bg, display: 'flex', flexDirection: 'column' }}>
          <header style={{ borderBottom: '1px solid #E5E8EB', height: 64, flex: 'none', boxSizing: 'border-box', padding: '0 24px', display: 'flex', alignItems: 'center', gap: 10, background: '#FFFFFF', color: '#191F28' }}>
            <FrameTitle title={big.label} />
            <button onClick={() => setBig(null)} aria-label="닫기" style={{ height: 44, padding: '0 14px', borderRadius: 10, border: '1px solid #D1D6DB', background: 'transparent', color: '#191F28', fontSize: 14, display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
              <span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>✕</span>닫기
            </button>
          </header>
          <div style={{ flex: 1, minHeight: 0, display: 'flex' }}>
            {/* 크게에도 지도에 맞춘 별지 그림 (적 상황판) — 빈 목록을 넘겨 크게 열면 도식이 사라졌다 (사용자 2026-11-12 「도식 크게 열기할 때 안 나오는데?」) */}
            {big.tac ? <TacMap full student={student} bundle={bundle} layers={big.tac} images={big.imgs} docKey={'pbbig' + task.id + big.label + (hq?.savedAt || '')} label={big.label} />
              : <GeoEditorMap key={'big' + big.label + (hq?.savedAt || '')} overlays={hqOverlays(bundle, big.ids)} images={big.imgs} height="100%" chip={big.label} docKey={'pbbig' + task.id + big.label} label={big.label} />}
          </div>
        </div>
      )}
      {pop === 'shelf' && ScenarioShelf && <Suspense fallback={null}><ScenarioShelf task={task} onTask={(t) => { setTask(t); setEpoch((n) => n + 1); }} onClose={() => setPop(null)} /></Suspense>}
      {pop?.only && HqSheets && <Suspense fallback={null}><HqSheets task={task} only={pop.only} images={enemyImagesFor(bundle, images, pop.only)} title={pop.label} oob={pop.label === '적 상황 편집' ? (brief.enemyOob || []) : null} onTask={setTask} onClose={() => setPop(null)} /></Suspense>}
      {doc && <Suspense fallback={null}><OrderDoc bundle={doc} title={hq?.name} taskId={task.id} onClose={() => setDoc(null)} /></Suspense>}
    </div>
  );
}
