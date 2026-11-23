// Shared look of the screens added around the prototypes (첫 화면 · 과제 출제 · 결과 공개 · 질문 답변 · 평가 결과 ·
// 학습자료 · 교관에게 질문). Same palette, type, radii and button sizes as the prototypes; 800px tablet frame.
import { Dialog, dlgBtn } from './Dialog.jsx';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { closeTarget } from '../data/backstack.js';

export const C = { ink: '#191F28', sub: '#4E5968', line: '#E5E8EB', input: '#D1D6DB', green: '#3182F6', greenL: '#E8F3FF', greenD: '#027648', dark: '#191F28', dark2: '#333D4B', gold: '#FFBD51', warn: '#E45600', warnBg: '#FFE0B0', red: '#8A1420', redBg: '#FFEEEE', bg: '#F7F8FA', blue: '#1957C2' };
export const font = "Pretendard, 'Pretendard Variable', 'Malgun Gothic', sans-serif";
export const mono = "'IBM Plex Mono', monospace";
export const card = { background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 16, padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 12 };
export const btn = (primary, extra) => ({ height: 48, padding: '0 20px', boxSizing: 'border-box', borderRadius: 10, border: primary ? 'none' : `1px solid ${C.input}`, background: primary ? C.green : '#FFFFFF', color: primary ? '#FFFFFF' : C.ink, fontSize: primary ? 16 : 14, fontWeight: 600, cursor: 'pointer', fontFamily: font, ...extra });
export const smallBtn = (on) => ({ height: 44, padding: '0 14px', borderRadius: 10, border: on ? `1.5px solid ${C.green}` : `1px solid ${C.input}`, background: '#FFFFFF', color: C.ink, fontSize: 13, fontWeight: on ? 700 : 500, cursor: 'pointer', fontFamily: font });
export const chip = (bg, fg) => ({ padding: '4px 10px', borderRadius: 999, fontSize: 12, fontWeight: 600, background: bg, color: fg, whiteSpace: 'nowrap' });
export const input = { height: 46, boxSizing: 'border-box', padding: '0 12px', border: `1px solid ${C.input}`, borderRadius: 10, fontSize: 15, color: C.ink, fontFamily: font, width: '100%' };
export const textarea = { boxSizing: 'border-box', padding: '8px 10px', border: `1px solid ${C.input}`, borderRadius: 10, fontSize: 14, color: C.ink, fontFamily: font, resize: 'vertical', width: '100%' };
export const label = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: C.sub };
export const h2 = { margin: 0, fontSize: 16, fontWeight: 700 };
// 공격 · 방어 이름표: 연한 바탕색 — 과제 종류를 한눈에 가른다 (2026-11-18 회색으로 바꿨다가 「최소한 여기는 색을」 로 되살림)
export const TYPE = { atk: ['공격', '#FFD4D6', '#A51926'], def: ['방어', '#C9E2FF', '#194AA6'] };
export const STATUS = {
  // 상태 색 = 단계마다 하나 · 학생과 같은 단계는 같은 색 (사용자 2026-11-18 「같은 색깔인 것들이 있네?」): 출제 회색 · 공개 예정 보라 · 공개 중 파랑 · 평가 중 주황 · 평가 완료 초록 (학생 미제출 빨강)
  draft: ['출제 중', '#F2F4F6', '#333D4B'], scheduled: ['공개 예정', '#EFEBFF', '#5B3FC4'], open: ['공개 중', '#E8F3FF', '#1957C2'],
  closed: ['평가 중', '#FFF1DC', '#B25E00'], released: ['평가 완료', '#DFF5EA', '#027648'] // 교관 첫 화면 단계 (pages/inst/Home.jsx STAGES) 도 이 이름 · 순서
};
// 시안 (AETEM 작전 계획 실습) 부품 — 사용자 2026-11-11 「너무 전체적으로 밋밋하네」: 색만 옮기고 부품 모양은 안 옮겼던 것.
//   알약 탭 (고른 것 검정 채움 · 숫자 옅게) · 보조 단추는 회색 채움 (테두리 없음) · 주 단추 파랑 채움 · 카드 안 정보는 회색 칸 · 상태는 색 글자.
//   질문 답변 화면 (pages/inst/QnA.jsx) 에 먼저 — 확정되면 다른 화면으로
export const S2 = {
  // 회색 단추 바탕 #F2F4F6 은 S2.soft (단추 모양 함수) 안에
  ink: '#191F28', sub: '#6B7684', inner: '#F7F8FA', blue: '#3182F6', orange: '#F08C00', red: '#E5484D', green: '#03B26C', purple: '#7B5CE6',
  pill: (on, extra) => ({ height: 40, padding: '0 16px', boxSizing: 'border-box', borderRadius: 999, border: `1px solid ${on ? '#191F28' : C.line}`, background: on ? '#191F28' : '#FFFFFF', color: on ? '#FFFFFF' : C.ink, fontSize: 15, fontWeight: 600, fontFamily: font, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', ...extra }),
  soft: (extra) => ({ height: 44, padding: '0 18px', boxSizing: 'border-box', borderRadius: 12, border: 'none', background: '#F2F4F6', color: '#333D4B', fontSize: 15, fontWeight: 600, fontFamily: font, cursor: 'pointer', whiteSpace: 'nowrap', ...extra }),
  primary: (extra) => ({ height: 48, padding: '0 22px', boxSizing: 'border-box', borderRadius: 12, border: 'none', background: '#3182F6', color: '#FFFFFF', fontSize: 16, fontWeight: 700, fontFamily: font, cursor: 'pointer', whiteSpace: 'nowrap', ...extra }),
  // 단추 세 단계 (사용자 2026-11-11 「버튼만 풀로 찬 퍼런 컬러라서 버튼만 눈에 들어오네」): primary 꽉 찬 파랑 = 저장 · 제출처럼 확정하는 동작만 ·
  //   tint 연한 파랑 = 다음 할 일로 가는 이동 (카드 「다음 미채점 답안 평가」 · 「출제 계속」 · 「평가 열기」) · soft 회색 = 나머지
  // tint = 연파랑: 「다음에 할 일」 로 가는 카드 주 단추 (2026-11-18 회색으로 바꿨다가 되살림 — 꽉 찬 파랑 primary 와는 다르다)
  tint: (extra) => ({ height: 48, padding: '0 20px', boxSizing: 'border-box', borderRadius: 12, border: 'none', background: '#E8F3FF', color: '#1B64DA', fontSize: 16, fontWeight: 700, fontFamily: font, cursor: 'pointer', whiteSpace: 'nowrap', ...extra }),
  // 하나 고르기 (단추 규칙 ①): 회색 묶음 segBox 안에 seg 단추 — 고른 칸만 흰색 (학생 학습자료 「전체 · 우수 사례 · 전형적 오류」 모양)
  segBox: (extra) => ({ display: 'inline-flex', flexWrap: 'wrap', padding: 3, gap: 2, borderRadius: 10, background: '#F2F4F6', ...extra }),
  seg: (on, extra) => ({ height: 36, padding: '0 14px', boxSizing: 'border-box', border: 'none', borderRadius: 8, background: on ? '#FFFFFF' : 'transparent', boxShadow: on ? '0 1px 2px rgba(0,0,0,0.08)' : 'none', color: on ? '#191F28' : '#6B7684', fontSize: 14, fontWeight: on ? 700 : 500, fontFamily: font, cursor: 'pointer', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: 6, ...extra }),
  card: { background: '#FFFFFF', border: `1px solid ${C.line}`, borderRadius: 16, padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: 14, boxSizing: 'border-box' },
  innerBox: { background: '#F7F8FA', borderRadius: 12, padding: '14px 16px' },
  tag: (bg, fg) => ({ height: 24, padding: '0 8px', borderRadius: 6, fontSize: 12, fontWeight: 700, background: bg, color: fg, display: 'inline-flex', alignItems: 'center', whiteSpace: 'nowrap' })
};
// 질문 수 (사용자 2026-11-12 「각 과제에서도 질문 답변 전체와 확인 숫자」 — 과제 카드 · 과제 목록 · 답안 목록 위 단추가 같이 쓴다):
//   전체 n · 대기 m — 늘 같은 모양 (대기 0 = 회색 · 있으면 주황) · 숫자 칸 폭 고정 (사용자 2026-11-12 「버튼 내 가변 텍스트로 크기 왔다리갔다리」 —
//   대기가 있을 때만 「· 대기 m」 을 붙여 카드마다 단추 폭이 달랐다). 숫자는 서버 GET /tasks 의 questions { total, open } 이나 GET /tasks/:id/questions 에서
const qNum = { display: 'inline-block', minWidth: '1ch', textAlign: 'left', fontVariantNumeric: 'tabular-nums', fontWeight: 700 };
// bare: 목록 칸처럼 앞에 글자가 없을 때 — 왼쪽 띄움 없이 (칸 머리와 맞춤)
export const QCount = ({ total = 0, open = 0, bare = false }) => (
  <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 4, marginLeft: bare ? 0 : 6, whiteSpace: 'nowrap' }}>
    <b style={{ ...qNum, color: '#4E5968' }}>{total}</b>
    <span style={{ fontWeight: 700, color: open > 0 ? S2.orange : '#B0B8C1' }}>· 대기 <b style={qNum}>{open}</b></span>
  </span>
);
export const STAGE_NAMES = ['과제 전반', '1 계획·명령수령', '2 임무분석', '3 방책수립', '4 방책분석', '5 방책비교', '6 방책승인', '7 명령완성'];

// 상단 바 제목 한 줄 (사용자 2026-11-12 「전체 메뉴 탑바에 메뉴명과 그 외 (제목 등)의 정리를 일관성있게」):
//   화면 이름 (여는 단추와 같은 말) | 타입 태그 · [번호] 과제명 — 과제가 없는 화면은 화면 이름 (+ 오른쪽 회색 sub) 만.
//   「교관 모드 · …」 「보병학교 · 학생장교 · …」 같은 작은 회색 윗줄은 없앴다 (모드는 앱으로 안다).
//   Frame 과 시안 화면 (답안 평가 · 학습자료 · 과제 출제 · 학생 단계 화면 — $after 로 넣는다) 이 같이 쓴다
export function FrameTitle({ title, task, sub, style }) {
  return (
    <div className="ft" style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, fontFamily: font, color: '#191F28', ...style }}>
      <span style={{ fontSize: 20, fontWeight: 700, whiteSpace: 'nowrap', flex: task ? 'none' : '0 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</span>
      {task && <span aria-hidden="true" style={{ width: 1, height: 20, background: '#D1D6DB', flex: 'none' }} />}
      {task && TYPE[task.type] && <span style={{ ...S2.tag(TYPE[task.type][1], TYPE[task.type][2]), flex: 'none' }}>{TYPE[task.type][0]}</span>}
      {task && <span style={{ fontSize: 16, fontWeight: 600, color: '#333D4B', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>{task.code ? `[${task.code}] ` : ''}{task.title}</span>}
      {!task && sub && <span style={{ fontSize: 14, color: '#6B7684', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>{sub}</span>}
    </div>
  );
}

// ── 점수 한 줄 (학생 평가 결과 · 교관 답안 평가 · 답안 목록이 같은 모양 — 사용자 2026-11-16 「학생 쪽 평가 결과에서 표시하듯이 교관 화면에도」):
//   큰 숫자 · 옆에 작은 등급 · 합격 / 불합격 표 (테두리만 색) · dim = 아직 확정 전 (회색)
export function ScoreLine({ total, grade, pass, size = 34, dim = false }) {
  if (total == null) return null;
  const g = String(grade || '').replace('(상한)', '');
  return (
    <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: Math.round(size / 4) }}>
      <b style={{ fontSize: size, lineHeight: 1, fontVariantNumeric: 'tabular-nums', color: dim ? '#8B95A1' : C.ink }}>{total}</b>
      {g && <span style={{ fontSize: Math.max(13, Math.round(size * 0.53)), fontWeight: 600, color: dim ? '#B0B8C1' : C.sub }}>{g}</span>}
      {/* 합격 · 불합격 꼬리표 없음 — 점수와 등급만 (사용자 2026-11-18 「합격 불합격 보여줄 필요있어?」 「불합격도 보여줄 필요가 있냐」 「그냥 점수지」) */}
    </span>
  );
}

// ── 크게 보기 (모든 화면 같은 모양 — 사용자 2026-11-16 「크게 보는 거는 전체적으로 통일성 있는 디자인」)
//   여는 단추 = 칸 오른쪽 위 회색 「크게 보기」 (BigButton) · 열린 창 = 화면 전체 (BigView): 위 줄 64px 에 제목 (FrameTitle) · 도구 · 「✕ 닫기」 — 화면 머리줄과 같은 모양
//   작은 칸은 보기만, 그리기 · 표시는 크게 연 창에서 (답안 평가 지도 · 학생 편집기와 같은 규칙)
export const BIG_BTN = { height: 40, padding: '0 14px', border: 'none', borderRadius: 10, background: '#F2F4F6', color: '#333D4B', fontSize: 14, fontWeight: 600, fontFamily: font, cursor: 'pointer', whiteSpace: 'nowrap', flex: 'none' };
// 지도 안 「크게」 단추 — 모든 지도 칸의 같은 자리 (왼쪽 위, 눈금자 안쪽) · 같은 모양 (사용자 2026-11-16 「크게 그리기도 지도 안으로, 크게도 지도 안으로 · 전체 다!!!」)
//   지도 칸 (position relative) 의 자식으로 둔다. 쓰는 곳: 3 ~ 6단계 지도 칸 (크게 · 그리기 / 크게 보기) · 평가 결과 · 학습자료 · 교관 답안 평가 · 학습자료 나란히 비교
export const MapBigButton = ({ onClick, label = '크게 보기' }) => <button type="button" onClick={onClick} className="map-big-btn" style={{ position: 'absolute', top: 30, left: 30, zIndex: 6, height: 40, padding: '0 14px', border: '1px solid #D1D6DB', borderRadius: 10, background: '#FFFFFF', color: '#191F28', fontSize: 14, fontWeight: 600, fontFamily: font, boxShadow: '0 1px 4px rgba(0,0,0,0.15)', cursor: 'pointer', whiteSpace: 'nowrap' }}>{label}</button>;
export const BigButton = ({ onClick, label = '크게 보기', style }) => <button type="button" onClick={onClick} style={{ ...BIG_BTN, ...style }}>{label}</button>;
export const BigClose = ({ onClick }) => (
  <button type="button" onClick={onClick} aria-label="크게 보기 닫기" style={{ height: 44, padding: '0 14px', borderRadius: 10, border: '1px solid #D1D6DB', background: '#FFFFFF', color: '#191F28', fontSize: 14, fontFamily: font, display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', flex: 'none' }}>
    <span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>✕</span>닫기
  </button>
);
// 「잘한 점: … 보완할 점: …」 로 쓴 글 (채점 코멘트 · 학습자료 해설) 을 두 줄로 — 이름표에 색 (교관 학습자료 카드와 같은 모양 · 학생 학습자료 화면이 쓴다).
//   그 모양이 아니면 글 그대로
export function NoteText({ text }) {
  const t = String(text || '').trim();
  const m = /^잘한\s*점\s*[:：]\s*([\s\S]*?)(?:\s*보완할\s*점\s*[:：]\s*([\s\S]*))?$/.exec(t);
  if (!m) return t;
  // 색 이름표 없이 줄만 나눈다 (고르는 항목처럼 보이지 않게 — 교관이 글로 쓴 것 그대로)
  return (
    <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {m[1].trim() && <span>잘한 점: {m[1].trim()}</span>}
      {m[2] && m[2].trim() && <span>보완할 점: {m[2].trim()}</span>}
    </span>
  );
}
export function BigView({ title, task, tools, onClose, children, z = 300 }) {
  return (
    <div role="dialog" aria-label={title} style={{ position: 'fixed', inset: 0, zIndex: z, background: C.bg, display: 'flex', flexDirection: 'column', fontFamily: font, color: C.ink }}>
      <header style={{ borderBottom: '1px solid #E5E8EB', height: 64, flex: 'none', boxSizing: 'border-box', padding: '0 24px', display: 'flex', alignItems: 'center', gap: 10, background: '#FFFFFF' }}>
        <FrameTitle title={title} task={task} />
        {tools}
        <BigClose onClick={onClose} />
      </header>
      <div style={{ flex: 1, minHeight: 0, display: 'flex', position: 'relative' }}>{children}</div>
    </div>
  );
}

// page frame: dark header (like the 단계 바 / 교관 화면 header) with a way back to the 첫 화면, then the body
//   menu: [[label, path]] buttons on the right of the header (current one highlighted)
// fill: 가로에서 두 단 흐름 (columns) 대신 두 칸 격자 — 카드가 화면 높이를 채운다 (교관 결과 공개 · 질문 답변 — 아래가 비었다)
export function Frame({ title, sub, task, menu, current, right, children, footer, fill = false, onClose }) {
  const nav = useNavigate();
  return (
    <div className="l2f" style={{ width: '100%', height: 'calc(100dvh / var(--z, 1))', margin: '0 auto', display: 'flex', flexDirection: 'column', background: C.bg, color: C.ink, fontFamily: font }}>
      <header style={{ borderBottom: '1px solid #E5E8EB', background: '#FFFFFF', color: '#191F28', padding: '0 24px', height: 64, boxSizing: 'border-box', flex: 'none', display: 'flex', alignItems: 'center', gap: 10 }}>
        {/* 나가기는 오른쪽 「✕ 닫기」 하나 — 단계 화면과 같은 자리 (모바일 검수 2026-10-30: 같은 자리가 로그아웃이라 잘못 눌렀다) */}
        {/* task 가 있으면 한 줄: 화면 제목 | 타입 태그 · [번호] 과제명 (사용자 2026-11-12 「메뉴 제목과 답안지명 위치 정리」 — 작은 회색 윗줄 + 제목 두 줄이었다) */}
        <FrameTitle title={title} task={task} sub={sub} />
        {/* 지금 화면의 단추는 그리지 않는다 — 제목이 이미 그 이름 (사용자 2026-11-16 「평가 결과 화면 상단에 평가 결과는 또 왜 있지?」) */}
        {(menu || []).filter(([l]) => l !== current).map(([l, to]) => (
          // 메뉴 단추도 상단 바의 다른 단추와 같은 크기 (S2.soft 44) — 지금 화면은 연한 파랑 (사용자 2026-11-12 「탑바 … 일관성있게」)
          <button key={l} type="button" aria-current={current === l ? 'page' : undefined} onClick={() => nav(to, { state: { sibling: true } })} style={S2.soft({ height: 44, flex: 'none', ...(current === l ? { background: '#E8F3FF', color: '#1B64DA', fontWeight: 700 } : null) })}>{l}</button>
        ))}
        {right}
        <button onClick={onClose || (() => nav(closeTarget()))} aria-label="닫기" style={{ height: 44, minWidth: 44, padding: '0 12px', boxSizing: 'border-box', borderRadius: 10, border: '1px solid #D1D6DB', background: 'transparent', color: '#191F28', fontSize: 14, fontFamily: font, display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', flex: 'none' }}><span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>✕</span>닫기</button>
      </header>
      <main className={fill ? 'l2g' : undefined} style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '16px 24px 24px', display: 'flex', flexDirection: 'column', gap: 12 }}>{children}</main>
      {footer && <footer style={{ height: 72, flex: 'none', boxSizing: 'border-box', padding: '0 24px', display: 'flex', alignItems: 'center', gap: 12, background: '#FFFFFF', borderTop: `1px solid ${C.line}` }}>{footer}</footer>}
    </div>
  );
}
// 불러오는 중 — 칸 안 (목록 · 카드 자리): 작은 원 + 글자 (app/shared.jsx Loading 은 화면 전체)
export const Loading = ({ text = '불러오는 중…' }) => (
  <div role="status" aria-live="polite" className="ld-box" style={{ fontFamily: font }}>
    <span className="ld-spin ld-sm" aria-hidden="true" />
    <span className="ld-text">{text}</span>
  </div>
);
export const Notice = ({ kind = 'info', children }) => {
  const [bg, fg, bd] = kind === 'error' ? [C.redBg, C.red, '#FEAFB4'] : kind === 'warn' ? [C.warnBg, '#C24700', '#FFBD51'] : kind === 'ok' ? ['#E8F3FF', C.greenD, '#90C2FF'] : ['#FFFFFF', C.sub, C.line];
  return <div role={kind === 'error' ? 'alert' : 'status'} style={{ flex: 'none', background: bg, color: fg, border: `1px solid ${bd}`, borderRadius: 12, padding: '10px 14px', fontSize: 13 }}>{children}</div>;
};
// two-state confirm button (tap once → "한 번 더 누르면 …" → tap again) — no window.confirm on tablets
// a button that asks first: tap → a small dialog (ask · [취소] [the button's label]) → onConfirm
// cancel · ok: 창 단추 글 (기본 「취소」 · 단추 글 그대로) — 「공개 취소」 처럼 단추 글에 「취소」 가 들어가면 두 단추가 헷갈렸다 (감사 2026-11-23 B6)
export function ConfirmButton({ children, ask, onConfirm, style, disabled, danger = true, cancel = '취소', ok, title }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" disabled={disabled} title={title} style={{ ...style, ...(disabled ? { cursor: 'not-allowed' } : {}) }} onClick={() => setOpen(true)}>{children}</button>
      {open && (
        <Dialog title={ask} onClose={() => setOpen(false)} actions={<>
          <button type="button" style={dlgBtn('ghost')} onClick={() => setOpen(false)}>{cancel}</button>
          <button type="button" autoFocus style={dlgBtn(danger ? 'danger' : 'primary')} onClick={() => { setOpen(false); onConfirm(); }}>{ok || children}</button>
        </>} />
      )}
    </>
  );
}

// 평가 영역 이름표 — 「1 계획·명령수령10」 처럼 번호 · 이름 · 배점이 글자로만 붙어 나오던 곳을 한 모양으로
//   (사용자 2026-11-17 「이런데에 디자인 들어가야 하고」): [1단계] 계획·명령수령 [배점 10] — 학생 평가 결과의 단계 이름표와 같은 회색 칩
export function AreaLabel({ name, w, strong }) {
  const m = String(name || '').match(/^(\d+)\s+(.*)$/);
  const chipS = { flex: 'none', padding: '1px 8px', borderRadius: 6, background: '#F2F4F6', color: '#4E5968', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap' };
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
      {m && <span style={chipS}>{m[1]}단계</span>}
      <span style={{ fontSize: 14, fontWeight: strong ? 700 : 600, color: '#191F28', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m ? m[2] : name}</span>
      {w != null && <span style={{ flex: 'none', fontSize: 12, color: '#6B7684', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>배점 {w}</span>}
    </span>
  );
}

// 켜고 끄기 (단추 규칙 ②): 회색 단추 + 확인란 — 「보임 · 숨김」 글이나 파랑 채움으로 상태를 나타내지 않는다 (화면 검수 2026-11-18)
export const CheckBtn = ({ on, onClick, children, disabled, style }) => (
  <button type="button" role="checkbox" aria-checked={!!on} disabled={disabled} onClick={onClick}
    style={S2.soft({ height: 40, padding: '0 14px', fontSize: 14, display: 'inline-flex', alignItems: 'center', gap: 8, ...style })}>
    <span aria-hidden="true" style={{ width: 18, height: 18, boxSizing: 'border-box', borderRadius: 5, border: `2px solid ${on ? '#3182F6' : '#B0B8C1'}`, background: on ? '#3182F6' : '#FFFFFF', color: '#FFFFFF', fontSize: 12, lineHeight: '14px', textAlign: 'center', fontWeight: 700, flex: 'none' }}>{on ? '✓' : ''}</span>
    {children}
  </button>
);
