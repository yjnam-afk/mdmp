// 도/서식 편집기 (Overlay / DefOverlay) — the student draws a 도/서식 on the geo map (the overlay editor ported from
// ../참고/app, map/GeoEditHost.jsx in the prototype's map box) with the prototype's own toolbar:
//   유형 탭 · 연결 방책 (공통 · 방책 n from steps.coa.coas) → which 도/서식 (layer, coa) is edited; ?layer=&coa= opens one
//   펜 필기 · 기호 · 선·화살표 · 영역 · 지우개 / 굵기 / 필압 · 자동 정리 · 손바닥 방지 / 그림도구 / 기호 팔레트 (tap arms ·
//   drag onto the map places) / 되돌리기 · 다시 → the editor (pen modes and canvas tools); 확대 · 회전 · 맞춤 are the editor's
//   own map tools. 함께 보이기 → other layers' latest drawings + 상급부대 투명도 as locked reference layers.
//   자동 저장: every change is kept on this device at once and saved to the server a moment later as the open 자동 저장
//   version (POST overlays {format:'geo', auto:true}); 「방책 n에 저장」 fixes it as the COA's 도/서식 (a numbered version; the next change starts a new one).
//   적 방책 (최유력): the student draws it (시안 — 「적 방책도는 학생이 2단계에서 직접 작성」), one sheet for every 방책 (common) · the
//   상급부대 적 상황 투명도 (정보 부록) lies under it as 참고 (사용자 2026-11-12 「원본에 적방책 교관이 그린다는 말 없는데」).
import { register } from './registry.jsx';
import GenOverlay from './gen/Overlay.jsx';
import GenDefOverlay from './gen/DefOverlay.jsx';
import { wire, field, texts } from '../dc/wire.js';
import { C } from './common.jsx';
import { MapBigButton } from '../pages/ui.jsx';
import { layerData, DEFAULT_AREA } from './maps.jsx';
import { hqBundle, enemySheets, aoSheets } from '../data/hq.js';
import { hqOverlays, boundsArea } from '../map/geo.jsx';
import { LAYER_COLOR, TAB_NAME } from '../map/layers.js';
import { MAP_LAYERS, LAYER_COUNTS, DRAW_LAYERS, ENEMY_BOARDS, isEnemyLayer } from '../../../shared/mdmp.js';
import { when } from '../data/api.js';
import { orgUnitsOf } from './TaskOrg.jsx';
import { coasOf } from '../data/answer.js';
import { TITLE, coaLabel, defaultName, versionsOf, isGeo, AUTOSAVE_MS, loadDoc, saveNow, changed, flush, switchDoc, restore, layerOf } from './overlay/doc.js';
import { OobPanel } from './overlay/OobPanel.jsx';
import { importLabel, ImportPanel } from './overlay/ImportPanel.jsx';

// the prototype's 기호 팔레트 per layer (same lists as the prototype screens)
export const PALETTE = {
  atk: {
    enemy: ['적 부대', '적 진지', '접근로', '예비대', '위협범위', '적 장애물'],
    friendly: ['공격개시선', '주공 축선', '조공 축선', '통제선', '목표', '예비대', '집결지', '돌파구'],
    intel: ['관측소', '정찰경로', 'NAI', '감시구역', '결심점', '센서'],
    fire: ['표적', '사격지역', '협조선', '포병진지', '우선순위', '연막'],
    obstacle: ['지뢰지대', '개척지점', '우회로', '방공 엄호', '대비진지', '보호지역'],
    sustain: ['보급소', '의무지원소', '정비소', '보급로', '탄약보급점', '포로수집소'],
    c2: ['지휘소', '예비지휘소', '통신중계', '지휘통제선', '통신망', 'CP 이동경로']
  },
  def: {
    enemy: ['적 부대', '적 접근로', '공격개시선', '적 예비대', '위협범위', '적 지원화력'],
    friendly: ['전초선', 'FEBA', '전투진지', '예비진지', '역습축선', '경계부대', '경계지역', '주방어지역'],
    intel: ['관측소', '경계 감시', 'NAI', 'TAI', '결심점', '센서'],
    fire: ['EA', '저지사격', 'TRP', '포병진지', '우선순위', '연막'],
    obstacle: ['지뢰지대', '대전차지대', '철조망', '도로차단', '방공 엄호', '보호지역'],
    sustain: ['보급소', '의무지원소', '정비소', '보급로', '탄약보급점', '경로 통제'],
    c2: ['지휘소', '예비지휘소', '통신중계', '지휘통제선', '통신망', 'CP 이동경로']
  }
};
const WIDTHS = [2, 3, 5];
// 길게 누르기 (터치 · 펜 500ms) · 마우스 오른쪽 단추 → onLong, 짧게 → onTap (모바일 탭의 길게 누르기 메뉴)
function longPress(onLong, onTap) {
  let t = null, fired = false;
  const clear = () => { if (t) { clearTimeout(t); t = null; } };
  return {
    onPointerDown: (e) => { fired = false; clear(); if (e.button > 0) return; t = setTimeout(() => { fired = true; t = null; onLong(); }, 500); },
    onPointerUp: clear, onPointerLeave: clear, onPointerCancel: clear,
    onClick: () => { if (fired) { fired = false; return; } onTap(); },
    onContextMenu: (e) => { e.preventDefault(); clear(); fired = true; onLong(); }
  };
}
const DRAW = [['line', '선'], ['arrow', '화살표'], ['rect', '사각형'], ['ellipse', '원 · 타원'], ['poly', '다각형'], ['text', '문자'], ['symbol', '군대부호 라이브러리']];
const MODE_TOOL = { pen: 'pen', symbol: 'mark', line: 'line', area: 'poly', erase: 'erase' };
const MODE_OF = { line: 'line', arrow: 'line', rect: 'area', ellipse: 'area', poly: 'area', text: 'symbol', symbol: 'symbol' };
const colorFor = (layer) => LAYER_COLOR[layer] || '#191F28';

// palette item dragged onto the map (a short tap only picks it)
function startDrag(self, e, i, name) {
  if (self.context.readOnly || (e.button !== undefined && e.button > 0)) return;
  const id = e.pointerId, x0 = e.clientX, y0 = e.clientY;
  let moved = false;
  const mv = (ev) => { if (ev.pointerId !== id) return; if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 10) moved = true; if (moved) self.setState({ ghost: { x: ev.clientX, y: ev.clientY, name } }); };
  const end = (ev) => {
    if (ev.pointerId !== id) return;
    window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end);
    if (!moved) return;
    self.ed.dragAt = Date.now();
    self.setState({ ghost: null });
    if (ev.type !== 'pointerup') return;
    const r = self.ed.handle.current?.drop(name, ev.clientX, ev.clientY);
    if (r === 'line') self.setState({ sym: i, mode: self.state.mode === 'symbol' ? 'symbol' : 'line', dt: null, msg: `「${name}」 선 그리기` });
    else if (r === 'off') self.setState({ msg: '기호는 지도 위에 놓아야 합니다.' });
    else self.setState({ sym: i });
  };
  window.addEventListener('pointermove', mv); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
}

const pill = { padding: '6px 12px', borderRadius: '999px', background: 'rgba(25,31,40,0.92)', color: '#FFFFFF', fontSize: '12px' };
const HIDE = { style: { display: 'none' } };

function overlayOf(Gen, def) {
  return wire(Gen, (self, v) => {
    const ctx = self.context;
    if (!ctx || ctx.role !== 'student') return {};
    const backTo = ['Wargame', 'Decision', 'Approve'].includes((ctx.params || {}).back) ? ctx.params.back : 'COA'; // 연 단계로 (5 · 6단계의 「크게」 도)
    const embedded = !!ctx.embedded; // 3 · 4단계의 지도 칸 안 (창이 아니라 칸: ✕ 닫기 없음 · 「크게」 = 전체 화면 편집기) // 4단계 보완에서 열었으면 닫을 때 4단계로 (교관 2026-10-30 「보완된 방책은 방책을 다시 열어 수정」)
    if (!self.ed) {
      self.ed = { handle: { current: null }, timer: 0, changed: false, last: null, dragAt: 0 };
      const prev = self.componentWillUnmount;
      self.componentWillUnmount = () => { flush(self); if (prev) prev.call(self); };
    }
    const ed = self.ed;
    const { task, sub, nav } = ctx;
    const s = self.state;
    const isEnemy = isEnemyLayer(s.type); // 적 방책 두 판 (enemy 최유력 · enemyW 최위험) — 학생이 그린다, 모든 방책 공통
    // 4단계에서 「최위험」 을 고르면 지도의 적 방책 = 최위험 판 (사용자 2026-11-18) — 그 밖에는 최유력
    const enemyRef = (ctx.host || ctx.screen) === 'Wargame' && Number(sub.steps?.war?.enemyCoa) === 1 ? 'enemyW' : 'enemy'; // host = 지도 칸이 붙은 단계 (pages/student/MapPane)
    const given = false; // (예전: 적 방책 = 교관 제공 보기 전용)
    const ro = ctx.readOnly || given;
    const coas = coasOf(sub);
    const lay = layerOf(s); // 저장 층 (적 방책은 판에 따라 enemy · enemyW)
    const versions = versionsOf(sub.overlays, lay, s.coa);
    const latest = versions[0] || null;
    const [lo, hi] = LAYER_COUNTS[lay] || [0, 99];
    const n = s.count || 0;
    const off = !given && (n > hi || n < lo);
    const pal = PALETTE[def ? 'def' : 'atk'][isEnemy ? 'enemy' : s.type] || []; // 최위험 판도 적 방책 부호
    // 시안의 펜 필기 (mode 'pen') 는 기본이 아니다 — 펜 층이 지도 위에 깔려 편집기 도구 (기동경로 · 통제선 …) 의 누름을 가로채 도형이 안 올라갔다
    // (교관 2026-10-30 「편집기에 오브젝트 안 올라간다」); 그리기는 편집기 자체 도구로, 편제 배치만 mark
    const tool = ro || embedded ? null : s.pick ? 'mark' : s.dt || (s.mode ? MODE_TOOL[s.mode] : null) || null;
    // 편제 판 (기동 방책도): 이 방책의 전투편성 · 지도에 놓인 부대 (oobId 링크) 수
    const org = s.type === 'friendly' ? orgUnitsOf(sub, s.coa, def, ctx.readOnly) : null;
    const placed = {};
    if (org) for (const sh of (ed.handle.current?.getValue?.()?.shapes) || ed.last?.shapes || s.value?.shapes || []) if (sh && sh.type === 'unit' && sh.oobId) placed[sh.oobId] = (placed[sh.oobId] || 0) + 1;
    const usePalette = s.mode === 'symbol' || s.mode === 'line';
    const item = usePalette && s.sym >= 0 ? pal[s.sym] || null : null;
    const bundle = task.hq ? hqBundle(task, () => self.forceUpdate()) : null;
    const enemyIds = bundle ? enemySheets(bundle, task) : [];
    // 작전지역 · 관심지역 층 (1단계 화면과 같은 규칙 — screens/Main.jsx aoIds)
    const aoIds = bundle ? aoSheets(bundle, enemyIds) : [];
    const hasEnemyHq = enemyIds.length > 0 && hqOverlays(bundle, enemyIds).length > 0; // 교관이 준 적 상황 투명도가 있는가
    // reference layers: 상급부대 투명도 (적 상황 sheets when 적 방책 is open) + the other layers checked in 함께 보이기
    const refAll = layerData(sub.overlays, s.coa);
    // 편제는 한 번 놓으면 그 방책의 모든 층에서 쓴다 (교관 2026-10-29): 기동 방책도의 편제 부대 (oobId) 를 다른 층에 참조로 늘 얹는다
    const orbatRef = (() => {
      if (isEnemy || s.type === 'friendly') return [];
      const f = loadDoc(ctx, 'friendly', s.coa).value;
      const units = (f?.shapes || []).filter((sh) => sh && sh.type === 'unit' && sh.oobId);
      return units.length ? [{ key: `orbat:${s.coa}:${units.length}`, label: `편제 · ${coaLabel(s.coa)} 기동 방책도`, color: LAYER_COLOR.friendly, shapes: units, layers: f.layers || [], opacity: 1 }] : [];
    })();
    const reference = [
      // 가져오기 미리보기: 고른 방책도를 반투명으로 (넣기 전)
      ...(s.pv ? [{ key: 'pv:' + s.pv.id, label: `미리보기 · ${importLabel(s.pv)}`, color: LAYER_COLOR[s.pv.layer] || '#191F28', shapes: s.pv.shapes || [], layers: s.pv.layers || [], opacity: 0.6 }] : []),
      ...orbatRef,
      // 상급부대 투명도: 방책도 밑에는 처음엔 꺼 둔다 — 새 방책은 깨끗한 지도로 (교관 2026-10-30 「방책 새로 추가하는데 왜 깨끗한 지도가 안 나오냐」) · 레이어 패널 눈으로 켠다
      // 방책도 밑에는 작전지역 · 관심지역 경계만 (교관 2026-10-30 「작전지역, 관심지역만 확인하면 되는거 아녔나」) — 칸의 「작전지역」 칩으로 켜고 끈다 (처음엔 켬) · 적 방책 탭은 상급부대 적 상황 그대로
      ...(bundle && s.vis.hq !== false ? hqOverlays(bundle, isEnemy ? [...enemyIds, ...aoIds] : aoIds).map((o) => ({ ...o, label: isEnemy && enemyIds.includes(o.id) ? `상급부대 적 상황 · ${o.label}` : '작전지역 · 관심지역', opacity: isEnemy && enemyIds.includes(o.id) ? 0.55 : 0.8 })) : []),
      // 지도 칸 (3 ~ 6단계): 적 방책도 아 방책과 같이 보인다 (사용자 2026-11-15 「적방책, 아방책 다 보여야지」) — 학생이 그린 적 방책 층 (아래 MAP_LAYERS) 에 더해
      //   교관이 준 상급부대 적 상황 투명도도 「적 방책」 칩으로 켜고 끈다 (처음엔 켬). 전에는 적 방책 탭을 열었을 때만 보였고, 학생이 적 방책을 안 그렸으면 칩이 꺼진 채 눌리지도 않았다
      ...(embedded && !isEnemy && hasEnemyHq && s.vis.enemy !== false ? hqOverlays(bundle, enemyIds).map((o) => ({ ...o, label: `상급부대 적 상황 · ${o.label}`, opacity: 0.6 })) : []),
      // 적 방책 칩 = 지금 보는 판 (4단계 최위험이면 최위험 판) · 적 방책을 편집 중이면 다른 판은 깔지 않는다
      ...(given ? [] : MAP_LAYERS.map((k) => (k === 'enemy' ? enemyRef : k)).filter((k) => k !== s.type && !(isEnemy && isEnemyLayer(k)) && s.vis[k === 'enemyW' ? 'enemy' : k] && refAll[k]?.shapes?.length)
        .map((k) => ({ key: `${k}:${refAll[k].coa}:v${refAll[k].version}`, label: `${coaLabel(refAll[k].coa)} ${TAB_NAME[k]}`, color: LAYER_COLOR[k], shapes: k === 'friendly' && orbatRef.length ? refAll[k].shapes.filter((sh) => !(sh && sh.type === 'unit' && sh.oobId)) : refAll[k].shapes, layers: refAll[k].layers, opacity: ctx.readOnly ? 1 : 0.45 }))) // 읽는 답안은 층을 흐리게 하지 않는다 — 평가 결과 · 답안 평가 미리보기와 같게 (사용자 2026-11-16 「미리보기랑 편집 에디터 내 화면이랑 다 다른거」)
    ];
    // QA 저장 왕복 점검 (app/qa/qa.mjs) 만 쓰는 손잡이 — 점검기가 window.__QA 를 만들어 둔 때만 (평소에는 없다)
    if (typeof window !== 'undefined' && window.__QA) window.__QA[embedded ? 'pane' : 'overlay'] = { handle: ed.handle, pal, type: s.type, board: lay, coa: s.coa, sub: sub.id, refs: reference.map((r) => r.key), screen: ctx.screen, enemyRef, n: (s.value?.shapes || []).length };
    const chip = given ? ['교관 제공', '#F2F4F6', '#333D4B']
      : s.saving || s.pending ? ['자동 저장 중', '#FFE0B0', '#C24700']
        : latest ? [`저장됨 v${latest.version}${latest.auto ? ' · 자동' : ''}`, '#DFF5EA', '#027648'] : ['미작성', '#F2F4F6', '#4E5968'];
    const foot = s.msg ? s.msg : given ? (bundle ? '교관 제공 적 상황' : '교관 제공 적 상황 없음')
      : ctx.readOnly ? '제출한 답안은 보기 전용'
        : s.saving ? '자동 저장 중…' : s.pending ? '서버 저장 대기' : latest ? `자동 저장됨 ${when(s.savedAt || latest.createdAt)}` : '';
    const hint = ro ? '' : s.pick ? `편제 「${s.pick.name || '부대'}」 배치 중` : !tool ? ''
      : tool === 'pen' ? `펜 필기${s.snap ? ' · 자동 정리' : ''}${s.palm && s.penSeen ? ' · 손바닥 방지' : ''}`
        : tool === 'mark' ? (item ? `「${item}」 배치 중` : '기호 미선택')
          : tool === 'erase' ? '지우개' : tool === 'rect' ? '사각형' : tool === 'text' ? '문자'
            : tool === 'ellipse' ? '원 · 타원' : tool === 'poly' ? '다각형'
              : tool === 'symbol' ? '군대부호'
                : item ? `「${item}」` : '선';
    const coaBtn = (c, first) => {
      const on = s.coa === c, ok = isEnemy ? c === 'common' : (c === 'common' || coas.includes(c));
      return {
        onClick: () => { if (ok) switchDoc(self, s.type, c); }, 'aria-pressed': on, disabled: !ok, title: ok ? undefined : isEnemy ? '적 방책은 모든 방책 공통' : '만들지 않은 방책',
        style: { height: '44px', padding: '0 12px', border: 'none', ...(first ? {} : { borderLeft: '1px solid #D1D6DB' }), fontSize: '14px', background: on && !given ? '#3182F6' : '#FFFFFF', color: on && !given ? '#FFFFFF' : '#191F28', fontWeight: on ? '600' : '400', opacity: ok ? 1 : 0.4 }
      };
    };
    const setMode = (m) => () => { if (ro) return; self.setState({ mode: m, dt: null, sym: m === 'line' ? -1 : s.sym < 0 ? 0 : s.sym }); };
    const pickDraw = (k) => { if (ro) return; self.setState(s.dt === k ? { dt: null } : { dt: k, mode: MODE_OF[k] }); };
    const pickPal = (i) => {
      if (ro || Date.now() - ed.dragAt < 400) return;
      if (s.mode === 'line' && s.sym === i) { self.setState({ sym: -1 }); return; }
      self.setState({ sym: i, mode: usePalette ? s.mode : 'symbol', dt: null });
    };
    const undoBtn = { height: '44px', padding: '0 12px', borderRadius: '10px', border: '1px solid #D1D6DB', background: '#FFFFFF', fontSize: '13px' };
    const sty = (base, on) => ({ ...base, ...(on ? {} : { opacity: 0.45 }) });
    const geoEdit = {
      key: `${sub.id}.${lay}.${s.coa}.${s.nonce}`, docKey: `${sub.id}.${lay}.${s.coa}.${s.nonce}`,
      value: given || (embedded && s.vis[s.type] === false) ? null : s.value, // 칸: 칩으로 끈 층은 안 보인다
      // 그린 것이 없으면 (새 방책) 카메라는 참고 층 (꺼 둔 상급부대 투명도 포함) 범위 — 깨끗한 지도지만 작전지역을 비춘다
      // 읽기 전용 칸 (3 ~ 6단계 지도 칸 · 제출 답안) 은 null — GeoEditHost 가 그린 것에 맞춘다 (미리보기와 같은 처음 범위)
      area: !(ro || embedded) && !given && !s.value?.shapes?.length ? (boundsArea(reference.map((r) => r.shapes)) || (bundle && boundsArea(hqOverlays(bundle).map((o) => o.shapes))) || DEFAULT_AREA) : null, // 참고 층이 없으면 상급부대 투명도 전체 범위 (작전 구역)
      reference, readOnly: ro || embedded, valueLabel: `${TAB_NAME[lay]} (${coaLabel(s.coa)})`, memoryKey: `mdmp.task.${task.id}`,
      defaultUnitSide: isEnemy ? 'red' : 'blue', simple: true, noAutoPane: embedded,
      analysis: !embedded, // 「크게」 (전체 화면) 만 — aetem 지형 분석 레이어 (관측 영역 · 가시권 · 접근로). 작은 칸은 보기만
      tool, item, unit: s.pick, onPlaced: () => self.setState({ pick: null, msg: '' }), color: colorFor(s.type),
      // 편제 옆칸 (편집기 왼쪽 레일 「편제」 — 교관 2026-10-29 「편제를 왜 여기에 넣었는데」: 떠 있는 창이 아니라 레이어 · 보관함과 같은 옆칸)
      orbatPanel: org ? <OobPanel self={self} org={org} placed={placed} ro={ro} coa={s.coa} /> : null,
      // 가져오기 옆칸 (레일 「가져오기」): 내가 그린 방책도 → 이 방책도
      // 가져오기는 편집기 안이 아니라 3단계 「도/서식 보관함」 화면에서 (교관 2026-10-30 「툴 안에 있어야 하는가의 문제」) — 레일에 「가져오기」 없음
      importPanel: null, width: WIDTHS[s.w] ?? 3, dash: false, pressure: s.pressure, snap: s.snap, palm: s.palm,
      onChange: (json, dirty) => { if (self.state.count !== json.shapes.length) self.setState({ count: json.shapes.length }); if (dirty) changed(self, json); },
      onPen: () => { if (!self.state.penSeen) self.setState({ penSeen: true }); },
      onHistory: (u, r) => { const c = self.state.canUndo; if (c[0] !== u || c[1] !== r) self.setState({ canUndo: [u, r] }); },
      onRelease: () => self.setState({ dt: null, mode: null, sym: self.state.sym }),
      handleRef: ed.handle
    };

    // 창의 머리줄 (과제 상단 바와 같은 규칙 — 제목 왼쪽 · ✕ 닫기 오른쪽 · 꼬리줄 없음; 교관 2026-10-29 「닫기 버튼 위치 통일성」):
    //   「방책 n 방책도」 · 층 선택 (원본 겹쳐 보기 순서: 적 방책 · 기동 · 정보 · 화력 · 방호 · 지속지원 · 지휘통제 — 적 방책도 학생이 그린다,
    //   모든 방책 공통 · 사용자 2026-11-12 「적 방책은 어디 간거야」) · 저장 상태 · ✕ 닫기.
    //   닫기 = 자동 저장 버전을 이 방책의 도/서식으로 고정하고 3단계로 (저장 단추 없음 — 버전은 뒤에서만 센다)
    const sheets = MAP_LAYERS;
    const hasOf = (k) => (embedded && k === 'enemy' && hasEnemyHq) || (k === s.type ? (embedded ? !!s.value?.shapes?.length : n > 0)
      : k === 'enemy' ? (embedded ? !!refAll[enemyRef]?.shapes?.length : (isEnemy && n > 0) || ENEMY_BOARDS.some(([b]) => b !== s.type && refAll[b]?.shapes?.length)) : !!refAll[k]?.shapes?.length); // 칸 (보기만) 은 편집기가 그린 수를 0 으로 알린다 — 불러온 값으로
    const status = given ? '교관 제공' : ctx.readOnly ? '제출한 답안'
      : s.saving ? '저장 중…' : s.pending ? '서버 저장 대기' : latest ? `자동 저장됨 ${when(s.savedAt || latest.createdAt)}` : '자동 저장';
    // 이름 메뉴 › 도/서식 보관함에서 열었으면 (back=lib) 닫기 = 보관함으로
    const closeNow = async () => { if (!ro && (s.pending || ed.changed || !!latest?.auto)) await saveNow(self, true); if ((ctx.params || {}).back === 'lib') ctx.home(); else nav(backTo, s.coa && s.coa !== 'common' ? { coa: s.coa } : undefined); };
    // 적 방책 두 판 고르기 — 4단계 「최유력 · 최위험」 과 같은 모양 (테두리 묶음 · 고른 쪽 파랑)
    const boardPick = isEnemy && !embedded ? (
      <div key="board" role="group" aria-label="적 방책 판" style={{ display: 'flex', flex: 'none', border: '1px solid #D1D6DB', borderRadius: 10, overflow: 'hidden' }}>
        {ENEMY_BOARDS.map(([k, n2], i) => { const on = lay === k; return <button key={k} type="button" aria-pressed={on} onClick={() => switchDoc(self, k)} style={{ height: 40, padding: '0 14px', border: 'none', borderLeft: i ? '1px solid #D1D6DB' : 'none', background: on ? '#3182F6' : '#FFFFFF', color: on ? '#FFFFFF' : '#191F28', fontSize: 14, fontWeight: on ? 700 : 500, fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' }}>{n2}{refAll[k]?.shapes?.length || (on && n > 0) ? '' : ' · 미작성'}</button>; })}
      </div>
    ) : null;
    const title = <div className="ed-bar-ti">{isEnemy ? <><b>{lay === 'enemyW' ? '최위험' : '최유력'} 적 방책</b><span> · 모든 방책 공통{s.msg ? ` · ${s.msg}` : ''}</span></> : <><b>{coaLabel(s.coa)} 방책도</b>{s.msg ? <span> · {s.msg}</span> : null}</>}</div>;
    // 칸 머리줄의 방책 탭 (3 ~ 6단계 — 방책 고르는 곳은 여기 하나 · 오른쪽 서식도 따라 바뀐다) · 「+」 = 방책 추가 (3단계)
    const picker = embedded && !isEnemy ? <div className="ed-bar-tabs ed-coa-tabs" role="group" aria-label="방책">{coas.filter((k) => k !== ctx.mapPane?.pendingDel).map((k) => <button key={k} type="button" className={k === s.coa ? 'is-on' : undefined} aria-pressed={k === s.coa} {...longPress(() => ctx.mapPane?.menu?.(k), () => (ctx.mapPane.select || ctx.mapPane.setCoa)(k))}>{coaLabel(k)}</button>)}{ctx.mapPane?.addable && coas.length < 5 ? <button type="button" className="ed-coa-add" onClick={() => ctx.mapPane.add()} aria-label="방책 추가" title="방책 추가 · 최대 5개">+</button> : null}{ctx.mapPane?.menu ? <button type="button" className="ed-coa-more" onClick={() => ctx.mapPane.menu(s.coa)} aria-label={`${coaLabel(s.coa)} 메뉴`}>⋯</button> : null}</div> : null;
    // 칸 (보기만): 층 줄 = 투명도 켜기 · 끄기 칩 — 누르면 켜지고 다시 누르면 꺼진다 (여러 개 · 그린 것이 없는 층은 흐리게) · 상급부대 투명도 칩
    const toggleVis = (k) => self.setState({ vis: { ...s.vis, [k]: !(s.vis[k] !== false) } });
    const hasAo = aoIds.length > 0 && hqOverlays(bundle, aoIds).length > 0;
    // 겹쳐 보기 (단추 규칙 ② — 사용자 2026-11-16 「태블릿인데 너무 복작복작」): 검은 층 칩 여덟 개 (네 칸씩 두 줄) → 「겹쳐 보기 n/m ▾」 단추 하나 + 펼치는 확인란 목록
    //   그린 것이 없는 층은 흐리게 (누를 수 없음) · 상급부대 작전지역 투명도도 같은 목록에
    const visItems = [...sheets.map((k) => { const has = hasOf(k); return { k, name: TAB_NAME[k], has, on: has && s.vis[k] !== false }; }), ...(hasAo ? [{ k: 'hq', name: '작전지역', has: true, on: s.vis.hq !== false }] : [])];
    const visChips = (
      <span key="vis" className="ed-vis-pick" style={{ position: 'relative', flex: 'none' }}>
        <button type="button" className="ed-bar-x ed-vis-btn" aria-haspopup="menu" aria-expanded={!!s.visOpen} onClick={() => self.setState({ visOpen: !s.visOpen })}>겹쳐 보기 {visItems.filter((x) => x.on).length} / {visItems.filter((x) => x.has).length} ▾</button>
        {s.visOpen && <>
          <div aria-hidden="true" onClick={() => self.setState({ visOpen: false })} style={{ position: 'fixed', inset: 0, zIndex: 40 }} />
          <div role="menu" aria-label="투명도 겹쳐 보기" style={{ position: 'absolute', top: 42, left: 0, zIndex: 41, width: 200, padding: 6, background: '#FFFFFF', border: '1px solid #E5E8EB', borderRadius: 12, boxShadow: '0 8px 24px rgba(0,0,0,0.12)' }}>
            {visItems.map((x) => <button key={x.k} type="button" role="menuitemcheckbox" aria-checked={x.on} disabled={!x.has} onClick={() => toggleVis(x.k)} style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', height: 44, padding: '0 12px', border: 'none', borderRadius: 8, background: 'transparent', fontSize: 14, fontFamily: 'inherit', color: '#191F28', cursor: x.has ? 'pointer' : 'default', opacity: x.has ? 1 : 0.4, textAlign: 'left' }}>
              <span aria-hidden="true" style={{ flex: 'none', width: 20, height: 20, borderRadius: 5, border: '2px solid #3182F6', background: x.on ? '#3182F6' : '#FFFFFF', boxSizing: 'border-box', color: '#FFFFFF', fontSize: 13, lineHeight: '16px', textAlign: 'center' }}>{x.on ? '✓' : ''}</span>{x.name}{x.has ? '' : ' · 없음'}</button>)}
          </div>
        </>}
      </span>
    );
    const layerTabs = embedded ? visChips : (
      <div className="ed-bar-tabs" role="tablist" aria-label="도/서식 층">
        {sheets.map((k) => { const on = s.type === k || (k === 'enemy' && isEnemy); return <button key={k} type="button" role="tab" aria-selected={on} className={on ? 'is-on' : undefined} onClick={() => switchDoc(self, k)}>{TAB_NAME[k]}{hasOf(k) ? <i aria-hidden="true" /> : null}</button>; })}
      </div>
    );
    const libBtn = !given && !ro && !embedded ? <button type="button" className="ed-bar-x ed-bar-lib" aria-pressed={!!s.lib} onClick={() => self.setState({ lib: !s.lib, pv: null })} title="도/서식 보관함">보관함</button> : null;
    // 전투편성표: 왼쪽 칸 · 전체 화면 편집기 모두 (교관 2026-10-30 「여기 위에도 전투편성표」) — 닫으면 연 곳으로
    // 작은 칸에는 없음 (교관 2026-10-30 「편집기 작게 볼때는 전투편성표 집어넣던지」) — 「크게」 화면 머리줄에서
    const orgBtn = !given && !ro && !embedded ? <button type="button" className="ed-bar-x" onClick={() => nav('TaskOrg', embedded ? { coa: s.coa, back: ctx.mapPane?.back || 'COA' } : { coa: s.coa, back: 'Overlay', layer: s.type, oback: backTo })} title="전투편성표">전투편성표</button> : null;
    const bigBtn = embedded ? <button type="button" className="ed-bar-x" onClick={() => nav('Overlay', { layer: lay, coa: s.coa, back: ctx.mapPane?.back || 'COA' })} title="전체 화면 편집기" aria-label="전체 화면 편집기에서 그리기">{ro ? '크게' : '크게 · 그리기'}</button> : null;
    const closeBtn = !embedded ? <button type="button" className="ed-bar-x" onClick={closeNow} aria-label={backTo === 'Wargame' ? '닫기 · 방책분석으로' : '닫기 · 방책수립으로'}><span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>✕</span>닫기</button> : null;
    // 칸 모드 (3 ~ 6단계의 지도 칸): 두 줄 — 방책 (· 고르기) · 단추들 / 층 탭 (교관 2026-10-30 「여기도 정리」) · 창 모드: 한 줄 (제목 · 층 탭 · 상태 · 보관함 · ✕)
    const bar = embedded ? (
      <div key="bar" className="ed-bar ed-bar-embed">
        <div className="ed-bar-row">{picker || title}{layerTabs}<span className="ed-bar-sp" />{libBtn}{orgBtn}</div>{/* 「크게」 는 지도 안 (아래 dc-import#54) */}
      </div>
    ) : (
      <div key="bar" className="ed-bar">
        {title}{boardPick}{layerTabs}
        <span className="ed-bar-sp" />
        {/* 도형 수 | 저장 상태 — 따로 (사용자 2026-11-16 「n개 부족 어쩌고 저쩌고 텍스트 뭐야?」: 「6개 부족 · 권장 8–16 · 자동 저장됨」 이 한 줄로 붙어
            「6개가 부족」 으로 읽혔다). 권장 범위를 벗어나면 도형 수만 주황 */}
        {!given && <span className="ed-bar-st" title={`이 도/서식에 그린 도형 ${n}개 · 권장 ${lo}~${hi}개`} style={{ color: off ? '#C24700' : undefined, fontWeight: off ? 600 : undefined }}>도형 {n} / 권장 {lo}~{hi}</span>}
        <span className="ed-bar-st">{status}</span>
        {orgBtn}{libBtn}{closeBtn}
      </div>
    );

    return {
      layerName: given ? TITLE.enemy : String(s.name || '').trim() || defaultName(lay, s.coa),
      nameHint: defaultName(lay, s.coa),
      cntText: given ? `상급부대 적 상황 투명도 ${enemyIds.length}장` : `권장 ${lo}–${hi} · 현재 ${n}${n > hi ? ' 과다' : n < lo ? ' 부족' : ''}`,
      cntBg: off ? '#FFE0B0' : '#DFF5EA',
      cntFg: off ? '#C24700' : '#027648',
      chipText: chip[0], chipBg: chip[1], chipFg: chip[2],
      footNote: foot,
      mapTransform: 'none',
      setPen: setMode('pen'), setSymbol: setMode('symbol'), setLine: setMode('line'), setArea: setMode('area'), setErase: setMode('erase'),
      togglePressure: () => self.setState({ pressure: !s.pressure }), toggleSnap: () => self.setState({ snap: !s.snap }), togglePalm: () => self.setState({ palm: !s.palm }),
      typeTabs: v.typeTabs.map((t, i) => ({ ...t, pick: () => switchDoc(self, MAP_LAYERS[i]) })),
      paletteLabel: given ? '교관 제공 적 상황' : v.paletteLabel,
      tools: pal.map((nm, i) => {
        const on = s.sym === i && usePalette;
        return { name: nm, on, op: usePalette ? '1' : '0.45', pick: () => pickPal(i), bg: on ? '#E8F3FF' : '#FFFFFF', bd: on ? '#3182F6' : '#D1D6DB' };
      }),
      visRows: v.visRows.map((r, i) => {
        const k = MAP_LAYERS[i];
        return { ...r, note: k === s.type ? (given ? '교관 제공' : '편집 중') : refAll[k]?.shapes?.length ? '참고' : '미작성' };
      }),
      history: versions.map((o) => ({ label: `v${o.version}${o.auto ? ' 자동' : ''} · ${when(o.createdAt)} · 객체 ${isGeo(o) ? (o.shapes || []).length : (o.strokes || []).length}${isGeo(o) ? '' : ' · 이전 형식'}` })),
      undo: () => ed.handle.current?.undo(),
      save: () => saveNow(self, true),
      // 연결 방책은 3단계에서 고른 방책으로 고정 — 편집기 안에서 바꾸지 않는다 (교관 2026-10-29 「뭔가 이상한데」: 선택이 두 군데 · 「공통」 은 기동에 안 맞음).
      // 다른 방책에 같은 도면이 필요하면 보관함에서 복제. 이미 「공통」 으로 저장된 도면은 그대로 모든 방책에 보인다
      // 저장 단추는 「이 방책에 저장」 — 버전 번호는 뒤에서만 센다 (교관 2026-10-29 「지금의 방책에 추가해야 하는 거 아냐」)
      $t: texts({ '연결 방책': `연결 방책 · ${coaLabel(s.coa)}`, '새 버전으로 저장': s.saving ? '저장 중…' : given ? '교관 제공' : s.coa === 'common' ? '공통 도/서식으로 저장' : `방책 ${s.coa}에 저장`, '방책수립으로': '닫기' }),
      $el: (key, idx) => {
        switch (key) {
          case 'div#17': return HIDE; // 공통 · 방책 n 단추 줄
          case 'div#10': case 'div#12': case 'footer#83': return HIDE; // 시안의 유형 탭 · 이름 칸 · 꼬리줄 — 머리줄 (bar) 하나로
          case 'input#14': return field(given ? TITLE.enemy : s.name, (x) => { self.setState({ name: x }); ed.changed = true; clearTimeout(ed.timer); ed.timer = setTimeout(() => saveNow(self, false), AUTOSAVE_MS); }, ro);
          case 'button:공통': return coaBtn('common', true);
          case 'button:방책 1': return coaBtn('1');
          case 'button:방책 2': return coaBtn('2');
          case 'button:방책 3': return coaBtn('3');
          case 'section:펜 도구': return HIDE; // 시안의 도구판 — 편집기 자체 도구를 쓴다 (교관 2026-10-29 「편집기 툴 그대로 쓰면 안 돼, 전체를」)
          case 'button#39': return { onClick: () => self.setState({ w: idx[0] }), 'aria-pressed': s.w === idx[0] };
          case 'button:되돌리기': { const ok = !ro && s.canUndo[0]; return { onClick: () => ed.handle.current?.undo(), disabled: !ok, style: sty(undoBtn, ok) }; }
          case 'button:다시': { const ok = !ro && s.canUndo[1]; return { onClick: () => ed.handle.current?.redo(), disabled: !ok, style: sty(undoBtn, ok) }; }
          case 'button#47': {
            const k = DRAW[idx[0]][0], on = s.dt === k;
            return { onClick: () => pickDraw(k), 'aria-pressed': on, style: { height: '44px', padding: '0 12px', borderRadius: '10px', fontSize: '13px', border: on ? '1.5px solid #3182F6' : '1px solid #D1D6DB', background: on ? '#E8F3FF' : '#FFFFFF', color: '#191F28', fontWeight: on ? 700 : 400 } };
          }
          case 'button#51': {
            const i = idx[0], on = s.sym === i && usePalette;
            return { onPointerDown: (e) => startDrag(self, e, i, pal[i]), style: { height: '44px', padding: '0 12px', borderRadius: '10px', fontSize: '13px', fontWeight: '600', opacity: usePalette ? '1' : '0.45', background: on ? '#E8F3FF' : '#FFFFFF', color: '#191F28', border: `1.5px solid ${on ? '#3182F6' : '#D1D6DB'}`, touchAction: 'none' } };
          }
          // the map box: the geo editor (its own 확대 · 회전 · 맞춤 tools) — the prototype's map controls are not needed
          case 'div#52': return { className: 'ov-map', ref: (el) => { self._mapEl = el; }, style: { flex: '1 1 auto', minHeight: 0, position: 'relative', border: '1px solid #E5E8EB', borderRadius: '16px', overflow: 'hidden', background: '#E5E8EB' } };
          case 'dc-import#54': return { geoEdit };
          // the larger map box: the screen body scrolls instead of squeezing the rows above it
          case 'main#3': return { className: 'ov-main' }; // 지도가 나머지 전부 (styles.css .scr-Overlay)
          // 풀화면 편집기 (교관 2026-10-29 「편집기는 풀화면으로 쓰고 싶다」): 위 얇은 줄 (유형 탭 · 이름 · 연결 방책 · 함께 보이기) + 지도가 나머지 전부 — styles.css .scr-Overlay
          // 제목 줄 없음 (교관 2026-10-29 「필요 영역이야?」): 종류 · 연결 방책은 아래 줄에 있고, 도형 수 · 저장 상태 알림은 꼬리줄로
          case 'div#4': return { className: 'ov-title', style: { display: 'none' }, 'aria-hidden': true };
          case 'section#72': return { className: 'ov-with' };
          case 'div#55': case 'div#60': case 'div#61': case 'div#69': case 'div#70': return HIDE;
          case 'section#79': return { className: 'ov-ver', style: { background: '#FFFFFF', border: '1px solid #E5E8EB', borderRadius: '16px', padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: '0', overflowX: 'hidden', overflowY: 'auto' } };
          case 'button:복원': { const o = versions[idx[0]]; return { onClick: () => o && restore(self, o), disabled: ro || !isGeo(o), title: o && !isGeo(o) ? '이전 형식은 불러올 수 없습니다' : undefined }; }
          case 'button:새 버전으로 저장': {
            // 저장 → 이 방책에 고정하고 3단계로 돌아간다 (교관 「저장 눌렀는데 왜 안 닫혀」); 바뀐 게 없으면 그냥 닫는다
            const ok = !ro && !s.saving;
            const close = () => nav(backTo, s.coa && s.coa !== 'common' ? { coa: s.coa } : undefined);
            return { onClick: async () => { if (s.pending || ed.changed || !!latest?.auto) await saveNow(self, true); close(); }, disabled: !ok, style: { height: '48px', padding: '0 22px', borderRadius: '10px', border: 'none', background: '#3182F6', color: '#FFFFFF', fontSize: '16px', fontWeight: '600', ...(ok ? {} : { opacity: 0.45 }) } };
          }
          default: return undefined;
        }
      },
      $after: (key) => {
        // 꼬리줄에 다른 편집기 · 보관함 단추 없음 — 편집기는 3단계에서 열렸다 닫히는 창 (교관 2026-10-29 「팝업 상태에서 또 팝업이 열린 구조」)
        switch (key) {
          case 'dc-import#2': return bar; // 머리줄 (단계 바 자리)
          // 칸 (3 ~ 6단계): 「크게 · 그리기」 / 「크게 보기」 는 지도 안 왼쪽 위 (머리줄 단추 줄이 방책 탭 · 겹쳐 보기와 섞여 통일감이 없었다)
          case 'dc-import#54': return embedded ? <MapBigButton key="big" label={ctx.readOnly ? '크게 보기' : '크게 · 그리기'} onClick={() => nav('Overlay', { layer: s.type, coa: s.coa, back: ctx.mapPane?.back || 'COA' })} /> : null;
          // 꼬리줄 알림 (제목 줄에서 옮김): 도형 수 · 저장 상태
          case 'span#84': return [
            <span key="cnt" style={{ padding: '6px 10px', borderRadius: 999, fontSize: 12, fontWeight: 600, background: off ? '#FFE0B0' : '#DFF5EA', color: off ? '#C24700' : '#027648', whiteSpace: 'nowrap', flex: 'none' }}>{given ? `상급부대 적 상황 투명도 ${enemyIds.length}장` : `권장 ${lo}–${hi} · 현재 ${n}${n > hi ? ' 과다' : n < lo ? ' 부족' : ''}`}</span>,
            <span key="save" style={{ padding: '6px 10px', borderRadius: 999, fontSize: 12, fontWeight: 600, background: chip[1], color: chip[2], whiteSpace: 'nowrap', flex: 'none' }}>{chip[0]}</span>
          ];
          case 'div#52': return hint ? <div style={{ fontSize: 12, color: C.sub, padding: '2px 4px' }}>{hint}{s.penSeen ? ` · 펜 연결됨 · 필압 ${s.pressure ? '켬' : '끔'}` : ''}</div> : null;
          case 'button:방책 3': return <>{coas.filter((c) => !['1', '2', '3'].includes(c)).map((c) => { const p = coaBtn(c); return <button key={c} {...p}>{coaLabel(c)}</button>; })}</>;
          case 'h2#80': return versions.length ? null : <div style={{ fontSize: 13, color: C.sub, padding: '8px 0', lineHeight: 1.5 }}>{given ? '버전 없음' : '저장한 버전 없음'}</div>;
          // 도/서식 보관함 서랍 (머리줄 「보관함」 — 편집기와 함께, 그리기 도구 레일에는 없음; 교관 2026-10-30 「도서식보관함은 편집툴과 함께 있어야 해」):
          //   내가 그린 같은 종류의 투명도 목록 · 줄을 누르면 지도에 반투명 미리보기 · 넣기 / 바꾸기 (ImportPanel)
          case 'div#1': return [
            s.ghost ? <div key="ghost" style={{ ...pill, position: 'fixed', left: s.ghost.x, top: s.ghost.y, transform: 'translate(-50%, -130%)', pointerEvents: 'none', zIndex: 50 }}>{s.ghost.name}</div> : null,
            s.lib && !given && !ro ? (
              <aside key="lib" className="ov-lib ov-dark" role="dialog" aria-label="도/서식 보관함" style={{ position: 'fixed', top: 52, right: 0, bottom: 0, width: 'min(380px, 92vw)', zIndex: 60, display: 'flex', flexDirection: 'column', background: '#F2F4F6', borderLeft: `1px solid ${C.line}`, boxShadow: '-8px 0 24px rgba(0,0,0,.18)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px 8px 14px', borderBottom: `1px solid ${C.line}`, background: '#FFFFFF' }}>
                  <b style={{ fontSize: 15, flex: 1 }}>도/서식 보관함 <span style={{ fontSize: 12, fontWeight: 400, color: C.sub }}>· {coaLabel(s.coa)} {TAB_NAME[s.type]}에 넣기</span></b>
                  <button type="button" onClick={() => self.setState({ lib: false, pv: null })} aria-label="보관함 닫기" style={{ height: 36, minWidth: 36, padding: '0 10px', borderRadius: 10, border: `1px solid ${C.input}`, background: '#FFFFFF', fontSize: 14, fontFamily: 'inherit', cursor: 'pointer' }}>✕</button>
                </div>
                <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: 10 }}><ImportPanel self={self} /></div>
              </aside>
            ) : null
          ];
          default: return null;
        }
      }
    };
  }, (self, props, ctx) => {
    if (!ctx || ctx.role !== 'student') return {};
    const p = ctx.params || {};
    const want = DRAW_LAYERS.includes(p.layer) ? p.layer : 'friendly'; // 최위험 (enemyW) = 화면 층 「적 방책」 + 판
    const type = isEnemyLayer(want) ? 'enemy' : want;
    const coas = coasOf(ctx.sub);
    let coa = isEnemyLayer(want) ? 'common' : p.coa && (p.coa === 'common' || /^[1-9]$/.test(String(p.coa))) ? String(p.coa) : null;
    if (!coa) {
      const any = (ctx.sub.overlays || []).filter((o) => o.layer === want).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0];
      coa = any ? String(any.coa) : coas[0] || '1';
    }
    return { type, board: isEnemyLayer(want) ? want : undefined, coa, ...loadDoc(ctx, want, coa), nonce: 0, sym: 0, mode: null, dt: null, w: 1, msg: '', saving: false, savedAt: null, penSeen: false, canUndo: [false, false], ghost: null, lib: false, pick: null, pv: null, vis: Object.fromEntries(MAP_LAYERS.map((k) => [k, true])) };
  });
}

register('Overlay', overlayOf(GenOverlay, false));
register('DefOverlay', overlayOf(GenDefOverlay, true));
