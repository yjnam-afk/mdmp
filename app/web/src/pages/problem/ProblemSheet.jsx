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
import { GeoEditorMap, hqOverlays, withAo } from '../../map/geo.jsx';
import { C, ConfirmButton, FrameTitle, Loading, BigButton, BigView } from '../ui.jsx';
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
const wait = <div style={{ flex: 1, padding: 12 }}><Loading /></div>;

// 명령서 읽기 결과 창 (가져오기 뒤): 「작전명령서 입력 완료 / 아래 항목은 직접 입력해주세요. / 항목 : 사유」 — 사용자 2026-11-12 문구 그대로.
//   교관이 할 일만 (fix 가 있는 못 읽은 줄) · 바로가기 버튼 없음 · 할 일이 없으면 창을 안 띄운다 (todoRows)
const todoRows = (report) => (report?.rows || []).filter((r) => r.ok !== 'ok' && r.fix);
// 읽기 좋게 (사용자 2026-11-12 「가독성 있게」): 넣는 곳 (탭) 마다 묶고, 줄은 항목 | 사유 두 칸 · 글자 15px
// 창 크기 (사용자 2026-11-13 「문서 불러온 후에 팝업이 너무 커」): 폭 440 · 높이는 화면의 70% 까지 · 줄 14px · 못 맞춘 도식 여러 장은 사유마다 한 줄 (그림 이름은 작게)
const REPORT_GROUPS = [[0, '상급부대 계획 · 명령'], [1, '작전지역 지도'], [2, '적 상황 · 정보'], [null, '도식']];
const mergeSame = (l) => {
  if (l.length < 3) return l;
  const by = new Map();
  for (const r of l) by.set(r.value, [...(by.get(r.value) || []), r.label]);
  return [...by].map(([value, names]) => (names.length === 1 ? { label: names[0], value } : { label: `그림 ${names.length}장`, value, names }));
};
function ImportReport({ report, onClose }) {
  const rows = todoRows(report);
  const groups = REPORT_GROUPS.map(([tab, name]) => { const l = rows.filter((r) => (r.tab ?? null) === tab); return [name, tab === null ? mergeSame(l) : l]; }).filter(([, l]) => l.length);
  return (
    <div role="dialog" aria-label="작전명령서 입력 완료" style={{ position: 'fixed', inset: 0, zIndex: 70, background: 'rgba(25,31,40,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: 'min(440px, 100%)', maxHeight: 'min(70vh, 560px)', display: 'flex', flexDirection: 'column', background: '#FFFFFF', borderRadius: 14, boxShadow: '0 12px 32px rgba(0,0,0,0.3)', overflow: 'hidden' }}>
        <div style={{ padding: '18px 20px 12px', display: 'flex', flexDirection: 'column', gap: 4 }}>
          <b style={{ fontSize: 17 }}>작전명령서 입력 완료</b>
          <span style={{ fontSize: 14, color: '#4E5968' }}>아래 항목은 직접 입력해주세요. <b style={{ color: '#D22030' }}>{rows.length}건</b></span>
          {report.name && <span style={{ fontSize: 12, color: '#8B95A1', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{report.name}</span>}
        </div>
        {/* 한 상자 안에 탭 이름 줄 (회색) · 항목 줄 — 묶음마다 상자를 따로 두면 창이 길어졌다 */}
        <div style={{ overflowY: 'auto', margin: '0 20px', border: `1px solid ${C.line}`, borderRadius: 10 }}>
          {groups.map(([name, l], gi) => (
            <section key={name}>
              <div style={{ padding: '6px 12px', fontSize: 12, fontWeight: 600, color: '#6B7684', background: '#F9FAFB', borderTop: gi ? `1px solid ${C.line}` : 'none', borderBottom: `1px solid ${C.line}` }}>{name}</div>
              {l.map((r, i) => (
                <div key={r.label + i} style={{ display: 'grid', gridTemplateColumns: '96px minmax(0, 1fr)', gap: 10, padding: '8px 12px', borderTop: i ? `1px solid ${C.line}` : 'none', fontSize: 14, lineHeight: 1.45 }}>
                  <b style={{ color: C.ink, fontWeight: 600 }}>{r.label}</b>
                  <span style={{ color: '#4E5968', display: 'flex', flexDirection: 'column', gap: 2 }}>{r.value}
                    {r.names && <span style={{ fontSize: 12, color: '#8B95A1' }}>{r.names.join(' · ')}</span>}
                  </span>
                </div>
              ))}
            </section>
          ))}
        </div>
        <div style={{ padding: '12px 20px 16px', display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" onClick={onClose} style={{ ...btn(true), minWidth: 96, justifyContent: 'center' }}>확인</button>
        </div>
      </div>
    </div>
  );
}

// 현행작전평가 글칸은 없앴다 (사용자 2026-11-13 「교관 화면에 필요해?」 → 학생 2단계 「현행작전평가 결과」 는 명령서 1항 「나. 아군」 (brief.friendly) 을 보여 준다)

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
  // 적 상황 AI 초안 (서버 enemyDraft — 명령서 글 없이 적 부대 표 · 적 편제로): 'busy' | 알림 글
  const [enDraft, setEnDraft] = useState('');
  const draftEnemy = async () => {
    setEnDraft('busy');
    try { const r = await api.post(`/tasks/${task.id}/hq/enemy-draft`); edit({ enemyInfo: r.text }, true); setEnDraft(''); }
    catch (e) { setEnDraft(e.message); }
  };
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
      // 도식 판독이 뒤에서 도는 문서: 끝날 때까지 「도식 읽는 중…」, 끝나면 도식 결과까지 합친 창 하나 (waitFig)
      if (importReport?.figure) { setReport(null); waitFig.current = true; }
      else if (importReport) { setReport(importReport); setReportOpen(todoRows(importReport).length > 0); }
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
  const waitFig = useRef(false);
  useEffect(() => {
    let dead = false, t = 0;
    const poll = async (was) => {
      const f = await api.get(`/tasks/${task.id}/hq/figures`).catch(() => null);
      if (dead) return;
      if (!f) { t = setTimeout(() => poll(was), 3000); return; }
      setFig(f);
      // (판독이 아주 빨리 끝나 running 을 못 본 경우도 — waitFig 가 서 있으면)
      if ((was === 'running' || waitFig.current) && f.state !== 'running') {
        const updated = await api.get(`/tasks/${task.id}`).catch(() => null);
        if (dead) return;
        if (!updated) { t = setTimeout(() => poll(was), 3000); return; }
        setTask(updated); setEpoch((n) => n + 1);
        if (waitFig.current) { waitFig.current = false; const r = await api.get(`/tasks/${task.id}/hq/report`).catch(() => null); if (r) { setReport(r); setReportOpen(todoRows(r).length > 0); } }
      }
      if (f.state === 'failed') setErr(f.error || '그림 판독을 완료하지 못했습니다. 다시 시도하세요.');
      if (f.state === 'running') t = setTimeout(() => poll('running'), 3000);
    };
    if (hq && editable) poll(fig?.state);
    return () => { dead = true; clearTimeout(t); };
  }, [task.id, hq?.savedAt, busy, figKick]);
  const readFigs = () => api.post(`/tasks/${task.id}/hq/figures`, { force: true }).then((f) => { waitFig.current = true; setFig(f); setFigKick((n) => n + 1); }).catch((e) => setErr(e.message));
  // 도식 결과는 따로 띄우지 않는다 (사용자 2026-11-12 「도식까지 완료되어야 완료 · 따로 처리하지마」) — 입력 완료 창에 못 맞춘 그림만
  const figRunning = fig?.state === 'running';
  const saveOrder = async (b) => setTask(await api.put(`/tasks/${task.id}/hq`, { bundle: b, name: hq?.name || '직접 작성 · 상급부대 작전명령', keep: 'drawing' }));
  const viewDoc = async () => { try { setDoc((await api.get(`/tasks/${task.id}/hq`)).bundle); } catch (e) { setErr(e.message); } };
  const done = [filled(brief.mission) && filled(task.hqOrderNo), filled(task.area) && hq?.show.length > 0, filled(task.enemyInfo)];
  const map = (ids, label, imgs = []) => !hq ? <div style={{ flex: 1, minHeight: 200, borderRadius: 10, border: `1.5px dashed ${C.input}`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: C.sub, fontSize: 13 }}>투명도 없음</div>
    : !bundle ? wait
    : <div style={{ flex: 1, minHeight: 200, borderRadius: 10, overflow: 'hidden', border: `1px solid ${C.line}`, position: 'relative' }}>
        <GeoEditorMap key={label + (hq.savedAt || '') + ids.join()} className="pb-mini" overlays={withAo(bundle, ids)} images={imgs} height="100%" chip={label} docKey={'pb' + task.id + label} label={label} />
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
  // 작전환경 영향 (IPB 2): 지형 (OAKOC) · 기상 — 교관이 주는 선택 자료 (brief.terrain · brief.weather). 비우면 학생에게 보이지 않는다
  const ENV = [['terrain', '지형', 'OAKOC', '관측 · 사계 / 접근로 / 중요지형 / 장애물 / 은폐 · 엄폐'], ['weather', '기상', '광명 · 날씨', '일출 · 일몰 · 월광 / 기온 · 강수 · 시정 / 작전 영향']];
  const envFilled = ENV.some(([k]) => filled(brief[k]));
  const envPanel = (
    <div style={panel}>
      <b style={{ fontSize: 15 }}>작전환경 영향</b>
      {ENV.map(([k, name, tag, ph]) => (editable ? (
        <label key={k} style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13, color: C.sub }}>
          <span>{name} <span style={{ color: C.line }}>|</span> {tag}</span>
          <textarea value={brief[k] || ''} onChange={(e) => edit({ brief: { ...brief, [k]: e.target.value } })} aria-label={`${name} ${tag}`} placeholder={ph}
            style={{ ...box, minHeight: 88, maxHeight: 220, resize: 'vertical' }} />
        </label>
      ) : filled(brief[k]) ? (
        <div key={k} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 13, color: C.sub }}>{name} <span style={{ color: C.line }}>|</span> {tag}</span>
          <div style={{ maxHeight: 200, overflowY: 'auto', padding: '8px 10px', borderRadius: 10, background: '#F2F4F6', fontSize: 14, lineHeight: 1.6, color: C.ink, whiteSpace: 'pre-wrap' }}>{String(brief[k]).trim()}</div>
        </div>
      ) : !student && <span key={k} style={{ fontSize: 13, color: C.sub }}>{name} 없음</span>))}
    </div>
  );
  // 작전지역 편집 (ipb_ao) · 적 상황 편집 (the 적 sheets) — the order's 투명도 are edited in its 부록 도면 (열기)
  const editSheets = (label, only) => editable && <button style={{ ...btn(false), flex: 'none' }} onClick={() => setPop({ label, only })}>{label}</button>;
  // 지도 크게 보기: the same map full screen (닫기)
  const [big, setBig] = useState(null); // { ids, label }
  const bigBtn = (ids, label, imgs = []) => hq && bundle && <BigButton onClick={() => setBig({ ids, label, imgs })} />; // 크게 보기 — 모든 화면 같은 단추 (pages/ui.jsx)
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
              {[['작전 부대', task.unit], ['우리 부대', brief.oursUnit], ['상급부대 계획 · 명령', task.hqOrderNo], ['작전 지역', task.area], ['제한시간', task.minutes ? (task.minutes % 60 ? `${Math.floor(task.minutes / 60)}시간 ${task.minutes % 60}분` : `${task.minutes / 60}시간`) : '']]
                .filter(([, v]) => filled(v)).map(([n, v]) => <span key={n}>{n} <b style={{ color: C.ink }}>{v}</b></span>)}
            </div>
          </div>
        ) : (
        // 교관: 훈련 시나리오명 입력 칸 없음 — 과제명과 하나로 (사용자 2026-11-12 「과제명과 훈련시나리오명을 달리해야 해??」 → ㅇㅇ).
        //   자리는 비워 두어 「문서 ▾」 · 탭이 같은 줄 오른쪽에 그대로 (과제명은 위 머리줄에 있다)
        // 우리 부대는 작전지역 지도 탭 「작전지역 식별」 에서 고른다 (사용자 2026-11-12 「우리부대는 작전지역지도에서 고르는데 왜 또 만들어」)
        <span className="pb-scn" style={{ minWidth: 0 }} />
        )}
        {student && onFold && <button type="button" className="pb-fold pp-fold" onClick={onFold} title="문제지 접기" style={{ ...btn(false), height: 36, padding: '0 10px', fontSize: 13, flex: 'none' }}>접기 ▴</button>}
        <input ref={fileRef} type="file" accept=".hwpx,.pdf,.doc,.docx,.hwp,.odt,.rtf,.json" disabled={busy} onChange={pick} style={{ display: 'none' }} />
        {/* 문서: 가져오기 · 보관함 · 원문 · 빼기 in one menu */}
        {!student && <div style={{ position: 'relative', flex: 'none' }}>
          <button type="button" aria-expanded={menu} onClick={() => setMenu(!menu)} style={{ ...btn(!hq && editable), minWidth: 120, justifyContent: 'center' }}>{busy ? '문서 읽는 중…' : figRunning ? '별지 그림 읽는 중…' : hq ? '문서 ▾' : '문서 가져오기 ▾'}</button>
          {menu && <>
            <div onClick={() => setMenu(false)} style={{ position: 'fixed', inset: 0, zIndex: 40 }} />
            <div role="menu" style={{ position: 'absolute', right: 0, top: 48, zIndex: 41, minWidth: 260, background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 12, boxShadow: '0 8px 24px rgba(0,0,0,.18)', padding: 6, display: 'flex', flexDirection: 'column' }}>
              {editable && <MenuHead>가져오기</MenuHead>}
              {editable && <MenuItem icon="file" onClick={() => { setMenu(false); fileRef.current?.click(); }} sub="HWPX · PDF · DOCX · HWP · 작전계획 도구 JSON">명령서 가져오기</MenuItem>}
              {editable && <MenuItem icon="shelf" onClick={() => { setMenu(false); setPop('shelf'); }} sub="다른 과제에서 쓴 명령 · 투명도">보관함에서 가져오기</MenuItem>}
              {hq && <MenuHead>이 문서{hq.name ? ` · ${hq.name}` : ''}</MenuHead>}
              {hq && hq.hasOrder !== false && <MenuItem icon="view" onClick={() => { setMenu(false); viewDoc(); }} sub="읽기 전용">원문 보기</MenuItem>}
              {hq && todoRows(report).length > 0 && <MenuItem icon="view" onClick={() => { setMenu(false); setReportOpen(true); }} sub="가져오기에서 못 읽은 항목">입력 필요 {todoRows(report).length}건</MenuItem>}
              {editable && bundle?.sheetImages && <MenuItem icon="map" onClick={() => { setMenu(false); readFigs(); }} sub="사내 AI 도식 판독">도식을 지도에 겹치기</MenuItem>}
              {editable && hq && <>
                <span aria-hidden="true" style={{ height: 1, background: C.line, margin: '4px 6px' }} />
                <ConfirmButton style={MI} className="hdr-item" disabled={busy} ask="명령서와 그 문서로 만든 투명도, 적 편제, 작전지역을 뺄까요?" onConfirm={() => { setMenu(false); run(() => api.delete(`/tasks/${task.id}/hq`), true); }}>
                  <MenuBody icon="trash" danger>문서 빼기</MenuBody>
                </ConfirmButton>
              </>}
            </div>
          </>}
        </div>}
      {/* 탭 = 회색 묶음 · 고른 칸 흰색 (단추 규칙 ① — 검은 채움이었다, 화면 검수 2026-11-18) · 입력 여부 점은 교관 출제 때만 (학생에게는 뜻이 없다) */}
      <div role="tablist" aria-label="문제지" className="pb-tabs" style={{ display: 'flex', gap: 2, padding: 3, borderRadius: 12, background: '#F2F4F6', boxSizing: 'border-box', minWidth: 0 }}>
        {TABS.map((n, i) => (
          <button key={n} role="tab" aria-selected={tab === i} onClick={() => setTab(i)}
            style={{ flex: 1, minWidth: 0, height: 40, whiteSpace: 'nowrap', borderRadius: 9, fontSize: 14, fontWeight: tab === i ? 700 : 500, fontFamily: 'inherit', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
              background: tab === i ? '#FFFFFF' : 'transparent', color: tab === i ? C.ink : '#6B7684', border: 'none', boxShadow: tab === i ? '0 1px 2px rgba(0,0,0,0.08)' : 'none' }}>
            {n}{!student && <span aria-label={done[i] ? '입력됨' : '비어 있음'} style={{ width: 8, height: 8, borderRadius: '50%', background: done[i] ? '#15C47E' : '#D1D6DB' }} />}
          </button>
        ))}
      </div>
      </div>
      {err && <span role="alert" style={{ fontSize: 12, color: C.red }}>{err}</span>}
      {figRunning && !busy && <span role="status" style={{ fontSize: 13, color: C.sub }}>
        본문 저장 완료 · {fig.progress?.stage === 'cached' ? '기존 처리 결과 적용 중…' : fig.progress?.stage === 'tables' ? '그림 속 표 읽는 중…' : `별지 그림 읽는 중${fig.progress?.pictures ? ` (${fig.progress.picture}/${fig.progress.pictures}장 완료${fig.progress.total ? ` · ${fig.progress.completed}/${fig.progress.total}조각` : ''})` : ''}…`} 그림 수에 따라 수 분 걸릴 수 있습니다.
      </span>}
      {reportOpen && report && <ImportReport report={report} onClose={() => setReportOpen(false)} />}

      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {tab === 0 && <>
          <div style={{ flex: 1, minHeight: 0, display: 'flex' }}>
            {/* 학생: 편집기가 아니라 보기 전용 명령서 (기본문 · 부록 · 투명도 — 목차 레일) — 교관 2026-10-29 「에디터가 바로 들어가면 어카냐, 학생 화면이야」 */}
            {student ? (!bundle ? wait : <Suspense fallback={wait}><OrderDoc inline bundle={bundle} title={hq?.name} taskId={task.id} onClose={null} heading={{ issuing_unit: String(task.hqOrderNo || '').replace(/\s*작전\s*(명령|계획).*$/, ''), order_number: task.hqOrderNo, map_ref: task.area }} /></Suspense>)
            : editorReady ? (
              <Suspense fallback={wait}>
                <OpordHost key={epoch} embed minBody kind="higher" title="상급부대 작전명령" bundle={hq ? bundle : null} readOnly={!editable} onSave={saveOrder} images={images}
                  headingExtra={<>{student && brief.oursUnit && <span style={{ flex: 'none', fontSize: 12, color: C.sub }}>우리 부대 <b style={{ padding: '2px 8px', borderRadius: 999, background: '#F2F4F6', color: C.ink, fontSize: 12 }}>{brief.oursUnit}</b></span>}
                    {!student && units.length > 0 &&
                    // 우리 부대: one of the order's 예하부대 (3. 실시 다. 예하부대 과업) — students get its 과업 as theirs (작전지역 · 관심지역 = 그 대대 구역)
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: C.sub, flex: 'none' }}>우리 부대
                      <select value={brief.oursUnit || ''} disabled={!editable || !units.length} onChange={(e) => edit({ brief: { ...brief, oursUnit: e.target.value } })} aria-label="우리 부대"
                        style={{ height: 36, maxWidth: 200, padding: '0 8px', borderRadius: 10, border: `1.5px solid ${brief.oursUnit ? C.green : C.input}`, background: '#FFFFFF', fontSize: 14, fontWeight: 600, fontFamily: 'inherit', color: C.ink }}>
                        <option value="">선택</option>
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
            {/* ③ 적 상황 · 정보에는 지도를 두지 않는다 여단 적 작전예상도는 ① 명령서 별지로만 — 학생이 2단계에서 직접 그릴 적 방책처럼 보였다 (사용자 2026-11-23) */}
            {tab === 1 && <div style={{ flex: 1.5, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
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
            </div>}
            {/* 학생: 작전지역 지도의 속성 패널 (작전지역 · 관심지역 · 구역 수치) 은 없다 — 지도만 (교관 2026-10-29 「지도의 속성정보는 안 나와도 돼」) */}
            {/* 작전환경 영향 (지형 · 기상)은 교관이 쓰면 학생에게도 — 그때만 학생 쪽 패널이 생긴다 (사용자 2026-12-03 IPB 는 교관이 주는 선택 자료) */}
            {!(student && tab === 1 && !envFilled) && <div className="pb-side" style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 8, overflowY: 'auto' }}>
              {tab === 1 && student ? envPanel : tab === 1 ? <>
                <div style={panel}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><b style={{ flex: 1, fontSize: 15 }}>작전지역 식별</b>
                    {editable && aoShape && <button type="button" aria-pressed={aoEdit === 'ao'} onClick={() => setAoEdit(aoEdit === 'ao' ? null : 'ao')} style={{ ...btn(aoEdit === 'ao'), flex: 'none' }}>{aoEdit === 'ao' ? '작전지역 편집 종료' : '작전지역 편집'}</button>}
                    {editable && hq && !aoShape && <button type="button" onClick={drawAo} style={{ ...btn(true), flex: 'none' }}>작전지역 그리기</button>}</div>
                  {editable && brief.aoManual && <button type="button" onClick={() => { setAoEdit(null); edit({ brief: { ...brief, aoManual: null } }); }} style={{ ...btn(false), height: 36, fontSize: 13 }}>자동 시드로 되돌리기</button>}
                  {/* aetem: 작전지역 (AO) 고리 n지점 · 책임지역 = 지경선으로 자른 면 (구역은 이 면에서) */}
                  <span style={{ fontSize: 13, color: aoShape ? C.ink : C.sub }}>{aoShape ? `${aoShape.label?.text || '작전지역'} · ${aoShape.points.length}지점${brief.aoManual ? ' · 직접 고침' : ' · 자동 시드'}` : '작전지역 없음'}</span>
                  {/* 근사 작전지역 (지경선 · 「작전지역은 …연하는」 문구가 없어 과업 좌표 · 지도 모서리로) — aetem 시드 사슬과 같음 */}
                  {!student && az?.error && <span role="alert" style={{ fontSize: 12, color: '#C24700' }}>※ {az.error}</span>}
                  {aoShape && !brief.aoManual && az?.guess &&<span style={{ fontSize: 12, color: '#C24700' }}>※ {az.guess.note}</span>}
                  {aoShape && !student && !brief.oursUnit && <span style={{ fontSize: 12, color: C.sub }}>우리 부대 미선택: 제1대대 기준</span>}
                  {az?.sectorKm2 != null && <span style={{ fontSize: 12, color: C.sub }}>제{az.battalion}대대 책임지역 {az.sectorKm2} km²</span>}
                  {az && !aoShape && az.warnings?.map((w, i) => <span key={i} role="alert" style={{ fontSize: 12, color: '#C24700' }}>※ {w}</span>)}
                  {az && !aoShape && az.battalions?.length > 0 && <span style={{ fontSize: 12, color: C.sub }}>면이 닫히는 대대 {az.battalions.map((x) => '제' + x + '대대').join(', ')}</span>}
                  {student && brief.oursUnit && <span style={{ fontSize: 13, color: C.sub }}>우리 부대 <b style={{ color: C.ink }}>{brief.oursUnit}</b></span>}
                  {!student && units.length > 0 && <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: C.sub }}>우리 부대
                    <select value={brief.oursUnit || ''} disabled={!editable} onChange={(e) => edit({ brief: { ...brief, oursUnit: e.target.value } })} aria-label="우리 부대"
                      style={{ height: 40, flex: 1, padding: '0 8px', borderRadius: 10, border: `1.5px solid ${brief.oursUnit ? C.green : C.input}`, background: '#FFFFFF', fontSize: 14, fontWeight: 600, fontFamily: 'inherit', color: C.ink }}>
                      <option value="">선택</option>
                      {unitOpts}
                    </select></label>}
                </div>
                <div style={panel}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><b style={{ flex: 1, fontSize: 15 }}>관심지역 식별</b>
                    {editable && aoiShape && <button type="button" aria-pressed={aoEdit === 'aoi'} onClick={() => setAoEdit(aoEdit === 'aoi' ? null : 'aoi')} style={{ ...btn(aoEdit === 'aoi'), flex: 'none' }}>{aoEdit === 'aoi' ? '관심지역 편집 종료' : '관심지역 편집'}</button>}</div>
                  {editable && brief.aoiManual && <span style={{ fontSize: 12, color: C.sub }}>직접 고침 <button type="button" onClick={() => { setAoEdit(null); edit({ brief: { ...brief, aoiManual: null } }); }} style={{ border: 'none', background: 'none', color: '#1957c2', fontSize: 12, cursor: 'pointer', padding: 0, fontFamily: 'inherit' }}>새 값으로 다시 그리기</button></span>}
                  <span style={{ fontSize: 13, color: aoiShape ? C.ink : C.sub }}>{aoiShape ? `${aoiShape.label?.text || '관심지역'} · ${aoiShape.points.length}지점` : '관심지역 없음'}</span>
                  {student ? <span style={{ fontSize: 13, color: C.sub }}>옆 · 앞 · 뒤 여유 <b style={{ color: C.ink }}>{brief.aoiKm ?? '2'} km</b></span>
                  : <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: C.sub }}>옆 · 앞 · 뒤 여유 km
                    <input type="number" min="0" max="20" step="0.5" value={brief.aoiKm ?? '2'} disabled={!editable} aria-label="관심지역 여유 km"
                      onChange={(e) => edit({ brief: { ...brief, aoiKm: e.target.value } })} style={{ ...box, width: 80, height: 40, padding: '0 8px', fontSize: 14 }} /></label>}
                </div>
                {az?.zones?.length > 0 && <div style={panel}>
                  <b style={{ fontSize: 15 }}>책임지역 구역</b>
                  {!student && [['security_depth_km', '전단 앞 경계지역 깊이'], ['mba_depth_km', '전단 뒤 주방어 깊이'], ['forward_limit_km', '전단 앞 전방 한계']].map(([k, n]) => (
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
                {envPanel}
              </> : <>
                <div style={{ ...panel, flex: '1 0 auto', minHeight: 280 }}>
                  {/* 적 상황 편집: 표에서 바로 (aetem 적 상황 패널) — 적 편제 → brief.enemyOob · 적 부대 배치 → 적 작전예상도의 적 부호 */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 36 }}>
                    <b style={{ flex: 1, fontSize: 15 }}>적 상황</b>
                    {/* AI 초안: 빈 칸이면 바로 · 글이 있으면 바꿀지 묻는다 (사용자 2026-11-19 「ai로 적상황을 더 채울 수 있는 방안」 → 「예상행동까지」) */}
                    {editable && (filled(task.enemyInfo)
                      ? <ConfirmButton danger={false} style={{ ...btn(false), height: 36, fontSize: 13 }} disabled={enDraft === 'busy'} ask="지금 쓴 적 상황을 지우고 새로 채울까요?" onConfirm={draftEnemy}>{enDraft === 'busy' ? '채우는 중…' : '자동 작성'}</ConfirmButton>
                      : <button type="button" style={{ ...btn(false), height: 36, fontSize: 13 }} disabled={enDraft === 'busy'} onClick={draftEnemy}>{enDraft === 'busy' ? '채우는 중…' : '자동 작성'}</button>)}
                  </div>
                  {editable && enDraft && enDraft !== 'busy' && <span role="alert" style={{ fontSize: 12, color: '#BC1B2A' }}>{enDraft}</span>}
                  {/* 적 상황 글 (task.enemyInfo) — 교관이 직접 쓴다. 명령서에서 채우지 않는다 (사용자 2026-11-19 「적 상황은 빈 칸으로 놔둬야 할 것 같다.
                      AI나 파싱으로 해결 못함」 → 「적 상황 텍스트 필드만」) · 비면 배포 점검 미입력. 학생이 적 방책을 그릴 재료 (원본 「가. 적 [적 상황 본문]」) */}
                  {editable ? (
                    <textarea value={task.enemyInfo || ''} onChange={(e) => edit({ enemyInfo: e.target.value })} aria-label="적 상황"
                      placeholder="적 상황을 직접 입력하세요 — 적 규모 · 배치 · 예상 행동 (상급부대 정보판단 수준)"
                      style={{ ...box, minHeight: 120, maxHeight: 220, resize: 'vertical', borderColor: filled(task.enemyInfo) ? C.input : '#BC1B2A' }} />
                  ) : filled(task.enemyInfo || brief.enemy) ? (
                    <div style={{ maxHeight: 140, overflowY: 'auto', padding: '8px 10px', borderRadius: 10, background: '#F2F4F6', fontSize: 14, lineHeight: 1.6, color: C.ink, whiteSpace: 'pre-wrap' }}>{String(task.enemyInfo || brief.enemy).trim()}</div>
                  ) : !student && <span style={{ fontSize: 13, color: C.sub }}>적 상황 글 없음</span>}
                  <EnemyEval brief={brief} editable={editable} style={{ flex: 'none' }}
                    onOob={(list) => edit({ brief: { ...brief, enemyOob: list } })} />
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
        <BigView title={big.label} onClose={() => setBig(null)} z={60}>
            {/* 크게에도 지도에 맞춘 별지 그림 (적 상황판) — 빈 목록을 넘겨 크게 열면 도식이 사라졌다 (사용자 2026-11-12 「도식 크게 열기할 때 안 나오는데?」) */}
            {big.tac ? <TacMap full student={student} bundle={bundle} layers={big.tac} images={big.imgs} docKey={'pbbig' + task.id + big.label + (hq?.savedAt || '')} label={big.label} />
              : <GeoEditorMap key={'big' + big.label + (hq?.savedAt || '')} overlays={withAo(bundle, big.ids)} images={big.imgs} height="100%" chip={big.label} docKey={'pbbig' + task.id + big.label} label={big.label} />}
        </BigView>
      )}
      {pop === 'shelf' && ScenarioShelf && <Suspense fallback={null}><ScenarioShelf task={task} onTask={(t) => { setTask(t); setEpoch((n) => n + 1); }} onClose={() => setPop(null)} /></Suspense>}
      {pop?.only && HqSheets && <Suspense fallback={null}><HqSheets task={task} only={pop.only} images={enemyImagesFor(bundle, images, pop.only)} title={pop.label} oob={pop.label === '적 상황 편집' ? (brief.enemyOob || []) : null} onTask={setTask} onClose={() => setPop(null)} /></Suspense>}
      {doc && <Suspense fallback={null}><OrderDoc bundle={doc} title={hq?.name} taskId={task.id} onClose={() => setDoc(null)} /></Suspense>}
    </div>
  );
}
