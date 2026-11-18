// 과제 카드 · 목록 공용 부품 — 교관 첫 화면 (pages/inst/Home.jsx) · 학생 첫 화면 (pages/student/Home.jsx) 이 같이 쓴다
//   (교관 코드는 학생 앱 묶음에 들어가지 않게 여기 따로 둔다)
import { mdhm, thisYear } from '../data/api.js';
import { S2, TYPE, font } from './ui.jsx';

// 날짜: 올해면 MM-DD HH:mm · 다른 해면 YYYY-MM-DD (지난 과제 2년 치가 올해 날짜처럼 보였다)
export const ymd = (iso) => new Date(iso).toLocaleDateString('sv-SE'); // YYYY-MM-DD (현지 시각)
export const dateOf = (iso) => (!iso ? '' : thisYear(iso) ? mdhm(iso) : ymd(iso));
const md = (iso) => (!iso ? '' : thisYear(iso) ? mdhm(iso).slice(0, 5) : ymd(iso));
// 기간: 같은 날이면 날짜 하나
export const span = (a, b) => (!a && !b ? '—' : a && b && ymd(a) === ymd(b) ? md(a) : `${md(a) || '—'} ~ ${md(b) || '—'}`);

// 상태 글자 (크게) + 날짜 (작게, 아래) — 카드 · 목록 같은 모양. s = [글자, 색, 풀이 (title), 작은 날짜]
export function StateLabel({ s, size = 15, align = 'right' }) {
  const [txt, col, tip, small, urgent] = s; // urgent = 마감 하루 안 — 색 대신 작은 글자를 굵게 · 진하게
  return (
    <span title={tip || undefined} style={{ display: 'flex', flexDirection: 'column', alignItems: align === 'right' ? 'flex-end' : 'flex-start', gap: 1, flex: 'none', minWidth: 0 }}>
      <b style={{ fontSize: size, fontWeight: 700, color: col, whiteSpace: 'nowrap' }}>{txt}</b>
      {small && <span style={{ fontSize: 12, color: urgent ? S2.ink : S2.sub, fontWeight: urgent ? 700 : 400, whiteSpace: 'nowrap' }}>{small}</span>}
    </span>
  );
}

// 카드 제목 줄: 타입 = 네모 태그 · 제목 · 상태 = 오른쪽 색 글자 (사용자 2026-11-11 「방어와 진행중 태그가 동일해서 헷갈려」 — 둘 다 둥근 알약이었다)
export function TitleRow({ t, right }) {
  const [tl, tbg, tfg] = TYPE[t.type] || TYPE.atk;
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
      <span style={{ ...S2.tag(tbg, tfg), flex: 'none' }}>{tl}</span>
      {/* 과제명은 두 줄까지 (한 줄에서 잘렸다 — 사용자 2026-11-17 「짤리는거 해결을 하고픈데 · 2줄로 할까?」) · 카드 높이가 같게 늘 두 줄 자리 · 과제명은 40자까지 (출제 화면) */}
      <h2 title={`[${t.code}] ${t.title}`} style={{ margin: 0, fontSize: 18, fontWeight: 700, lineHeight: 1.35, flex: 1, minWidth: 0, minHeight: '2.7em', overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', wordBreak: 'keep-all', overflowWrap: 'anywhere' }}>[{t.code}] {t.title}</h2>
      {right}
    </div>
  );
}

// 카드의 보조 단추 — 작은 회색 채움: 단추로 보이되 주 단추 (연한 파랑) 보다 약하게 (사용자 「버튼처럼 안보이네」 — 글자 링크였다)
export const linkBtn = { height: 36, padding: '0 12px', border: 'none', borderRadius: 10, background: '#F2F4F6', color: '#333D4B', fontSize: 14, fontWeight: 600, fontFamily: font, cursor: 'pointer', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center' };

// 보조 수치: 이름표는 회색 · 숫자는 진하고 굵게 (사용자 「이거 다시 이렇게 되었네..」 — 회색 한 줄로 낮췄더니 다시 안 읽혔다)
export const fig = (k, v, color) => <span key={k} style={{ whiteSpace: 'nowrap' }}>{k} <b style={{ fontSize: 15, fontWeight: 700, color: color || S2.ink }}>{v}</b></span>;

// 카드 가운데 줄: 큰 글자 (눈이 먼저 갈 곳 하나) + 작은 수치 줄 · 오른쪽 주 단추. hero = [큰 숫자 | null, 글자, 색]
export function HeroRow({ hero, caption, action }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16, minHeight: 56 }}>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          {hero[0] != null && <b style={{ fontSize: 34, fontWeight: 700, lineHeight: 1, color: hero[2], letterSpacing: '-0.02em' }}>{hero[0]}</b>}
          <span style={{ fontSize: 17, fontWeight: 700, color: hero[0] == null ? hero[2] : S2.ink }}>{hero[1]}</span>
        </div>
        <span style={{ fontSize: 13, color: S2.sub, display: 'flex', gap: '2px 14px', flexWrap: 'wrap', alignItems: 'baseline' }}>{caption}</span>
      </div>
      {action}
    </div>
  );
}

// 페이지 번호: 1 · 마지막 · 현재 ±2 · 사이는 「…」 (과제 1000개 = 50쪽이어도 단추 여덟 개 안팎)
export function Pager({ page, pages, onPage }) {
  if (pages <= 1) return null;
  const nums = [...new Set([0, pages - 1, page - 2, page - 1, page, page + 1, page + 2])].filter((i) => i >= 0 && i < pages).sort((a, b) => a - b);
  const btn = (i, label, dis, on) => <button key={label + i} type="button" disabled={dis} aria-pressed={!!on} onClick={() => onPage(i)} style={S2.pill(!!on, { height: 36, minWidth: 36, padding: '0 10px', fontSize: 14, justifyContent: 'center', opacity: dis ? 0.4 : 1 })}>{label}</button>;
  const out = [btn(page - 1, '‹', page === 0)];
  nums.forEach((i, k) => { if (k && i - nums[k - 1] > 1) out.push(<span key={'gap' + i} style={{ color: S2.sub, padding: '0 2px' }}>…</span>); out.push(btn(i, String(i + 1), false, i === page)); });
  out.push(btn(page + 1, '›', page >= pages - 1));
  return <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 6 }}>{out}</div>;
}

// 카드 제목 줄 오른쪽 = 상태 글자 + 그 아래 단계 선 (오른쪽 끝에 맞춤) — 단계 선을 상태 글자 왼쪽에 두면 글자 길이에 따라 카드마다 움직이고 (사용자 2026-11-18 「왔다리 갔다리」),
//   상태 칸을 고정 폭으로 하면 제목 자리가 좁아졌다 (「제목 영역이 좁아졌잖아」)
export const CardState = ({ s, i, names }) => <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, flex: 'none' }}><StateLabel s={s} /><StageDots i={i} names={names} /></span>;
// 작은 단계 표시 (교관 · 학생 같은 모양): 지난 단계 = 연한 파랑 · 지금 단계 = 파랑 · 남은 단계 = 회색
export function StageDots({ i, names }) {
  return (
    <span title={names.map((n, j) => (j === i ? `[${n}]` : n)).join(' › ')} aria-label={`단계 ${i + 1}/${names.length} ${names[i] || ''}`} style={{ display: 'inline-flex', gap: 3, flex: 'none' }}>
      {names.map((n, j) => <i key={n} style={{ width: 10, height: 4, borderRadius: 2, background: j < i ? '#90C2FF' : j === i ? S2.blue : '#E5E8EB' }} />)}
    </span>
  );
}

// 남은 날 (달력 기준): 오늘 = 0 · 내일 = 1 — 시간으로 올림하면 오늘 저녁 마감이 「D-1」 로 보였다 (2026-11-12)
export const daysLeft = (iso) => { const d = new Date(iso), n = new Date(); return Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 86400000); };
