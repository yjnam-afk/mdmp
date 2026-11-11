// 과제 출제 › 작전명령 문서 — two of them, same oplan-bundle/1 form (작전명령 기본문 · 부록 · 투명도):
//   mode 'hq'  상급부대 계획 · 명령 (문제지): PUT/DELETE/GET /tasks/:id/hq · 학생 공개 투명도 → PUT /tasks/:id/hq/show
//   mode 'key' 답안지 (평가용 · 학생 비공개): PUT/DELETE/GET /tasks/:id/key
//   문서 가져오기 (작전계획 JSON) · 직접 작성 (작전명령서 편집기가 바로 아래에 열림 · 자동 저장) · 작전명령서 보기 · 빼기
import { lazy, Suspense, useState } from 'react';
import { api } from '../../data/api.js';
import { C, mono, btn, smallBtn, Notice, ConfirmButton } from '../ui.jsx';

const OrderDoc = lazy(() => import('../OrderDoc.jsx'));
const OpordHost = lazy(() => import('../../opord/OpordHost.jsx'));
const MODE = {
  hq: { label: '상급부대 계획 · 명령', path: 'hq', kind: 'higher', empty: '작전계획 도구에서 내보낸 파일을 가져오거나 직접 작성합니다', editTitle: '상급부대 작전명령 작성' },
  key: { label: '답안지 · 평가용 (학생 비공개)', path: 'key', kind: 'own', empty: '교관 모범 작전명령 — 학생 답안 평가에 씁니다', editTitle: '답안지 작성 · 모범 작전명령' }
};

// editorInline: the editor opens right under the buttons (long pages) · false: as a full-screen sheet (fixed screens)
// label / sheets: false when the screen shows its own title / 학생 공개 투명도 chips · write: false — import only (no 작전명령서
// 편집기) · emptyText: the line shown before a document is in
export default function HqImport({ task, readOnly, onTask, mode = 'hq', editorInline = true, label = true, sheets = true, write: canWrite = true, emptyText }) {
  const M = MODE[mode];
  const meta0 = mode === 'hq' ? task.hq : task.key;
  // a 투명도 drawn without an order (hasOrder false): no document yet — keep offering the import
  const meta = meta0 && meta0.hasOrder === false ? null : meta0;
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [doc, setDoc] = useState(null);   // bundle shown in the 작전명령서 viewer
  const [edit, setEdit] = useState(null); // { bundle } open in the editor
  const run = async (fn) => { setBusy(true); setErr(''); try { onTask(await fn()); } catch (e) { setErr(e.message); } finally { setBusy(false); } };
  const put = (bundle, name) => api.put(`/tasks/${task.id}/${M.path}`, { bundle, name });
  const load = async () => (await api.get(`/tasks/${task.id}/${M.path}`)).bundle;
  const pick = (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    run(async () => {
      let bundle;
      try { bundle = JSON.parse(await f.text()); } catch { throw new Error('JSON 파일을 읽지 못했습니다'); }
      return put(bundle, f.name);
    });
  };
  const toggle = (id) => run(() => api.put(`/tasks/${task.id}/hq/show`, { layers: meta.show.includes(id) ? meta.show.filter((x) => x !== id) : [...meta.show, id] }));
  const view = async () => {
    setErr('');
    try {
      const b = await load();
      if (mode !== 'hq') { setDoc(b); return; }
      // as students see it: only the shown sheets
      const on = new Set(meta.show);
      setDoc({ ...b, drawing: { ...b.drawing, layers: b.drawing.layers.filter((l) => on.has(l.id)), shapes: b.drawing.shapes.filter((s) => on.has(s.layer)) } });
    } catch (e) { setErr(e.message); }
  };
  const openEditor = async () => {
    setErr('');
    try { setEdit({ bundle: meta ? await load() : null }); } catch (e) { setErr(e.message); }
  };
  // editor autosave: each save replaces the stored document (the server keeps 학생 공개 투명도 choices)
  const saveFromEditor = async (bundle) => { const t = await put(bundle, meta?.name || (mode === 'hq' ? '직접 작성 · 상급부대 작전명령' : '직접 작성 · 답안지')); onTask(t); };

  const file = (
    <label style={{ ...btn(!meta), display: 'inline-flex', alignItems: 'center', cursor: readOnly || busy ? 'default' : 'pointer', opacity: readOnly ? 0.5 : 1 }}>
      {busy ? '읽는 중…' : meta ? '다른 파일로 바꾸기' : '문서 가져오기'}
      <input type="file" accept=".json,application/json" disabled={readOnly || busy} onChange={pick} style={{ display: 'none' }} />
    </label>
  );
  const write = <button style={btn(!!edit)} aria-pressed={!!edit} disabled={busy} onClick={() => (edit ? setEdit(null) : openEditor())}>{edit ? '편집기 닫기' : readOnly ? '작전명령서 열기' : meta ? '편집기에서 고치기' : '직접 작성'}</button>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {label && <span style={{ fontSize: 13, fontWeight: 600 }}>{M.label}</span>}
      {!meta ? (
        <div style={{ border: `1.5px dashed ${C.input}`, borderRadius: 12, padding: 16, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ flex: 1, minWidth: 200, fontSize: 13, color: C.sub }}>{emptyText || M.empty}</span>
          {!readOnly && canWrite && write}
          {file}
        </div>
      ) : (
        <div style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ fontSize: 15, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{meta.name}</span>
              <span style={{ fontSize: 12, color: C.sub, fontFamily: mono }}>{(meta.updatedAt || meta.exportedAt || '').slice(0, 16).replace('T', ' ')} · 투명도 {meta.layers.length}장</span>
            </span>
            <button style={btn(true)} onClick={view}>원문 보기</button>
            {canWrite && write}
            {!readOnly && file}
            {!readOnly && <ConfirmButton style={btn(false, { color: C.red })} disabled={busy} ask={mode === 'hq' ? '작전명령 문서와 투명도를 뺄까요?' : '답안지 문서를 뺄까요?'} onConfirm={() => run(() => api.delete(`/tasks/${task.id}/${M.path}`))}>빼기</ConfirmButton>}
          </div>
          {mode === 'hq' && sheets && (
            <>
              <span style={{ fontSize: 12, color: C.sub }}>학생 공개 투명도</span>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {meta.layers.map((l) => {
                  const on = meta.show.includes(l.id);
                  return (
                    <button key={l.id} type="button" disabled={readOnly || busy || !l.count} aria-pressed={on} onClick={() => toggle(l.id)}
                      style={{ ...smallBtn(on), opacity: !l.count ? 0.45 : 1, cursor: readOnly || !l.count ? 'default' : 'pointer' }}>
                      {on ? '✓ ' : ''}{l.name} <span style={{ fontFamily: mono, fontSize: 11, marginLeft: 4 }}>{l.count}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}
      {err && <Notice kind="error">{err}</Notice>}
      {doc && <Suspense fallback={null}><OrderDoc bundle={doc} title={meta?.name} onClose={() => setDoc(null)} /></Suspense>}
      {edit && (
        <Suspense fallback={null}>
          <OpordHost inline={editorInline} title={M.editTitle} kind={M.kind} bundle={edit.bundle} readOnly={readOnly} onSave={saveFromEditor} onClose={() => setEdit(null)} />
        </Suspense>
      )}
    </div>
  );
}
