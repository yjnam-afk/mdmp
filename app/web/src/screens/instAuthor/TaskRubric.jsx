import { ask } from '../../pages/Dialog.jsx';
import { useEffect, useState } from 'react';
import { api } from '../../data/api.js';
import { RubricMatrix, RubricEditor } from '../../pages/inst/Rubric.jsx';

// 채점 기준 단계의 루브릭 (교관 2026-11-01 「매트릭스처럼 · 따로 열고 수정하고 닫아야 · 설정에서」): 과제 루브릭을 표로 보여 주기만 —
// 「다른 루브릭 고르기」 (교관 메인 › 루브릭 관리의 템플릿을 이 과제에 복사) · 「이 과제만 고치기」 (편집 창 → 저장 / 취소)
// locked = 바꿀 수 없는 까닭 (결과 공개 · 채점 시작 — F1 2026-11-20) — 있으면 「다른 루브릭 고르기」 · 「이 과제만 고치기」 대신 그 글
export function TaskRubric({ t, rub, save, locked = '' }) {
  const [tpls, setTpls] = useState(null);
  const [pick, setPick] = useState(false);
  const [edit, setEdit] = useState(false);
  useEffect(() => { api.get('/rubrics').then(setTpls).catch(() => setTpls([])); }, []);
  const mine = (tpls || []).filter((x) => x.type === t.type);
  const src = rub.from ? `${rub.from.name}${rub.from.edited ? ' · 이 과제에서 고침' : ''}` : '기본 루브릭';
  const choose = async (x) => { if (!(await ask(`「${x.name}」 루브릭으로 바꿀까요?\n이 과제에서 고친 내용은 사라집니다.`, { ok: '바꾸기' }))) return; await save({ ...x.rubric, from: { id: x.id, name: x.name } }); setPick(false); };
  const sb = { height: 44, padding: '0 14px', borderRadius: 10, border: '1px solid #D1D6DB', background: '#FFFFFF', color: '#191F28', fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' };
  return (
    <section aria-label="평가 루브릭" style={{ background: '#FFFFFF', border: '1px solid #E5E8EB', borderRadius: 16, padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 12, breakInside: 'avoid' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0, fontSize: 16, flex: 1, minWidth: 200 }}>평가 루브릭 <span style={{ fontSize: 13, fontWeight: 500, color: '#4E5968' }}>· {src}</span></h2>
        {locked ? <span role="note" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 10, background: '#F2F4F6', fontSize: 14, color: '#333D4B' }}><b>읽기 전용</b>{locked}</span> : <>
        <button type="button" aria-expanded={pick} onClick={() => setPick(!pick)} style={{ ...sb, ...(pick ? { border: '2px solid #3182F6', background: '#E8F3FF' } : {}) }}>다른 루브릭 고르기</button>
        <button type="button" onClick={() => setEdit(true)} style={{ ...sb, border: 'none', background: '#3182F6', color: '#FFFFFF' }}>이 과제만 고치기</button></>}
      </div>
      {pick && !locked && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', padding: '8px 10px', borderRadius: 10, background: '#F2F4F6' }}>
          <span style={{ fontSize: 13, color: '#4E5968' }}>루브릭 관리의 {t.type === 'def' ? '방어' : '공격'} 루브릭:</span>
          {tpls === null ? <span style={{ fontSize: 13 }}>불러오는 중…</span> : mine.map((x) => <button key={x.id} type="button" onClick={() => choose(x)} aria-pressed={rub.from?.id === x.id && !rub.from?.edited} style={{ ...sb, ...(rub.from?.id === x.id ? { border: '2px solid #3182F6' } : {}) }}>{x.name}</button>)}
          <a href="/i/settings/rubrics" style={{ fontSize: 13, color: '#1957C2', marginLeft: 'auto' }}>설정 › 루브릭 ›</a>
        </div>
      )}
      <RubricMatrix rubric={rub} type={t.type} />
      {edit && !locked && <RubricEditor type={t.type} title="루브릭 고치기 · 이 과제만" sub={`과제 출제 · [${t.code}] ${t.title}`} rubric={rub} onClose={() => setEdit(false)}
        onSave={async (r) => { await save({ ...r, ...(rub.from ? { from: { ...rub.from, edited: true } } : {}) }); setEdit(false); }} />}
    </section>
  );
}
