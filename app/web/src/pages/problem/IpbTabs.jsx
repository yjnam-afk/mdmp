// 문제지 IPB 탭 ③ 지형분석 · ④ 기상 · ⑤ 고가치표적 (aetem IPB 5단계의 3~5 — ①작전지역 · ②적 상황은 앞 탭).
//   교관이 주는 선택 자료 (사용자 2026-12-03 「옵셔널하게 처리한다고 우리 아까 얘기하지 않았냐」) — 탭마다 「문제지에 넣기」 확인란 ·
//   켠 탭만 학생 문제지에 보인다 (읽기 전용). 학생 과업 · 채점 아님. 저장 = brief.ipb { terrain, weather, hvt } (server tasks/author.js)
import { useState } from 'react';
import { C } from '../ui.jsx';

export const IPB_TABS = [['terrain', '지형분석'], ['weather', '기상'], ['hvt', '고가치표적']];
export const ipbOn = (brief, k) => !!brief?.ipb?.[k]?.on;

const box = { boxSizing: 'border-box', border: `1px solid ${C.input}`, borderRadius: 10, padding: '8px 10px', fontSize: 14, lineHeight: 1.5, color: C.ink, fontFamily: 'inherit', background: '#FFFFFF', width: '100%' };
const panel = { background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 12, padding: 12, display: 'flex', flexDirection: 'column', gap: 10 };
const read = { padding: '8px 10px', borderRadius: 10, background: '#F2F4F6', fontSize: 14, lineHeight: 1.6, color: C.ink, whiteSpace: 'pre-wrap' };
const lbl = { fontSize: 13, color: C.sub };
const lineBtn = { height: 40, padding: '0 14px', borderRadius: 10, border: `1px solid ${C.input}`, background: '#FFFFFF', color: C.ink, fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', flex: 'none' };
const filled = (x) => !!String(x || '').trim();

// 「문제지에 넣기」 — 켜고 끄기 = 단추 + 확인란 (단추 규칙 ②)
function Include({ on, onChange, editable }) {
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
const Shell = ({ title, on, setOn, editable, children, tools }) => (
  <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <b style={{ fontSize: 15, flex: 1 }}>{title}</b>{tools}<Include on={on} onChange={setOn} editable={editable} />
    </div>
    {editable && !on && <span style={{ fontSize: 13, color: C.sub }}>학생 문제지에 없음</span>}
    {children}
  </div>
);

// ③ 지형분석 — OCOKA (aetem 지형분석 탭: 관측·사계 · 은폐·엄폐 · 장애물 · 핵심지형 · 접근로) + 종합
const OCOKA = [['obs', '관측 · 사계', 'O'], ['cover', '은폐 · 엄폐', 'C'], ['obst', '장애물', 'O'], ['key', '핵심지형', 'K'], ['avenue', '접근로', 'A'], ['sum', '종합', '']];
export function TerrainTab({ v = {}, set, editable }) {
  return (
    <Shell title="③ 지형분석" on={!!v.on} setOn={(on) => set({ ...v, on })} editable={editable}>
      <div style={panel}>
        {OCOKA.map(([k, n, t]) => <Text key={k} label={n} tag={t} value={v[k]} editable={editable} onChange={(x) => set({ ...v, [k]: x })} rows={k === 'sum' ? 4 : 3} />)}
      </div>
    </Shell>
  );
}

// ── 광명제원 (aetem illumination 처럼 오프라인 천문 계산): 해 (BMNT · 일출 · 일몰 · EENT = 항해박명 -12°) · 월광 (%) — 작전지역 가운데 · 작전 일자
const rad = Math.PI / 180;
function sunTimes(date, lng, lat) {
  // NOAA 간이식 — 분 단위 정확도 (현지 시각 KST +9)
  const d = new Date(date + 'T12:00:00Z');
  const n = Math.floor((d - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5);
  const g = 2 * Math.PI / 365 * (n - 1);
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const at = (alt) => {
    const c = (Math.sin(alt * rad) - Math.sin(lat * rad) * Math.sin(dec)) / (Math.cos(lat * rad) * Math.cos(dec));
    if (c < -1 || c > 1) return [null, null];
    const ha = Math.acos(c) / rad;
    const noon = 720 - 4 * lng - eq + 540; // KST 분
    return [noon - 4 * ha, noon + 4 * ha];
  };
  const [rise, set] = at(-0.833), [bmnt, eent] = at(-12);
  return { bmnt, rise, set, eent };
}
const hm = (m) => (m == null ? '—' : `${String(Math.floor(((m % 1440) + 1440) % 1440 / 60)).padStart(2, '0')}:${String(Math.round(((m % 60) + 60) % 60) % 60).padStart(2, '0')}`);
function moonLight(date) {
  const days = (Date.parse(date + 'T12:00:00Z') - Date.UTC(2000, 0, 6, 18, 14)) / 864e5;
  const age = ((days % 29.530588) + 29.530588) % 29.530588;
  return { pct: Math.round((1 - Math.cos(2 * Math.PI * age / 29.530588)) / 2 * 100), age: Math.round(age) };
}
export const illumination = (date, center) => {
  if (!date || !center) return null;
  const s = sunTimes(date, center[0], center[1]);
  return { BMNT: hm(s.bmnt), 일출: hm(s.rise), 일몰: hm(s.set), EENT: hm(s.eent), 월광: `${moonLight(date).pct}% (월령 ${moonLight(date).age}일)` };
};

// ④ 기상 — aetem 기상 분석 항목 (시계 · 안개 · 바람 · 기온 · 습도 · 강우 · 강설 · 결빙 · 구름 · 작전 영향) + 광명제원 (작전 일자 → 자동)
const WX = [['vis', '시계', '예: 8 km · 새벽 안개'], ['wind', '바람', '예: 북서 3 m/s'], ['temp', '기온', '예: 최저 -5 ℃ · 최고 4 ℃'], ['hum', '습도', '예: 60 %'],
  ['rain', '강우', '예: 없음'], ['snow', '강설 · 결빙', '예: 하천 결빙 없음'], ['cloud', '구름', '예: 운량 40 % · 저운고 1,500 m']];
export function WeatherTab({ v = {}, set, editable, center }) {
  const il = illumination(v.date, center);
  return (
    <Shell title="④ 기상" on={!!v.on} setOn={(on) => set({ ...v, on })} editable={editable}>
      <div style={panel}>
        <b style={{ fontSize: 14 }}>광명제원</b>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, ...lbl }}>작전 일자
          {editable ? <input type="date" value={v.date || ''} onChange={(e) => set({ ...v, date: e.target.value })} style={{ ...box, width: 180, height: 40, padding: '0 8px' }} />
            : <b style={{ color: C.ink }}>{v.date || '—'}</b>}
        </label>
        {il ? (
          <table style={{ borderCollapse: 'collapse', fontSize: 14 }}>
            <tbody><tr>{Object.keys(il).map((k) => <th key={k} style={{ padding: '6px 10px', fontSize: 12, fontWeight: 600, color: C.sub, background: '#F2F4F6', textAlign: 'left' }}>{k}</th>)}</tr>
              <tr>{Object.values(il).map((x, i) => <td key={i} style={{ padding: '6px 10px', borderBottom: `1px solid ${C.line}`, fontVariantNumeric: 'tabular-nums' }}>{x}</td>)}</tr></tbody>
          </table>
        ) : <span style={lbl}>{center ? '작전 일자 없음' : '작전지역 없음'}</span>}
      </div>
      <div style={panel}>
        <b style={{ fontSize: 14 }}>기상 요소</b>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 8 }}>
          {WX.map(([k, n, ph]) => (!editable && !filled(v[k]) ? null : (
            <label key={k} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}><span style={lbl}>{n}</span>
              {editable ? <input value={v[k] || ''} placeholder={ph} onChange={(e) => set({ ...v, [k]: e.target.value })} aria-label={n} style={{ ...box, height: 40, padding: '0 10px' }} />
                : <div style={read}>{v[k]}</div>}
            </label>)))}
        </div>
        <Text label="작전 영향" value={v.effect} editable={editable} onChange={(x) => set({ ...v, effect: x })} rows={4} />
      </div>
    </Shell>
  );
}

// ⑤ 고가치표적 — aetem HVT 표 (범주 · 표적명칭 · 위치 · 비고). 「적 편제에서 채우기」 = 편제 이름으로 범주를 짐작한 행 (교관이 고친다)
const CAT = ['지휘통제', '정보', '기동', '화력', '방호', '작전지속지원'];
const catOf = (name) => (/지휘|사령|본부|통신/.test(name) ? '지휘통제' : /정찰|정보|전자/.test(name) ? '정보' : /포병|포대|박격|방사포|자주포|화력/.test(name) ? '화력'
  : /방공|대공|고사|화학|공병/.test(name) ? '방호' : /보급|정비|의무|군수|수송/.test(name) ? '작전지속지원' : /전차|기계화|기보/.test(name) ? '기동' : '');
export function HvtTab({ v = {}, set, editable, oob = [] }) {
  const rows = v.rows || [];
  const [pick, setPick] = useState(null);
  const put = (l) => set({ ...v, rows: l });
  const fromOob = () => put([...rows, ...oob.map((u) => ({ cat: catOf(u.unit), name: u.unit, loc: '', note: u.note || '' })).filter((r) => r.cat && !rows.some((x) => x.name === r.name))]);
  const cell = { padding: '6px 8px', borderBottom: `1px solid ${C.line}`, fontSize: 13, verticalAlign: 'middle', textAlign: 'left' };
  const head = { ...cell, fontSize: 12, fontWeight: 600, color: C.sub, background: '#F2F4F6' };
  const inp = { ...box, height: 36, padding: '0 8px', fontSize: 13 };
  return (
    <Shell title="⑤ 고가치표적" on={!!v.on} setOn={(on) => set({ ...v, on })} editable={editable}
      tools={editable && oob.length > 0 && <button type="button" onClick={fromOob} style={lineBtn}>적 편제에서 채우기</button>}>
      <div style={panel}>
        {!rows.length ? <span style={lbl}>고가치표적 없음</span> : (
          <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
            <thead><tr><th style={{ ...head, width: 44 }}>번호</th><th style={{ ...head, width: 130 }}>범주</th><th style={head}>표적명칭</th><th style={{ ...head, width: '22%' }}>위치</th><th style={{ ...head, width: '24%' }}>비고</th>{editable && <th style={{ ...head, width: 40 }} />}</tr></thead>
            <tbody>{rows.map((r, i) => {
              const ch = (p) => put(rows.map((x, k) => (k === i ? { ...x, ...p } : x)));
              return (
                <tr key={i} onClick={() => setPick(i)} style={{ background: pick === i && editable ? '#F9FAFB' : undefined }}>
                  <td style={{ ...cell, fontVariantNumeric: 'tabular-nums' }}>{i + 1}</td>
                  <td style={cell}>{editable ? <select value={r.cat || ''} onChange={(e) => ch({ cat: e.target.value })} style={inp} aria-label="범주"><option value="">—</option>{CAT.map((c) => <option key={c}>{c}</option>)}</select> : r.cat}</td>
                  <td style={cell}>{editable ? <input value={r.name || ''} onChange={(e) => ch({ name: e.target.value })} style={inp} aria-label="표적명칭" /> : r.name}</td>
                  <td style={cell}>{editable ? <input value={r.loc || ''} placeholder="52S DG …" onChange={(e) => ch({ loc: e.target.value })} style={inp} aria-label="위치" /> : r.loc}</td>
                  <td style={cell}>{editable ? <input value={r.note || ''} onChange={(e) => ch({ note: e.target.value })} style={inp} aria-label="비고" /> : r.note}</td>
                  {editable && <td style={{ ...cell, padding: 2 }}><button type="button" aria-label={`${r.name || '행'} 지우기`} onClick={(e) => { e.stopPropagation(); put(rows.filter((_, k) => k !== i)); }} style={{ width: 36, height: 36, border: 'none', background: 'transparent', color: '#8A1420', fontSize: 15, cursor: 'pointer' }}>✕</button></td>}
                </tr>
              );
            })}</tbody>
          </table>
        )}
        {editable && <button type="button" onClick={() => put([...rows, { cat: '', name: '', loc: '', note: '' }])} style={{ ...lineBtn, alignSelf: 'flex-start' }}>+ 표적 추가</button>}
      </div>
    </Shell>
  );
}
