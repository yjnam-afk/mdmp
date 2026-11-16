import { useEffect, useMemo, useState } from 'react';
import { AtkMap, DefMap } from '../registry.jsx';
import { C } from '../common.jsx';
import { layerData } from '../maps.jsx';
import { hhmm, mdhm } from '../../data/api.js';
import { BARS, buildEvents } from './answer.js';
import { coasAll } from '../../data/answer.js';

const btn = { height: 44, minWidth: 44, padding: '0 12px', borderRadius: 10, border: 'none', background: '#F2F4F6', fontSize: 14, fontWeight: 600, fontFamily: 'inherit', color: '#333D4B', cursor: 'pointer' };
export function Replay({ sub, def, coa0, onClose }) {
  const events = useMemo(() => buildEvents(sub), [sub]);
  const coas = useMemo(() => coasAll(sub), [sub]);
  const [i, setI] = useState(0);
  const [play, setPlay] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [coa, setCoa] = useState(coa0);
  useEffect(() => {
    if (!play) return undefined;
    const t = setTimeout(() => { if (i < events.length - 1) setI(i + 1); else setPlay(false); }, 1400 / speed);
    return () => clearTimeout(t);
  }, [play, i, speed, events.length]);
  useEffect(() => {
    const el = document.getElementById('replay-ev-' + i);
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [i]);
  const ev = events[i] || {};
  const at = Date.parse(ev.at || 0);
  const t0 = Date.parse(sub.startedAt || ev.at || 0);
  const ovs = (sub.overlays || []).filter((o) => Date.parse(o.createdAt) <= at);
  const data = layerData(ovs, coa);
  const nLayers = Object.keys(data).length;
  const Map = def ? DefMap : AtkMap;
  const onLayer = ev.overlay && (ev.overlay.coa === 'common' || ev.overlay.coa === coa) ? ev.overlay.layer : 'all';
  return (
    <div role="dialog" aria-label="작성 과정 재생" style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(25,31,40,0.62)', display: 'flex', justifyContent: 'center', alignItems: 'flex-start', padding: '24px 16px', boxSizing: 'border-box' }}>
      <div style={{ width: 760, maxWidth: '100%', maxHeight: '100%', overflow: 'hidden', boxSizing: 'border-box', background: '#FFFFFF', borderRadius: 16, padding: 16, display: 'flex', flexDirection: 'column', gap: 10, fontFamily: "Pretendard, 'Pretendard Variable', 'Malgun Gothic', sans-serif", color: C.ink }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: 18, flex: 1 }}>작성 과정 재생 <span style={{ fontSize: 13, fontWeight: 500, color: C.sub }}>· 답안 {sub.code} · 기록 {events.length}건</span></h2>
          <label style={{ fontSize: 12, color: C.sub, display: 'flex', alignItems: 'center', gap: 6 }}>지도 방책
            <select value={coa} onChange={(e) => setCoa(e.target.value)} style={{ height: 40, borderRadius: 10, border: `1px solid ${C.input}`, fontSize: 13, padding: '0 6px' }}>
              {coas.map((k) => <option key={k} value={k}>방책 {k}</option>)}
            </select>
          </label>
          <button onClick={onClose} style={btn}>닫기</button>
        </div>
        <div className="g-map" style={{ flex: '1 1 380px', minHeight: 180, maxHeight: 380, position: 'relative', border: `1px solid ${C.line}`, borderRadius: 10, overflow: 'hidden', background: '#D1D6DB' }}>
          <Map data={data} active={onLayer} showEnemy showFriendly showFire showObstacle showIntel showSustain showC2 />
          <div style={{ position: 'absolute', left: 8, top: 8, padding: '4px 10px', borderRadius: 999, background: 'rgba(25,31,40,0.92)', color: '#FFFFFF', fontSize: 12 }}>
            {hhmm(ev.at)} · 시작 +{Math.max(0, Math.round((at - t0) / 60000))}분 · 도/서식 {nLayers}종 표시
          </div>
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          {['rcv', 'msn', 'coa', 'war', 'dec', 'ord'].map((k, n) => (
            <span key={k} style={{ flex: 1, textAlign: 'center', padding: '4px 0', borderRadius: 8, fontSize: 11, fontWeight: 600, background: ev.step === k ? C.green : '#F2F4F6', color: ev.step === k ? '#FFFFFF' : C.sub }}>{BARS[n][1]}</span>
          ))}
        </div>
        <div style={{ padding: '8px 12px', borderRadius: 10, background: C.greenL, border: `1px solid ${C.green}`, fontSize: 14, fontWeight: 600 }}>
          {i + 1} / {events.length} · {ev.label || '기록이 없습니다'}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 'none' }}>
          <button onClick={() => { setPlay(false); setI(0); }} aria-label="처음으로" style={btn}>⏮</button>
          <button onClick={() => { setPlay(false); setI(Math.max(0, i - 1)); }} aria-label="이전 기록" style={btn}>‹</button>
          <button onClick={() => { if (!play && i >= events.length - 1) setI(0); setPlay(!play); }} style={{ ...btn, minWidth: 92, background: C.green, color: '#FFFFFF', border: 'none', fontWeight: 700 }}>{play ? '일시정지' : '재생'}</button>
          <button onClick={() => { setPlay(false); setI(Math.min(events.length - 1, i + 1)); }} aria-label="다음 기록" style={btn}>›</button>
          <input type="range" min={0} max={Math.max(0, events.length - 1)} value={i} onChange={(e) => { setPlay(false); setI(Number(e.target.value)); }} aria-label="재생 위치" style={{ flex: 1, height: 44 }} />
          <span role="group" aria-label="재생 배속" style={{ flex: 'none', display: 'inline-flex', padding: 3, gap: 2, borderRadius: 10, background: '#F2F4F6' }}>{[1, 2, 4].map((x) => <button key={x} onClick={() => setSpeed(x)} aria-pressed={speed === x} style={{ height: 38, minWidth: 40, padding: '0 8px', border: 'none', borderRadius: 8, fontSize: 14, fontFamily: 'inherit', cursor: 'pointer', background: speed === x ? '#FFFFFF' : 'transparent', boxShadow: speed === x ? '0 1px 2px rgba(0,0,0,0.08)' : 'none', color: speed === x ? '#191F28' : '#6B7684', fontWeight: speed === x ? 700 : 500 }}>{x}×</button>)}</span>
        </div>
        <div style={{ flex: '1 1 80px', minHeight: 60, overflowY: 'auto', border: `1px solid ${C.line}`, borderRadius: 10 }}>
          {events.map((e, n) => (
            <button key={n} id={'replay-ev-' + n} onClick={() => { setPlay(false); setI(n); }} style={{ display: 'flex', width: '100%', gap: 10, alignItems: 'center', minHeight: 40, padding: '0 12px', border: 'none', borderBottom: `1px solid #F2F4F6`, background: n === i ? C.greenL : n < i ? '#F9FAFB' : '#FFFFFF', textAlign: 'left', fontSize: 13, color: n <= i ? C.ink : C.sub }}>
              <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 12, width: 92, flex: 'none' }}>{mdhm(e.at).slice(6)} +{Math.max(0, Math.round((Date.parse(e.at) - t0) / 60000))}분</span>
              <span style={{ fontWeight: n === i ? 700 : 400 }}>{e.label}</span>
            </button>
          ))}
          {!(sub.history || []).length && <div style={{ padding: '8px 12px', fontSize: 12, color: C.sub }}>단계 입력 기록이 없는 답안입니다 · 도/서식 · 전투편성 저장 기록으로 재생합니다.</div>}
        </div>
      </div>
    </div>
  );
}
