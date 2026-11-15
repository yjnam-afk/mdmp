// 과제 출제 단계 바 (사용자 2026-11-13 「과제 출제의 단계를 다시 한번 고민 · 총 2단계 · 각각 세부단계 · 한 단계로 보이게」 → 「위 단계 바 하나」):
//   ① 문제 만들기 (과제 · 문제지 · 채점 기준)  ›  ② 모범답안 (1~7단계 · 작성 n/m)  ›  배포 (확인 후 최종 배포)
//   출제 화면 (InstAuthor) 과 모범답안 화면 (/k/… — app/StudentPage keyMode) 이 같은 바를 머리줄 아래에 둔다. 모범답안에서는 이 바 아래에
//   1~7단계 바가 이어진다. 지금 있는 묶음만 진하게 · 세부 단계는 지금 단계만 노란 번호 (학생 단계 바와 같은 모양)
import { appUrl } from '../../role.js';

export const PROB_STEPS = ['과제', '문제지', '채점 기준'];
const circle = (on, done) => ({ width: 22, height: 22, borderRadius: '50%', fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: 'none', boxSizing: 'border-box',
  background: on ? '#FFBD51' : done ? '#3182F6' : 'transparent', color: on ? '#191F28' : done ? '#FFFFFF' : '#6B7684', border: on || done ? 'none' : '1.5px solid #D1D6DB' });
const group = (on) => ({ display: 'flex', alignItems: 'center', gap: 4, minWidth: 0, padding: '4px 6px', borderRadius: 12, background: on ? '#E8F3FF' : 'transparent' });
const btn = { height: 40, padding: '0 10px', border: 'none', background: 'transparent', borderRadius: 10, display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 14, fontFamily: 'inherit', color: '#191F28', cursor: 'pointer', whiteSpace: 'nowrap' };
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
        <button type="button" title="문제 만들기 (과제 · 문제지 · 채점 기준)" aria-label="1 문제 만들기 — 출제 화면으로" onClick={() => toAuthor(1)} style={{ ...btn, height: 48, padding: '0 8px', flex: 'none', fontWeight: 700 }}>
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
        <div style={{ ...group(true), flex: '1 1 0' }}>
          <span style={{ ...circle(false, false), background: '#191F28', color: '#FFFFFF', border: 'none' }}>2</span>
          <b className="ia-k-name" style={{ fontSize: 14, whiteSpace: 'nowrap', marginRight: 2 }}>모범답안</b>
          {keySteps.map((k) => (
            // 이름은 두 줄까지 (좁으면 「계획·명령수령」 이 「계…」 로 잘렸다) · 번호 위 · 이름 아래 (학생 단계 바와 같은 모양)
            <button key={k.n} type="button" aria-current={k.on ? 'step' : undefined} title={k.name} onClick={k.go} style={{ ...btn, height: 52, flex: 1, minWidth: 0, padding: '2px 4px', flexDirection: 'column', gap: 2, justifyContent: 'center', fontSize: 12, lineHeight: 1.2, whiteSpace: 'normal', wordBreak: 'keep-all', textAlign: 'center', fontWeight: k.on ? 700 : 500, background: k.on ? '#FFFFFF' : 'transparent', boxShadow: k.on ? '0 0 0 1px #C9E2FF' : 'none' }}>
              <span style={circle(k.on, k.done)}>{k.n}</span><span>{k.name}</span>
            </button>
          ))}
        </div>
      ) : (
        <button type="button" aria-current={at === 'key' ? 'step' : undefined} onClick={() => (onKey ? onKey() : null)} style={{ ...btn, ...group(at === 'key'), height: 48, padding: '0 12px', flex: at === 'key' ? '3 1 0' : '0 1 auto', fontWeight: 700 }}>
          <span style={{ ...circle(false, keyDone && at !== 'key'), ...(at === 'key' ? { background: '#191F28', color: '#FFFFFF', border: 'none' } : {}) }}>2</span>
          모범답안
          {keyReq > 0 && <span style={{ fontSize: 13, fontWeight: 600, color: keyDone ? '#6B7684' : '#E45600', fontVariantNumeric: 'tabular-nums' }}>{keyHave}/{keyReq}</span>}
        </button>
      )}
      {sep}
      <button type="button" aria-current={at === 'pub' ? 'step' : undefined} title="배포" aria-label="배포" onClick={() => (onPub ? onPub() : toAuthor(4))} style={{ ...btn, ...group(at === 'pub'), height: 48, padding: '0 14px', flex: 'none', fontWeight: 700 }}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={at === 'pub' ? '#191F28' : '#6B7684'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5 9-10" /></svg>
        <span className={keyBar ? 'ia-k-name' : undefined}>배포</span>
      </button>
    </nav>
  );
}

// 「① 문제 만들기」 를 마치고 「다음」 — 2단계로 갈지 묻는다 (사용자 「완료되면 2단계로 진행할까요? 하고 예 하면 모범답안 작성인 2단계로 이동」)
export function NextStageAsk({ missing = 0, onYes, onNo }) {
  const b = { height: 48, padding: '0 18px', borderRadius: 10, fontSize: 15, fontFamily: 'inherit', cursor: 'pointer' };
  return (
    <div role="dialog" aria-modal="true" aria-label="2단계로 진행" onClick={onNo} style={{ position: 'fixed', inset: 0, zIndex: 90, background: 'rgba(25,31,40,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: 'min(440px, 100%)', boxSizing: 'border-box', background: '#FFFFFF', color: '#191F28', borderRadius: 14, padding: '22px 22px 16px', display: 'flex', flexDirection: 'column', gap: 12, boxShadow: '0 12px 32px rgba(0,0,0,0.3)' }}>
        <span style={{ fontSize: 18, fontWeight: 700 }}>2단계로 진행할까요?</span>
        <span style={{ fontSize: 15, lineHeight: 1.6, color: '#333D4B' }}>
          문제 만들기 (과제 · 문제지 · 채점 기준) 를 마쳤습니다.<br />이어서 <b>모범답안</b>을 작성합니다.
          {missing > 0 && <><br /><span style={{ color: '#E45600' }}>문제 만들기에 미입력 {missing}개가 남아 있습니다. 배포 전에 채워야 합니다.</span></>}
        </span>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 4 }}>
          <button type="button" onClick={onNo} style={{ ...b, border: '1px solid #D1D6DB', background: '#FFFFFF', color: '#191F28' }}>아니요</button>
          <button type="button" autoFocus onClick={onYes} style={{ ...b, border: 'none', background: '#3182F6', color: '#FFFFFF', fontWeight: 700 }}>예</button>
        </div>
      </div>
    </div>
  );
}
