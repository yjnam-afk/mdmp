// 문제지 IPB 탭 ③ 지형분석 · ④ 기상 · ⑤ 고가치표적 (aetem IPB 5단계의 3~5 — ①작전지역 · ②적 상황은 앞 탭) · ⑥ 민간요소 (2026-12-03).
//   교관이 주는 선택 자료 (사용자 2026-12-03 「옵셔널하게 처리한다고 우리 아까 얘기하지 않았냐」) — 탭마다 「문제지에 넣기」 확인란 ·
//   켠 탭만 학생 문제지에 보인다 (읽기 전용). 학생 과업 · 채점 아님. 저장 = brief.ipb { terrain, weather, hvt, civil } (server tasks/author.js)
import { useEffect, useRef, useState } from 'react';
import { C } from '../ui.jsx';
import { api } from '../../data/api.js';
import { mgrsToLngLat, latLonToMgrs } from '@geo/lib/utm';

// 접근로는 문제지의 독립 탭이 아니다 — 지형분석 탭 안의 마지막 하위 탭 (사용자 2026-12-03 「접근로를 왜 탭으로 뺐지..? 지형분석 안에 있어야지」) — AvenueTab.jsx · brief.ipb.terrain.av · 「문제지에 넣기」 도 지형분석과 하나
export const IPB_TABS = [['terrain', '지형분석'], ['weather', '기상'], ['hvt', '고가치표적'], ['civil', '민간요소']];
// 「문제지에 넣기」 는 상급부대 명령 말고 모든 탭 (사용자 2026-12-03 「작전지역부터다 ipb 아냐?」) — 작전지역 · 적 상황은 기본 켬 (전부터 학생에게 보이던 탭)
export const TAB_KEYS = [null, 'area', 'enemy', 'terrain', 'weather', 'hvt', 'civil'];
const DEFAULT_ON = new Set(['area', 'enemy']);
export const ipbOn = (brief, k) => { const v = brief?.ipb?.[k]?.on; return v == null ? DEFAULT_ON.has(k) : !!v; };

const box = { boxSizing: 'border-box', border: `1px solid ${C.input}`, borderRadius: 10, padding: '8px 10px', fontSize: 14, lineHeight: 1.5, color: C.ink, fontFamily: 'inherit', background: '#FFFFFF', width: '100%' };
const panel = { background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 12, padding: 12, display: 'flex', flexDirection: 'column', gap: 10 };
const read = { padding: '8px 10px', borderRadius: 10, background: '#F2F4F6', fontSize: 14, lineHeight: 1.6, color: C.ink, whiteSpace: 'pre-wrap' };
const lbl = { fontSize: 13, color: C.sub };
const lineBtn = { height: 40, padding: '0 14px', borderRadius: 10, border: `1px solid ${C.input}`, background: '#FFFFFF', color: C.ink, fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', flex: 'none' };
const filled = (x) => !!String(x || '').trim();

// 자동 입력 (server hq/ipbDraft.js — 사내 AI) · 빈 칸에만 넣는다 (교관이 쓴 것은 그대로). 단추는 없다 — 늘 자동이다
//   (사용자 2026-12-03 「무조건 자동 입력인데 왜 버튼을 만들어」). 탭을 열 때 칸이 비어 있으면 채운다 (문제지가 뒤에서 이미 채우는 중이면 기다린다 — autoTried).
//   채우는 동안에는 도는 고리만 보인다 (글자 로딩 없음)
const tried = new Set();
export const autoTried = tried; // 문제지가 뒤에서 채울 때도 같은 표시를 쓴다 (ProblemSheet — 두 번 돌지 않게)
export function Auto({ taskId, kind, onResult, empty }) {
  const [st, setSt] = useState('');
  const latest = useRef(onResult); latest.current = onResult; // 기다리는 동안 교관이 쓴 칸을 덮지 않게 — 결과가 올 때의 값으로 합친다
  const go = async () => {
    setSt('busy');
    try { const r = await api.post(`/tasks/${taskId}/hq/ipb-draft/${kind}`); latest.current(r); setSt(''); } catch (e) { setSt(e.message || '자동 작성 실패'); }
  };
  useEffect(() => { const k = taskId + ':' + kind; if (empty && taskId && !tried.has(k)) { tried.add(k); go(); } }, [taskId, kind]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!st) return null;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      {st === 'busy'
        ? <svg width="22" height="22" viewBox="0 0 24 24" role="img" aria-label="자동 입력 중"><circle cx="12" cy="12" r="9" fill="none" stroke="#E5E8EB" strokeWidth="3" /><path d="M12 3a9 9 0 0 1 9 9" fill="none" stroke="#3182F6" strokeWidth="3" strokeLinecap="round"><animateTransform attributeName="transform" type="rotate" from="0 12 12" to="360 12 12" dur="0.9s" repeatCount="indefinite" /></path></svg>
        : <span role="alert" style={{ fontSize: 12, color: '#BC1B2A' }}>{st}</span>}
    </span>
  );
}
// 탭이 비었는지 · 자동 작성 결과를 빈 칸에만 합치기 (문제지가 탭을 열지 않고 채울 때 — ProblemSheet)
export const ipbEmpty = (k, v = {}) => (k === 'hvt' ? !(v.rows || []).length : !({ terrain: OCOKA, weather: [...LIGHT, ...WX, ['date'], ['effect']], civil: ASCOPE }[k] || []).some(([f]) => filled(v[f])));
export const ipbMerge = (k, v = {}, r = {}, units) => (k === 'hvt' ? { ...v, rows: hvtMerge(v.rows || [], r.rows || [], units) } : fillEmpty(v, r.fields));
// 고가치표적 합치기: 새 표적은 덧붙이고, 이미 있는 표적 (같은 이름) 이 아직 지도의 적 부대에 이어지지 않았으면 잇는다 (교관이 고른 것은 그대로)
//   units = 지금 지도의 적 부대 (brief.enemyUnits) — 그림을 다시 읽어 적 부대가 바뀌면 옛 부대를 가리키는 줄은 이어지지 않은 줄이다 (2026-12-04)
//   예전 줄의 글 좌표 (loc) 는 이어진 것으로 치지 않는다 — 보관함 적 부호 자리에서 옮긴 값이라 그림을 읽은 뒤에는 맞지 않았다
const placedOf = (x, units) => !!x.unit && (!units || units.some((u) => u?.id === x.unit));
export const hvtMerge = (rows, add, units) => [...rows.map((x) => { const y = add.find((z) => z.name === x.name); return y && !placedOf(x, units) && y.unit ? { ...x, unit: y.unit } : x; }), ...add.filter((x) => !rows.some((y) => y.name === x.name))];
// 고가치표적이 다시 채울 만한 상태인가: 행이 없거나, 행은 있는데 어느 것도 지도의 적 부대에 이어지지 않았다
export const hvtNeedsFill = (v = {}, units) => !(v.rows || []).length || !(v.rows || []).some((x) => placedOf(x, units));
const fillEmpty = (v, fields) => ({ ...v, ...Object.fromEntries(Object.entries(fields || {}).filter(([k]) => !filled(v[k]))) });

// 「문제지에 넣기」 — 켜고 끄기 = 단추 + 확인란 (단추 규칙 ②)
export function Include({ on, onChange, editable }) {
  if (!editable) return null;
  return (
    <button type="button" aria-pressed={on} onClick={() => onChange(!on)}
      style={{ ...lineBtn, display: 'inline-flex', alignItems: 'center', gap: 8, borderColor: on ? C.green : C.input }}>
      <span aria-hidden="true" style={{ width: 18, height: 18, borderRadius: 5, boxSizing: 'border-box', border: on ? 'none' : `1.5px solid ${C.input}`, background: on ? C.green : '#FFFFFF', color: '#FFFFFF', fontSize: 13, lineHeight: '18px', textAlign: 'center' }}>{on ? '✓' : ''}</span>
      문제지에 넣기
    </button>
  );
}
// 글 칸 하나: 교관 = 입력 · 학생 = 쓴 것만
function Text({ label, tag, value, onChange, editable, ph, rows = 3 }) {
  if (!editable && !filled(value)) return null;
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <span style={lbl}>{label}{tag && <> <span style={{ color: C.line }}>|</span> {tag}</>}</span>
      {editable ? <textarea value={value || ''} onChange={(e) => onChange(e.target.value)} placeholder={ph} rows={rows} aria-label={label} style={{ ...box, resize: 'vertical', minHeight: rows * 24 + 16 }} />
        : <div style={read}>{String(value).trim()}</div>}
    </label>
  );
}
export const Shell = ({ title, on, setOn, editable, children, tools }) => (
  <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <b style={{ fontSize: 15, flex: 1 }}>{title}</b>{tools}<Include on={on} onChange={setOn} editable={editable} />
    </div>
    {children}
  </div>
);

// 지형분석 글 속 지점 (「A고지(DG43235868)」 꼴 — 이름 + MGRS) → 지도에 찍을 overlay 하나 (없으면 null). 칸마다 색 (aetem 지형분석 지도의 색).
//   4자리 좌표 (DG4562) 는 1 km 칸의 대표점이라 이름에 「일대」 를 붙인다. 좌표 뒤 가림 문자 (□) 는 숫자가 아니라 자연히 빠진다
const PT_FIELDS = [['key', '#B45309'], ['obs', '#15803D'], ['obst', '#C2410C'], ['cover', '#1D4ED8'], ['avenue', '#7C3AED']];
export function terrainPoints(v) {
  const seen = new Set(), shapes = [];
  for (const [k, color] of PT_FIELDS) {
    for (const m of String(v?.[k] || '').matchAll(/([^\s,(\/:·;]{1,20})\s*\(\s*((?:52\s?S\s?)?[A-HJ-NP-Z]{2}\s?\d{4,10})/g)) {
      const grid = m[2].replace(/\s+/g, ''), ll = mgrsToLngLat(grid);
      if (!ll || seen.has(grid)) continue;
      seen.add(grid);
      const digits = grid.replace(/^(?:52S)?[A-Z]{2}/, '').length;
      shapes.push({ id: 'tpt-' + grid, type: 'label', layer: 'terrain-pts', points: [ll], label: { text: '● ' + m[1] + (digits <= 4 ? ' 일대' : ''), color, font: 'bold 12px system-ui', background: 'rgba(255,255,255,0.88)' } });
    }
  }
  return shapes.length ? { key: 'terrain-pts', label: '지형분석 지점', shapes, layers: [{ id: 'terrain-pts', name: '지형분석 지점', visible: true, opacity: 1 }] } : null;
}

// ③ 지형분석 — 화면은 TerrainPanel.jsx (aetem 지형분석 카드를 닮은 탭 · 핵심지형 표 · 지형 효과 — 사용자 2026-12-03 「가장 중요한 영역은 여전히 텍스트필드잖아」).
//   여기 OCOKA 글 칸 (사내 AI 자동 입력이 채운다) 은 그 패널의 탭마다 「메모」 · 「종합」 으로 남는다
export const OCOKA = [['obs', '관측 · 사계', 'O'], ['cover', '은폐 · 엄폐', 'C'], ['obst', '장애물', 'O'], ['key', '핵심지형', 'K'], ['avenue', '접근로', 'A'], ['sum', '종합', '']];

// ⑥ 민간요소 — ASCOPE (지역 · 시설 · 능력 · 조직 · 주민 · 사건) + 작전 영향. 「자동 작성」 = 상급부대 명령서에 적힌 것만 (사용자 2026-12-03 「상급 작전명령서 기준으로 전체가 자동 작성」) — 명령서에 없으면 빈 칸, 교관이 채운다
const ASCOPE = [['area', '지역', 'A', '예: 행정구역 · 주거 밀집 지역 · 농경지'], ['struct', '시설', 'S', '예: 관공서 · 경찰서 · 병원 · 학교 · 교량 · 발전 · 통신 시설'], ['cap', '능력', 'C', '예: 의료 · 급수 · 전력 · 수송 등 주민 생활 유지 능력'],
  ['org', '조직', 'O', '예: 지방자치단체 · 경찰 · 소방 · 민방위 · 민간 단체'], ['people', '주민', 'P', '예: 인구 · 분포 · 피난민 예상 · 주민 성향'], ['event', '사건', 'E', '예: 장날 · 수확기 · 피난 행렬 등 작전에 영향을 주는 일'], ['effect', '작전 영향', '', '']];
export function CivilTab({ v = {}, set, editable, taskId }) {
  return (
    <Shell title="⑥ 민간요소" on={!!v.on} setOn={(on) => set({ ...v, on })} editable={editable}
      tools={editable && <Auto taskId={taskId} kind="civil" empty={!ASCOPE.some(([k]) => filled(v[k]))} onResult={(r) => set(fillEmpty(v, r.fields))} />}>
      <div style={panel}>
        {ASCOPE.map(([k, n, t, ph]) => <Text key={k} label={n} tag={t} ph={ph} value={v[k]} editable={editable} onChange={(x) => set({ ...v, [k]: x })} rows={k === 'effect' ? 4 : 2} />)}
        {!editable && !ASCOPE.some(([k]) => filled(v[k])) && <span style={lbl}>민간요소 자료 없음</span>}
      </div>
    </Shell>
  );
}

// ④ 기상 — 교관이 직접 입력 (사용자 2026-12-03 「기상은 광명제원으로 말고… aetem에서 가져올 필요가 없다」 — 자동 계산 · 가져오기 없음)
//   광명제원 칸 (BMNT · 일출 · 일몰 · EENT · 월출 · 월몰 · 월광) + 기상 요소 (aetem 기상 분석 항목) + 작전 영향
const LIGHT = [['bmnt', 'BMNT'], ['rise', '일출'], ['set', '일몰'], ['eent', 'EENT'], ['mrise', '월출'], ['mset', '월몰'], ['moon', '월광']];
const WX = [['vis', '시계', '예: 8 km · 새벽 안개'], ['wind', '바람', '예: 북서 3 m/s'], ['temp', '기온', '예: 최저 -5 ℃ · 최고 4 ℃'], ['hum', '습도', '예: 60 %'],
  ['rain', '강우', '예: 없음'], ['snow', '강설 · 결빙', '예: 하천 결빙 없음'], ['cloud', '구름', '예: 운량 40 % · 저운고 1,500 m']];
export function WeatherTab({ v = {}, set, editable, taskId }) {
  const field = ([k, n, ph]) => (!editable && !filled(v[k]) ? null : (
    <label key={k} style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, ...(k === 'date' ? { gridColumn: 'span 2' } : {}) }}><span style={lbl}>{n}</span>
      {editable ? <input value={v[k] || ''} placeholder={ph} onChange={(e) => set({ ...v, [k]: e.target.value })} aria-label={n} style={{ ...box, height: 40, padding: '0 10px' }} />
        : <div style={read}>{v[k]}</div>}
    </label>));
  return (
    <Shell title="④ 기상" on={!!v.on} setOn={(on) => set({ ...v, on })} editable={editable}
      tools={editable && <Auto taskId={taskId} kind="weather" empty={![...LIGHT, ...WX, ['date'], ['effect']].some(([k]) => filled(v[k]))} onResult={(r) => set(fillEmpty(v, r.fields))} />}>
      <div style={panel}>
        <b style={{ fontSize: 14 }}>광명제원</b>
        {/* 일자는 두 칸 폭 (「12. 2(수) ~ 12. 5(토)」 가 잘렸다) · 나머지 일곱 칸과 한 줄 (월광만 다음 줄로 떨어졌다 — 사용자 2026-12-04 「줄도 안 맞고」) */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: 8 }}>
          {[['date', '일자', '12.3.'], ...LIGHT.map(([k, n]) => [k, n, k === 'moon' ? '예: 35 %' : '00:00'])].map(field)}
        </div>
      </div>
      <div style={panel}>
        <b style={{ fontSize: 14 }}>기상 요소</b>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 8 }}>
          {WX.map(field)}
        </div>
        <Text label="작전 영향" value={v.effect} editable={editable} onChange={(x) => set({ ...v, effect: x })} rows={4} />
      </div>
    </Shell>
  );
}

// ⑤ 고가치표적 — aetem HVT 표 (범주 · 표적명칭 · 위치 · 비고). 줄 차례 = 적에게 중요한 차례 (ATP 5-0.2-1 2-293).
//   위치는 표에 따로 적지 않는다 — 줄을 지도의 적 부대 (적 상황 탭 · brief.enemyUnits) 에 잇고 그 부대의 좌표를 보여 준다. 지도에 없는 표적은 「지도에 없음」
//   (사용자 2026-12-04 「진짜 좌표 필요없어?」 「적은 상급작전명령서 기준이잖아?」 → 위치의 출처는 명령서 적 상황판 하나). 예전 줄의 손으로 쓴 좌표 (loc) 는 읽기만.
//   「적 편제에서 채우기」 단추는 뺐다 — 자동 입력이 채운다 (단추 없이 늘 자동 · 사용자 2026-12-03). 글칸은 글만큼 자란다 (비고가 잘려 보였다 — 사용자 2026-12-04 「삐져나오고」)
const CAT = ['지휘통제', '정보', '기동', '화력', '방호', '작전지속지원'];
const mgrsLL = (ll) => (Array.isArray(ll) ? latLonToMgrs(Number(ll[1]), Number(ll[0])) || '' : '');
export function HvtTab({ v = {}, set, editable, units = [], taskId }) {
  const rows = v.rows || [];
  const put = (l) => set({ ...v, rows: l });
  const placed = units.filter((u) => u?.id && Array.isArray(u.lnglat));
  const byId = new Map(placed.map((u) => [u.id, u]));
  // 예전 줄 (좌표를 글로 적은 것 — loc): 그 좌표 200 m 안의 지도 부대로 잇는다 (고르면 unit 으로 저장)
  const near = (t) => { const ll = filled(t) ? mgrsToLngLat(String(t).trim()) : null; return ll ? placed.find((x) => Math.hypot((x.lnglat[0] - ll[0]) * 88, (x.lnglat[1] - ll[1]) * 111) < 0.2) || null : null; };
  const cell = { padding: '6px 4px', borderBottom: `1px solid ${C.line}`, fontSize: 14, verticalAlign: 'top', textAlign: 'left' };
  const head = { ...cell, padding: '8px 4px', fontSize: 13, fontWeight: 600, color: C.sub, background: '#F2F4F6', verticalAlign: 'middle' };
  const inp = { ...box, minHeight: 40, padding: '8px 10px', fontSize: 14 };
  const sel = { ...inp, height: 40, padding: '0 8px' };
  const area = { ...inp, display: 'block', resize: 'none', overflow: 'hidden', fieldSizing: 'content' };
  const sub = { display: 'block', padding: '4px 2px 0', fontSize: 13, color: C.sub, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' };
  const txt = { padding: '8px 2px', whiteSpace: 'pre-wrap', wordBreak: 'keep-all', overflowWrap: 'anywhere' };
  return (
    <Shell title="⑤ 고가치표적" on={!!v.on} setOn={(on) => set({ ...v, on })} editable={editable}
      tools={editable && <Auto taskId={taskId} kind="hvt" empty={hvtNeedsFill(v, units)} onResult={(r) => put(hvtMerge(rows, r.rows || [], units))} />}>
      <div style={panel}>
        {!rows.length ? <span style={lbl}>고가치표적 없음</span> : (
          <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
            <thead><tr>
              <th style={{ ...head, width: 44, paddingLeft: 8 }}>번호</th><th style={{ ...head, width: 132 }}>범주</th><th style={{ ...head, width: '24%' }}>표적명칭</th>
              <th style={{ ...head, width: '24%' }}>위치 (지도의 적 부대)</th><th style={head}>비고</th>{editable && <th style={{ ...head, width: 44 }} />}
            </tr></thead>
            <tbody>{rows.map((r, i) => {
              const ch = (p) => put(rows.map((x, k) => (k === i ? { ...x, ...p } : x)));
              const u = r.unit ? byId.get(r.unit) || null : near(r.loc), at = u ? mgrsLL(u.lnglat) : '';
              return (
                <tr key={i}>
                  <td style={{ ...cell, paddingLeft: 8, paddingTop: 16, fontVariantNumeric: 'tabular-nums' }}>{i + 1}</td>
                  <td style={cell}>{editable
                    ? <select value={r.cat || ''} onChange={(e) => ch({ cat: e.target.value })} style={sel} aria-label={`${i + 1} 범주`}><option value="">—</option>{CAT.map((c) => <option key={c}>{c}</option>)}</select>
                    : <div style={txt}>{r.cat}</div>}</td>
                  <td style={cell}>{editable
                    ? <textarea rows={1} value={r.name || ''} onChange={(e) => ch({ name: e.target.value })} style={area} aria-label={`${i + 1} 표적명칭`} />
                    : <div style={{ ...txt, fontWeight: 600 }}>{r.name}</div>}</td>
                  <td style={cell}>
                    {editable
                      ? <select value={u ? u.id : ''} onChange={(e) => ch({ unit: e.target.value, loc: '' })} style={sel} aria-label={`${i + 1} 위치 — 지도의 적 부대`}>
                          <option value="">지도에 없음</option>{placed.map((x) => <option key={x.id} value={x.id}>{x.unit}</option>)}
                        </select>
                      : <div style={txt}>{u ? u.unit : filled(r.loc) ? '' : '지도에 없음'}</div>}
                    {(at || (!u && filled(r.loc))) && <span style={sub}>{at || r.loc}</span>}
                  </td>
                  <td style={cell}>{editable
                    ? <textarea rows={1} value={r.note || ''} onChange={(e) => ch({ note: e.target.value })} style={area} aria-label={`${i + 1} 비고`} />
                    : <div style={txt}>{r.note}</div>}</td>
                  {editable && <td style={{ ...cell, padding: '6px 2px' }}><button type="button" aria-label={`${r.name || '행'} 지우기`} onClick={() => put(rows.filter((_, k) => k !== i))} style={{ width: 40, height: 40, border: 'none', borderRadius: 8, background: 'transparent', color: '#8A1420', fontSize: 15, cursor: 'pointer' }}>✕</button></td>}
                </tr>
              );
            })}</tbody>
          </table>
        )}
        {editable && <button type="button" onClick={() => put([...rows, { cat: '', name: '', unit: '', note: '' }])} style={{ ...lineBtn, alignSelf: 'flex-start' }}>+ 표적 추가</button>}
      </div>
    </Shell>
  );
}
