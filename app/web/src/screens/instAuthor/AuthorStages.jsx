// 과제 출제 단계 바 (사용자 2026-11-13 「과제 출제의 단계를 다시 한번 고민 · 총 2단계 · 각각 세부단계 · 한 단계로 보이게」 → 「위 단계 바 하나」):
//   ① 문제 만들기 (과제 · 문제지 · 채점 기준)  ›  ② 모범답안 (1~7단계 · 작성 n/m)  ›  배포 (확인 후 최종 배포)
//   출제 화면 (InstAuthor) 과 모범답안 화면 (/k/… — app/StudentPage keyMode) 이 같은 바를 머리줄 아래에 둔다. 모범답안에서는 이 바 아래에
//   1~7단계 바가 이어진다. 지금 있는 묶음만 진하게 · 세부 단계는 지금 단계만 노란 번호 (학생 단계 바와 같은 모양)
import { Dialog, dlgBtn } from '../../pages/Dialog.jsx';
import { appUrl } from '../../role.js';

export const PROB_STEPS = ['과제', '문제지', '채점 기준'];
const circle = (on, done) => ({ width: 22, height: 22, borderRadius: '50%', fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: 'none', boxSizing: 'border-box',
  background: on ? '#3182F6' : done ? '#B0B8C1' : 'transparent', color: on || done ? '#FFFFFF' : '#6B7684', border: on || done ? 'none' : '1.5px solid #D1D6DB' }); // 주황 · 파랑 원 → 진한 원 · 회색 원 (화면 검수 2026-11-18)
// 단계 바 57 → 49px (사용자 2026-12-03 「상단 탭 영역들의 높이가 너무 높아서 콘텐츠 영역이 너무 좁더라」): 묶음 위아래 여백 4 → 2 · 세부 단계 단추 40 → 36 · 큰 단추 48 → 40
const group = (on) => ({ display: 'flex', alignItems: 'center', gap: 4, minWidth: 0, padding: '2px 6px', borderRadius: 12, background: on ? '#F2F4F6' : 'transparent' }); // 연파랑 띠 → 회색
const btn = { height: 36, padding: '0 10px', border: 'none', background: 'transparent', borderRadius: 10, display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 14, fontFamily: 'inherit', color: '#191F28', cursor: 'pointer', whiteSpace: 'nowrap' };
const sep = <span aria-hidden="true" style={{ color: '#B0B8C1', fontSize: 16, flex: 'none' }}>›</span>;

// at: 'prob' (① 문제 만들기 — probStep 0~2) · 'key' (② 모범답안) · 'pub' (배포)
// taskId · probStep · onProb(i) (출제 화면 안에서 세부 단계 고르기 — 없으면 출제 화면으로 이동) · onKey() (모범답안 열기 — 없으면 이동) · onPub()
// probDone (① 의 필수 항목이 다 됨) · keyHave / keyReq (모범답안 작성 칸)
// keySteps (모범답안 화면): [{ n, name, on, done, go }] — 「② 모범답안」 칸 안의 1~7단계
export function AuthorStages({ at, taskId, probStep = 0, onProb, onKey, onPub, probDone = false, keyHave = 0, keyReq = 0, keySteps = null }) {
  const toAuthor = (step) => window.location.assign(appUrl(`/i/${taskId}/Author?step=${step}`));
  const keyDone = keyReq > 0 && keyHave >= keyReq;
  const keyBar = at === 'key' && !!keySteps; // 모범답안 화면의 바 — ① · 배포는 접고 1~7단계에 폭을 준다
  return (
    <nav aria-label="출제 단계" className="ia-steps" style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 6, padding: '4px 8px', background: '#FFFFFF', borderTop: '1px solid #E5E8EB', borderBottom: at === 'key' ? '1px solid #E5E8EB' : 'none', overflowX: 'auto' }}>
      {keyBar ? (
        // 모범답안 화면: ① 은 한 칸으로 접는다 (세부 단계 셋은 출제 화면에서) — 1~7단계가 쓸 폭 (사용자 2026-11-15 「모범답안 단계를 다 꾸겨넣으니까 모자라다」:
        //   세로 태블릿에서 ① 세부 단계 · 배포 글자가 폭을 먹어 7단계가 한 칸 40px 남짓이었다). 세로에서는 이름도 숨겨 번호만 (.ia-k-name — styles.css)
        <button type="button" title="문제 만들기" aria-label="1 문제 만들기" onClick={() => toAuthor(1)} style={{ ...btn, height: 40, padding: '0 8px', flex: 'none', fontWeight: 700 }}>
          <span style={circle(false, probDone)}>1</span><span className="ia-k-name">문제 만들기</span>
        </button>
      ) : (
      <div style={{ ...group(at === 'prob'), flex: at === 'prob' ? '3 1 0' : '0 1 auto' }}>
        <span style={{ ...circle(false, probDone && at !== 'prob'), ...(at === 'prob' ? { background: '#191F28', color: '#FFFFFF', border: 'none' } : {}) }}>1</span>
        <b style={{ fontSize: 14, whiteSpace: 'nowrap', marginRight: 2 }}>문제 만들기</b>
        {PROB_STEPS.map((n, i) => {
          const on = at === 'prob' && probStep === i;
          return (
            <button key={n} type="button" aria-current={on ? 'step' : undefined} onClick={() => (onProb ? onProb(i) : toAuthor(i + 1))} style={{ ...btn, flex: at === 'prob' ? 1 : 'none', justifyContent: 'center', fontWeight: on ? 700 : 500, background: on ? '#FFFFFF' : 'transparent', boxShadow: on ? '0 0 0 1px #C9E2FF' : 'none' }}>
              {at === 'prob' && <span style={circle(on, i < probStep)}>{i + 1}</span>}{n}
            </button>
          );
        })}
      </div>
      )}
      {sep}
      {keyBar ? (
        // 모범답안 화면: 「② 모범답안」 칸 안에 1~7단계 (지금 단계 노란 번호 · 다 쓴 단계 파란 번호) — 단계 바 한 줄
        <div style={{ ...group(true), gap: 2 /* 한 줄일 때 일곱 단계가 폭에 들어가게 4 → 2 (2026-12-03) */, flex: '1 1 0', overflowX: 'auto', scrollbarWidth: 'none' }}>
          <span style={{ ...circle(false, false), background: '#191F28', color: '#FFFFFF', border: 'none' }}>2</span>
          <b className="ia-k-name" style={{ fontSize: 14, whiteSpace: 'nowrap', marginRight: 2 }}>모범답안</b>
          {keySteps.map((k) => (
            // 이름은 한 줄 · 번호 위 · 이름 아래 (두 줄을 허용했더니 「계획·명령수령」 「명령완성·하달」 만 꺾여 높이가 들쭉날쭉 — 사용자 2026-11-18) · 모자라면 줄을 옆으로 밀기
            // 가로 화면은 번호 · 이름 한 줄 36px (styles.css .ia-k-step — 사용자 2026-12-03 「상단 탭 영역들의 높이가 너무 높아서」) · 세로는 아래 두 줄 그대로
            <button key={k.n} type="button" className="ia-k-step" aria-current={k.on ? 'step' : undefined} title={k.name} onClick={k.go} style={{ ...btn, height: 52, padding: '2px 6px', flexDirection: 'column', gap: 2, justifyContent: 'center', fontSize: 12, lineHeight: 1.2, whiteSpace: 'nowrap', flex: '1 0 auto', textAlign: 'center', fontWeight: k.on ? 700 : 500, background: k.on ? '#FFFFFF' : 'transparent', boxShadow: k.on ? '0 0 0 1px #C9E2FF' : 'none' }}>
              <span style={circle(k.on, k.done)}>{k.n}</span><span>{k.name}</span>
            </button>
          ))}
        </div>
      ) : (
        <button type="button" aria-current={at === 'key' ? 'step' : undefined} onClick={() => (onKey ? onKey() : null)} style={{ ...btn, ...group(at === 'key'), height: 40, padding: '0 12px', flex: at === 'key' ? '3 1 0' : '0 1 auto', fontWeight: 700 }}>
          <span style={{ ...circle(false, keyDone && at !== 'key'), ...(at === 'key' ? { background: '#191F28', color: '#FFFFFF', border: 'none' } : {}) }}>2</span>
          모범답안
          {keyReq > 0 && <span style={{ fontSize: 13, fontWeight: 600, color: keyDone ? '#6B7684' : '#E45600', fontVariantNumeric: 'tabular-nums' }}>{keyHave}/{keyReq}</span>}
        </button>
      )}
      {sep}
      <button type="button" aria-current={at === 'pub' ? 'step' : undefined} title="배포" aria-label="배포" onClick={() => (onPub ? onPub() : toAuthor(4))} style={{ ...btn, ...group(at === 'pub'), height: 40, padding: '0 14px', flex: 'none', fontWeight: 700 }}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={at === 'pub' ? '#191F28' : '#6B7684'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5 9-10" /></svg>
        <span className={keyBar ? 'ia-k-name' : undefined}>배포</span>
      </button>
    </nav>
  );
}

// 「① 문제 만들기」 를 마치고 「다음」 — 2단계로 갈지 묻는다 (사용자 「완료되면 2단계로 진행할까요? 하고 예 하면 모범답안 작성인 2단계로 이동」)
export function NextStageAsk({ missing = 0, names = [], onYes, onNo }) {
  return (
    <Dialog title="2단계 모범답안 작성으로 진행할까요?" label="2단계로 진행" onClose={onNo} actions={<>
      <button type="button" onClick={onNo} style={dlgBtn('ghost')}>아니요</button>
      <button type="button" autoFocus onClick={onYes} style={dlgBtn('primary')}>예</button>
    </>}>
      {missing > 0 ? <>
        <span style={{ color: '#E45600' }}>미입력 {missing}개는 배포 전에 채워야 합니다.</span>
        {/* 미입력 항목 = 태그 (한 줄씩 쌓으면 창이 길어졌다 — 사용자 2026-11-17 「태그 형태로 넣으면 작아지겠지」) */}
        {names.length > 0 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {names.map((n) => <span key={n} style={{ padding: '4px 10px', borderRadius: 8, background: '#FFF3E0', color: '#C24700', fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap' }}>{n}</span>)}
        </div>}
      </> : null}
    </Dialog>
  );
}
