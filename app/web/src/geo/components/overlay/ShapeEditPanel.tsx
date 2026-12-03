// Shape 편집 패널 — overlay 에디터에서 선택된 도형의 속성/정점/스타일 인스펙터.
// pages/OverlayEditor.tsx 에서 분리. 완전 제어형(props in, callbacks out)·로컬 상태 없음.

import { CLR } from '@geo/lib/theme'
import {
  geoBearing, geoDistance, geoDestination, arrowWidthM,
  supportsVertexEdit, supportsVertexAddRemove, shapeMinPoints,
} from '@geo/lib/overlay/geometry'
import type { OverlayShape, PlanLayer, LineMarker, LonLat, ObstacleProps, MineType, LaneStatus, ObstacleEffect, ObstacleOwner } from '@geo/lib/overlay/types'
import { latLonToMgrs } from '@geo/lib/utm'
import { isNativeShape } from '@geo/lib/overlay/nativeLayer'
import { buildSidc } from '@geo/store/overlayEditor'
import { isHeadquarters } from '@geo/lib/sidc/sidcCode'
import { resyncUnitCode } from '@geo/lib/overlay/unitCode'
import { designationFromName } from '@geo/lib/overlay/designation'
import { useUnitOptions } from '@geo/lib/overlay/unitOptions'
import { useSymbolRoster } from '@geo/lib/overlay/customBranchOptions'
import { shapeTypeLabel } from '@geo/lib/overlay/shapeName'
import { MIN_SHAPE_OPACITY } from '@geo/lib/overlay/groups'
import { DRAWER_ITEMS } from '@geo/lib/overlay/toolDrawer'
import { PresetThumb, UnitThumb, ToolIconThumb } from './toolThumbs'
import LayerSelect from './LayerSelect'
import './overlayEditorPane.css'

// 갈래 태그·영문 이름은 도구 서랍 표에서 그대로 가져온다(같은 도식은 같은 말로 부른다).
const META_BY_TOOL = new Map(Object.values(DRAWER_ITEMS).flat().map(it => [it.tool, it]))

export default function ShapeEditPanel({ shape, layers, inGroup, existingUnitCodes, linkMembers, activeVertexIdx, activeMarkerIdx, onUpdate, onLayerChange, onDelete, onClose, onVertexActivate, onVertexDelete, onVertexInsert, onMarkerActivate, readOnly }: {
  shape: OverlayShape
  // MDMP: reference-layer shape (view only) — every field disabled, no delete.
  readOnly?: boolean
  layers: PlanLayer[]
  inGroup?: boolean
  existingUnitCodes: string[]
  // 부대 연결선(unit_link)의 멤버 — unit_ids 순서, 표시명은 부대명 ?? 부대코드. 링크가 아니면 undefined.
  linkMembers?: { id: string; name: string }[]
  activeVertexIdx: number | null
  activeMarkerIdx: number | null
  onUpdate: (patch: Partial<OverlayShape>) => void
  onLayerChange: (layerId: string) => void
  onDelete: () => void
  onClose: () => void
  onVertexActivate: (i: number) => void
  onVertexDelete: (i: number) => void
  onVertexInsert: (insertIdx: number) => void
  onMarkerActivate: (i: number | null) => void
}) {
  const { echelonOptions, branchOptions } = useUnitOptions()
  const { customOptions } = useSymbolRoster()
  const style = shape.style ?? {}
  const lbl = shape.label
  const canEdit = supportsVertexEdit(shape)
  const canAddRemove = supportsVertexAddRemove(shape)
  const minPts = shapeMinPoints(shape)
  const meta = META_BY_TOOL.get(shape.type === 'preset' ? `preset:${shape.preset_id}` : shape.type)

  return (
    <aside className="ov-pane at-right">
      <div className="ov-pane-hd">
        <span className="ov-pane-ti">세부 속성 정보</span>
        <button className="ov-pane-x" onClick={onClose} title="닫기" aria-label="닫기">✕</button>
      </div>

      {/* 머리 — 칸 너비만큼 긴 썸네일, 그 아래 이름 · 갈래 · 영문명(목업 .prop-hd) */}
      <div className="ov-prop-hd">
        <div className="ov-prop-th">
          {shape.type === 'preset'
            ? <PresetThumb pid={shape.preset_id} width={264} />
            : shape.type === 'unit'
              ? <UnitThumb code={shape.sidc.slice(10, 16)} width={264} side={shape.side} />
              : <ToolIconThumb id={shape.type} height={64} />}
        </div>
        <div className="ov-prop-nmrow">
          {/* 이름은 도구 서랍과 같은 말을 쓴다(같은 도식을 다르게 부르지 않는다). */}
          <span className="ov-prop-nm">{meta?.label ?? shapeTypeLabel(shape)}</span>
          {meta?.cat && <span className="ov-prop-tag">{meta.cat}</span>}
          {/* 삭제는 이 칸의 다른 동작들과 같이 아이콘 하나로 둔다(운용자 지시 2026-09-08).
              되돌리기가 받쳐 주므로 확인 창은 두지 않는다 — Ctrl+Z 로 살아난다. */}
          {!readOnly && <button
            type="button" className="ov-prop-del" onClick={onDelete}
            title="도형 삭제 (Del · 되돌리기 Ctrl+Z)" aria-label="도형 삭제"
          >✕</button>}
        </div>
        {meta?.en && <div className="ov-prop-sub"><span className="ov-prop-en">{meta.en}</span></div>}
      </div>

      {readOnly && <div className="ov-prop-ro">참고 레이어 · 보기 전용 — 고칠 수 없고 저장되지 않습니다</div>}
      <div className="ov-prop-body">
      <fieldset className="ov-prop-fs" disabled={!!readOnly}>
      {/* Plan layer assignment */}
      <div className="ov-prop-f" title={inGroup ? '그룹 속성에서 변경할 수 있습니다' : undefined}>
        <label>레이어</label>
        <LayerSelect layers={layers} value={shape.layer ?? layers[0]?.id} disabled={inGroup} onChange={onLayerChange} />
      </div>

      {/* Unit attributes — shown only for unit shapes */}
      {shape.type === 'unit' && (() => {
        const echelon = shape.sidc.slice(8, 10)
        const rawBranch = shape.sidc.slice(10, 16)
        const modifier = shape.sidc.slice(16, 20)
        const branch = modifier !== '0000' ? `${rawBranch}:${modifier}` : rawBranch
        const hq = isHeadquarters(shape.sidc, { includeDummy: true })   // 지휘소(HQ) 깃대 — 그림 뜻이라 가짜 본부(3·7) 포함(FP-083 E3)
        const applyUnit = (newSide: 'blue' | 'red', newEchelon: string, newBranch: string, newHq: boolean = hq) => {
          const sidc = buildSidc(newSide, newEchelon, newBranch, newHq)
          onUpdate({
            sidc, side: newSide,
            ...(shape.unit_code ? { unit_code: resyncUnitCode(shape.unit_code, newSide, sidc, existingUnitCodes) } : {}),
            // 병과가 바뀌면 커스텀 부호 버전 핀(spec_rev)을 버린다 — 옛 부호를 가리키는 핀이 남으면
            // 서버(stamp_spec_revs)가 "커스텀 부호 SIDC 에만 허용"으로 저장을 거부한다(현장 보고
            // 2026-09-08). 핀이 없으면 새 부호가 커스텀일 때 서버가 현재 버전으로 다시 찍는다.
            ...(newBranch !== branch ? { spec_rev: undefined } : {}),
          } as Partial<OverlayShape>)
        }
        return (
          <div className="ov-prop-f">
            <label>부대 속성</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-mute)' }}>
                아군 / 적군
                <select value={shape.side} onChange={e => applyUnit(e.target.value as 'blue' | 'red', echelon, branch)} className="ov-prop-sel">
                  <option value="blue">아군</option>
                  <option value="red">적군</option>
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-mute)' }}>
                제대
                <select value={echelon} onChange={e => applyUnit(shape.side, e.target.value, branch)} className="ov-prop-sel">
                  {echelonOptions.map(o => <option key={o.code} value={o.code}>{o.label}</option>)}
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-mute)' }}>
                병과
                <select value={branch} onChange={e => applyUnit(shape.side, echelon, e.target.value)} className="ov-prop-sel">
                  {branchOptions.map(o => <option key={o.code} value={o.code}>{o.label}</option>)}
                  {customOptions.length > 0 && (
                    <optgroup label="커스텀 부호">
                      {customOptions.map(o => <option key={o.code} value={o.code}>{o.label}</option>)}
                    </optgroup>
                  )}
                  {/* 목록에 없는 코드(비활성화된 커스텀·복합 키 등) — select 빈칸 방지 + 무언 덮어쓰기 방지 */}
                  {!branchOptions.some(o => o.code === branch)
                    && !customOptions.some(o => o.code === branch)
                    && <option value={branch}>{branch} (미등록)</option>}
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--text-mute)', cursor: 'pointer' }}>
                <input type="checkbox" checked={hq} onChange={e => applyUnit(shape.side, echelon, branch, e.target.checked)} />
                지휘소 — 편제에 연결되지 않은 지휘소 부호는 전투력 0(위치 표시만)
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-mute)' }}>
                부대코드 (binding 키)
                <input
                  value={shape.unit_code ?? ''}
                  placeholder="예: B2.INF.1CO"
                  onChange={e => onUpdate({ unit_code: e.target.value } as Partial<OverlayShape>)}
                  style={{ padding: '3px 6px', background: 'var(--bg-card-dark)', border: '1px solid var(--line)', borderRadius: 4, color: 'var(--text)', fontSize: 12, fontFamily: 'var(--font-mono)' }}
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-mute)' }}>
                부대명
                <input
                  value={lbl?.text ?? ''}
                  placeholder="예: 1대대"
                  onChange={e => {
                    const text = e.target.value
                    if (text === '') onUpdate({ label: null })
                    else onUpdate({ label: { ...(lbl ?? { anchor: 'end' as const }), text } })
                  }}
                  style={{ padding: '3px 6px', background: 'var(--bg-card-dark)', border: '1px solid var(--line)', borderRadius: 4, color: 'var(--text)', fontSize: 12 }}
                />
              </label>
              {/* 단대호 — 2525D 텍스트 amplifier 세 자리. 자유 텍스트라 적은 대로 부호 옆에 붙는다. */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-mute)' }}>
                단대호 (부호 옆 번호)
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-mute)' }}>
                  왼쪽 위 · 임무
                  <input
                    value={shape.left_text ?? ''}
                    placeholder="예: 대기동"
                    onChange={e => onUpdate({ left_text: e.target.value || undefined } as Partial<OverlayShape>)}
                    className="ov-prop-in"
                  />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-mute)' }}>
                  왼쪽 아래 · 부대번호
                  <input
                    value={shape.designation ?? ''}
                    placeholder="예: 1"
                    onChange={e => onUpdate({ designation: e.target.value || undefined } as Partial<OverlayShape>)}
                    className="ov-prop-in"
                  />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-mute)' }}>
                  위 오른쪽 · 증강(+)/감편(-)
                  <input
                    value={shape.reinforced_reduced ?? ''}
                    placeholder="예: -1"
                    onChange={e => onUpdate({ reinforced_reduced: e.target.value || undefined } as Partial<OverlayShape>)}
                    className="ov-prop-in"
                  />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-mute)' }}>
                  아래 오른쪽 · 상급부대 (대대까지)
                  <input
                    value={shape.higher_formation ?? ''}
                    placeholder="예: 1-1"
                    onChange={e => onUpdate({ higher_formation: e.target.value || undefined } as Partial<OverlayShape>)}
                    className="ov-prop-in"
                  />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-mute)' }}>
                  아래 · 비고
                  <input
                    value={shape.note ?? ''}
                    placeholder="예: 철수 후 1대대 전환"
                    onChange={e => onUpdate({ note: e.target.value || undefined } as Partial<OverlayShape>)}
                    className="ov-prop-in"
                  />
                </label>
                {lbl?.text && (
                  <button
                    type="button"
                    onClick={() => {
                      const r = designationFromName(lbl.text)
                      onUpdate({ designation: r.designation, higher_formation: r.higher_formation } as Partial<OverlayShape>)
                    }}
                    style={{
                      alignSelf: 'flex-start', textAlign: 'left', padding: '3px 6px', borderRadius: 4, fontSize: 11, cursor: 'pointer',
                      border: '1px solid var(--line)', background: 'transparent', color: 'var(--text)',
                    }}
                  >부대명에서 채우기</button>
                )}
              </div>
              {/* 방향은 둘째 점의 유무다(렌더는 점이 둘일 때만 방향선을 그린다). '없음'은 첫 점만
                  남기고, 없음→화살표/작대기는 북쪽 500m 기본 방향을 심는다(배치 때 같은 자리
                  두 번 클릭한 부대도 여기서 방향을 줄 수 있다). */}
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-mute)' }}>
                방향 표시
                <select
                  value={shape.points.length >= 2 ? (shape.dir_style ?? 'arrow') : 'none'}
                  onChange={e => {
                    const v = e.target.value as 'none' | 'arrow' | 'stick'
                    if (v === 'none') { onUpdate({ points: [shape.points[0]] } as Partial<OverlayShape>); return }
                    const points = shape.points.length >= 2 ? shape.points : [shape.points[0], geoDestination(shape.points[0], 0, 500)]
                    onUpdate({ points, dir_style: v } as Partial<OverlayShape>)
                  }}
                  style={{ padding: '3px 6px', background: 'var(--bg-card-dark)', border: '1px solid var(--line)', borderRadius: 4, color: 'var(--text)', fontSize: 12 }}
                >
                  <option value="none">없음</option>
                  <option value="arrow">화살표 (즉시공격)</option>
                  <option value="stick">작대기 (지연공격)</option>
                </select>
              </label>
              {shape.points.length >= 2 && (
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-mute)' }}>
                  방위각 (°)
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input
                      type="number" min={0} max={359} step={1}
                      value={Math.round(geoBearing(shape.points[0], shape.points[1]))}
                      onChange={e => {
                        const deg = ((Number(e.target.value) % 360) + 360) % 360
                        const dist = geoDistance(shape.points[0], shape.points[1])
                        const newP1 = geoDestination(shape.points[0], deg, dist)
                        onUpdate({ points: [shape.points[0], newP1] } as Partial<OverlayShape>)
                      }}
                      style={{ flex: 1, padding: '3px 6px', background: 'var(--bg-card-dark)', border: '1px solid var(--line)', borderRadius: 4, color: 'var(--text)', fontSize: 12 }}
                    />
                    <span style={{ color: 'var(--text-mute)', fontSize: 10, minWidth: 28 }}>
                      {['N','NE','E','SE','S','SW','W','NW'][Math.round(geoBearing(shape.points[0], shape.points[1]) / 45) % 8]}
                    </span>
                  </div>
                </label>
              )}
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--text-mute)', cursor: 'pointer' }}>
                <input type="checkbox" checked={!!shape.style?.stroke_dasharray}
                  onChange={e => onUpdate({ style: { ...shape.style, stroke_dasharray: e.target.checked ? '5,4' : null } } as Partial<OverlayShape>)}
                />
                점선 (계획/추정 부대)
              </label>
            </div>
          </div>
        )
      })()}

      {/* Preset echelon — shown for op / bp */}
      {shape.type === 'preset' && (shape.preset_id === 'op' || shape.preset_id === 'bp') && (() => {
        const fld: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-mute)' }
        return (
          <div className="ov-prop-f">
            <label>제대</label>
            <label style={fld}>
              부대규모
              <select
                value={shape.echelon ?? ''}
                onChange={e => onUpdate({ echelon: e.target.value || undefined } as Partial<OverlayShape>)}
                className="ov-prop-sel">
                <option value="">없음</option>
                {echelonOptions.map(o => <option key={o.code} value={o.code}>{o.label}</option>)}
              </select>
            </label>
          </div>
        )
      })()}

      {/* Boundary attributes — shown only for boundary shapes */}
      {shape.type === 'boundary' && (() => {
        const fld: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-mute)' }
        return (
          <div className="ov-prop-f">
            <label>경계선 속성</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label style={fld}>
                제대 (중점 표기)
                <select value={shape.echelon} onChange={e => onUpdate({ echelon: e.target.value } as Partial<OverlayShape>)} className="ov-prop-sel">
                  {/* 판독 지경선은 제대 없이 깔린다(FP-046) — 빈 값이 첫 제대로 보이지 않게. 비워 두면 서버가 좌·우 표기로 추정. */}
                  {!shape.echelon && <option value="">미지정</option>}
                  {echelonOptions.map(o => <option key={o.code} value={o.code}>{o.label}</option>)}
                </select>
              </label>
              <label style={fld}>
                좌측 부대
                <input value={shape.leftLabel} placeholder="예: 1" onChange={e => onUpdate({ leftLabel: e.target.value } as Partial<OverlayShape>)} className="ov-prop-in" />
              </label>
              <label style={fld}>
                우측 부대
                <input value={shape.rightLabel} placeholder="예: 1" onChange={e => onUpdate({ rightLabel: e.target.value } as Partial<OverlayShape>)} className="ov-prop-in" />
              </label>
            </div>
          </div>
        )
      })()}

      {/* Polygon (방어지역) attributes — optional unit echelon shown in a gap at the bottom centre */}
      {shape.type === 'polygon' && (() => {
        const fld: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-mute)' }
        return (
          <div className="ov-prop-f">
            <label>방어지역</label>
            <label style={fld}>
              제대 (하단 표기)
              <select
                value={shape.echelon ?? ''}
                onChange={e => onUpdate({ echelon: e.target.value || undefined } as Partial<OverlayShape>)}
                className="ov-prop-sel">
                <option value="">없음</option>
                {echelonOptions.map(o => <option key={o.code} value={o.code}>{o.label}</option>)}
              </select>
            </label>
          </div>
        )
      })()}

      {/* Attack-axis attributes — echelon mark + end-cap shape */}
      {shape.type === 'attack_axis' && (() => {
        const fld: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-mute)' }
        return (
          <div className="ov-prop-f">
            <label>공격 전진축 속성</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label style={fld}>
                제대 (중점 표기)
                <select value={shape.echelon} onChange={e => onUpdate({ echelon: e.target.value } as Partial<OverlayShape>)} className="ov-prop-sel">
                  {echelonOptions.map(o => <option key={o.code} value={o.code}>{o.label}</option>)}
                </select>
              </label>
              <label style={fld}>
                끝단 모양
                <select value={shape.cap} onChange={e => onUpdate({ cap: e.target.value } as Partial<OverlayShape>)} className="ov-prop-sel">
                  <option value="arrow">화살촉 (공격 방향)</option>
                  <option value="bracket">대괄호 (출발선)</option>
                </select>
              </label>
            </div>
          </div>
        )
      })()}

      {/* Movement-path attributes — unit binding + uniform speed (live scenario sim) */}
      {shape.type === 'movement_path' && (() => {
        const fld: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-mute)' }
        return (
          <div className="ov-prop-f">
            <label>기동경로 속성</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label style={fld}>
                기동 부대코드 (이 경로를 따르는 부대)
                {existingUnitCodes.length > 0 ? (
                  // 오버레이의 부대 도형에서 선택 — 오타로 인한 트랙-로스터 미매칭 방지.
                  // 목록에 없는 기존 값(부대 삭제 등)은 옵션으로 살려 소실을 막는다.
                  <select
                    value={shape.unit_code ?? ''}
                    onChange={e => onUpdate({ unit_code: e.target.value || undefined } as Partial<OverlayShape>)}
                    className="ov-prop-in" style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    <option value="">선택...</option>
                    {shape.unit_code && !existingUnitCodes.includes(shape.unit_code) && (
                      <option value={shape.unit_code}>{shape.unit_code} (부대 도형 없음)</option>
                    )}
                    {existingUnitCodes.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                ) : (
                  <input
                    value={shape.unit_code ?? ''}
                    placeholder="예: B2.INF.1CO"
                    onChange={e => onUpdate({ unit_code: e.target.value || undefined } as Partial<OverlayShape>)}
                    className="ov-prop-in" style={{ fontFamily: 'var(--font-mono)' }}
                  />
                )}
              </label>
              <label style={fld}>
                기동 속도 (km/h)
                <input
                  type="number" min={0} step={1}
                  value={shape.speed ?? ''}
                  placeholder="예: 15"
                  onChange={e => onUpdate({ speed: e.target.value === '' ? undefined : Number(e.target.value) } as Partial<OverlayShape>)}
                  className="ov-prop-in"
                />
              </label>
            </div>
          </div>
        )
      })()}

      {/* Designation markers — only for plain lines */}
      {shape.type === 'line' && (() => {
        const markers = shape.markers ?? []
        const fld: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-mute)' }
        const patchMarker = (i: number, p: Partial<LineMarker>) =>
          onUpdate({ markers: markers.map((m, j) => j === i ? { ...m, ...p } : m) } as Partial<OverlayShape>)
        const active = activeMarkerIdx != null ? markers[activeMarkerIdx] : null
        return (
          <div className="ov-prop-f">
            <label>지정 마크</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: 11, color: 'var(--text-mute)', lineHeight: 1.5 }}>
                선을 <b>더블클릭</b>하면 그 지점에 마크가 추가됩니다.<br />
                (Shift+더블클릭 = 꼭짓점 추가)
              </div>
              {markers.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  {markers.map((m, i) => (
                    <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <button onClick={() => onMarkerActivate(activeMarkerIdx === i ? null : i)} style={{
                        flex: 1, textAlign: 'left', padding: '3px 6px', borderRadius: 4, fontSize: 11, cursor: 'pointer',
                        border: `1px solid ${activeMarkerIdx === i ? CLR.ACCENT : 'var(--line)'}`,
                        background: activeMarkerIdx === i ? 'var(--bg-card-dark)' : 'transparent', color: 'var(--text)',
                      }}>
                        마크 {i + 1}{m.leftLabel || m.rightLabel ? ` (${m.leftLabel ?? ''}/${m.rightLabel ?? ''})` : ''}
                      </button>
                      <button onClick={() => { onUpdate({ markers: markers.filter((_, j) => j !== i) } as Partial<OverlayShape>); onMarkerActivate(null) }} style={{
                        background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-mute)', fontSize: 13, padding: '0 2px',
                      }}>✕</button>
                    </div>
                  ))}
                </div>
              )}
              {active && activeMarkerIdx != null && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 4, borderTop: '1px solid var(--line)' }}>
                  <label style={fld}>
                    제대 (중앙 표기)
                    <select value={active.echelon} onChange={e => patchMarker(activeMarkerIdx, { echelon: e.target.value })} className="ov-prop-sel">
                      {echelonOptions.map(o => <option key={o.code} value={o.code}>{o.label}</option>)}
                    </select>
                  </label>
                  <label style={fld}>
                    좌측 부대
                    <input value={active.leftLabel ?? ''} placeholder="예: 1" onChange={e => patchMarker(activeMarkerIdx, { leftLabel: e.target.value })} className="ov-prop-in" />
                  </label>
                  <label style={fld}>
                    우측 부대
                    <input value={active.rightLabel ?? ''} placeholder="예: 1" onChange={e => patchMarker(activeMarkerIdx, { rightLabel: e.target.value })} className="ov-prop-in" />
                  </label>
                </div>
              )}
            </div>
          </div>
        )
      })()}

      {/* 부대 연결선 — 멤버 목록(빼기만, 둘은 남겨야 선이다)과 포병군 이름 빠른 선택. 멤버 추가는
          다시 그리는 편이 빠르다(FP-015 W2 결정). 색·굵기·점선·이름은 아래 스타일 절이 공용. */}
      {shape.type === 'unit_link' && (() => {
        const members = linkMembers ?? []
        const canRemove = members.length > 2
        const quick = ['연포군', '사포군']
        return (
          <div className="ov-prop-f">
            <label>연결 부대 ({members.length}개)</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="ov-vtx-chips">
                {members.map((m, i) => (
                  <span key={m.id} className="ov-vtx-chip" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'default' }} title={m.id}>
                    <span style={{ color: 'var(--text-mute)', fontWeight: 400 }}>{i + 1}</span>
                    {m.name}
                    <button
                      type="button" aria-label={`${m.name} 빼기`} disabled={!canRemove}
                      title={canRemove ? '연결에서 빼기' : '부대 둘은 남아야 선이 됩니다'}
                      onClick={() => onUpdate({ unit_ids: shape.unit_ids.filter(id => id !== m.id) } as Partial<OverlayShape>)}
                      style={{ border: 'none', background: 'transparent', color: canRemove ? 'var(--text-mute)' : 'var(--text-label)', cursor: canRemove ? 'pointer' : 'not-allowed', padding: 0, fontSize: 11 }}
                    >✕</button>
                  </span>
                ))}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--text-mute)' }}>
                이름
                {quick.map(q => (
                  <button
                    key={q} type="button"
                    className={`ov-vtx-chip${lbl?.text === q ? ' is-on' : ''}`}
                    onClick={() => onUpdate({ label: { ...(lbl ?? {}), text: q } })}
                  >{q}</button>
                ))}
              </div>
            </div>
          </div>
        )
      })()}

      {/* Label text — standalone label shapes (label is required, never nulled) */}
      {shape.type === 'label' && (
        <div className="ov-prop-f">
          <label>텍스트</label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <input
              autoFocus
              value={lbl?.text ?? ''}
              placeholder="라벨 텍스트"
              onChange={e => onUpdate({ label: { ...(lbl ?? { font: '13px system-ui' }), text: e.target.value } })}
              style={{ padding: '3px 6px', background: 'var(--bg-card-dark)', border: '1px solid var(--line)', borderRadius: 4, color: 'var(--text)', fontSize: 12 }}
            />
            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-mute)' }}>
              글자색
              <input type="color" value={lbl?.color ?? '#0f172a'}
                onChange={e => onUpdate({ label: { ...(lbl ?? { text: '' }), color: e.target.value } })}
                style={{ width: 28, height: 22, padding: 1, border: 'none', borderRadius: 3, cursor: 'pointer' }}
              />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--text-mute)', cursor: 'pointer' }}>
              <input type="checkbox" checked={shape.role === 'reserve'}
                onChange={e => onUpdate({ role: e.target.checked ? 'reserve' : undefined } as Partial<OverlayShape>)}
              />
              예비 구역 지정 (전단 후방) — 이 라벨이 든 종심 구역을 예비로 표시
            </label>
          </div>
        </div>
      )}

      {/* 장애물 속성(FP-038 W0a) — 지뢰 유형·통로 상태·통제탄 간격·장애물군 효과/소유. 이름(3-1 등)은 아래 「이름」 칸. */}
      {shape.type === 'preset' && (shape.preset_id === 'minefield' || shape.preset_id === 'obstacle_lane' || shape.preset_id === 'remote_munition' || shape.preset_id === 'obstacle_group') && (() => {
        const fld: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-mute)' }
        const props = shape.props ?? {}
        const setProps = (patch: Partial<ObstacleProps>) => onUpdate({ props: { ...props, ...patch } } as Partial<OverlayShape>)
        return (
          <div className="ov-prop-f">
            <label>장애물 속성</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {shape.preset_id === 'minefield' && (
                <label style={fld}>
                  지뢰 유형
                  <select value={props.mine_type ?? 'mixed'} onChange={e => setProps({ mine_type: e.target.value as MineType })} className="ov-prop-sel">
                    <option value="at">대전차</option>
                    <option value="ap">대인</option>
                    <option value="mixed">혼합</option>
                    <option value="scatterable">살포식 (점선 테두리)</option>
                  </select>
                </label>
              )}
              {shape.preset_id === 'obstacle_lane' && (
                <label style={fld}>
                  통로 상태
                  <select value={props.status ?? 'open'} onChange={e => setProps({ status: e.target.value as LaneStatus })} className="ov-prop-sel">
                    <option value="open">개방</option>
                    <option value="closed">폐쇄</option>
                  </select>
                </label>
              )}
              {shape.preset_id === 'remote_munition' && (
                <label style={fld}>
                  점 간격 (m)
                  <input
                    type="number" min={10} step={10}
                    value={props.spacing_m ?? 150}
                    onChange={e => { const v = Number(e.target.value); if (v > 0) setProps({ spacing_m: v }) }}
                    className="ov-prop-in"
                  />
                </label>
              )}
              {shape.preset_id === 'obstacle_group' && (
                <>
                  <label style={fld}>
                    효과
                    <select value={props.effect ?? 'block'} onChange={e => setProps({ effect: e.target.value as ObstacleEffect })} className="ov-prop-sel">
                      <option value="block">차단 (Block)</option>
                      <option value="fix">고착 (Fix)</option>
                      <option value="turn">전환 (Turn)</option>
                      <option value="disrupt">와해 (Disrupt)</option>
                    </select>
                  </label>
                  <label style={fld}>
                    소유
                    <select value={props.owner ?? 'brigade'} onChange={e => setProps({ owner: e.target.value as ObstacleOwner })} className="ov-prop-sel">
                      <option value="brigade">여단</option>
                      <option value="battalion">대대</option>
                    </select>
                  </label>
                </>
              )}
            </div>
          </div>
        )
      })()}

      {/* Band width — aoa/avoap (전진축/접근로) only */}
      {shape.type === 'preset' && (shape.preset_id === 'aoa' || shape.preset_id === 'avoap' || shape.preset_id === 'main_attack') && (
        <div className="ov-prop-f">
          <label>너비</label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <input
              type="number" min={20} step={10}
              value={shape.width_m ?? ''}
              placeholder={`기본 ${Math.round(arrowWidthM(shape) ?? 0)}`}
              onChange={e => onUpdate({ width_m: e.target.value === '' ? undefined : Number(e.target.value) } as Partial<OverlayShape>)}
              style={{ padding: '3px 6px', background: 'var(--bg-card-dark)', border: '1px solid var(--line)', borderRadius: 4, color: 'var(--text)', fontSize: 12 }}
            />
            <div style={{ fontSize: 10, color: 'var(--text-faint)', lineHeight: 1.5 }}>
              비우면 기본(굵기 연동). 지도에서 몸통 가장자리의 ◇ 핸들을 끌어도 조절됩니다.
            </div>
          </div>
        </div>
      )}

      {/* Style — hidden for unit and label shapes */}
      {shape.type !== 'unit' && shape.type !== 'label' && (
      <div className="ov-prop-f">
        <label>스타일</label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-mute)' }}>
            색
            <input type="color" value={style.stroke ?? '#dc2626'}
              onChange={e => onUpdate({ style: { ...style, stroke: e.target.value } })}
              style={{ width: 28, height: 22, padding: 1, border: 'none', borderRadius: 3, cursor: 'pointer' }}
            />
          </label>
          {/* 이 도형 하나만 흐리게 — 그룹 옆칸의 불투명도가 식구 전원에게 심는 것과 같은
              값(style.opacity)이고, 여기서는 고른 도형 하나에만 건다. 계획 레이어의
              불투명도와는 렌더에서 곱해진다(layers.visibleGroups). */}
          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-mute)' }}
            title="이 도형 하나의 불투명도 — 도면에 저장됩니다">
            불투명도
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <input type="range" min={MIN_SHAPE_OPACITY} max={1} step={0.05} value={style.opacity ?? 1}
                onChange={e => onUpdate({ style: { ...style, opacity: Number(e.target.value) } })}
                style={{ width: 72 }}
              />
              <span style={{ fontSize: 10, color: 'var(--text-faint)', minWidth: 14 }}>{Math.round((style.opacity ?? 1) * 100)}%</span>
            </div>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-mute)' }}>
            굵기
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <input type="range" min={1} max={8} step={0.5} value={style.stroke_width ?? 2}
                onChange={e => onUpdate({ style: { ...style, stroke_width: Number(e.target.value) } })}
                style={{ width: 72 }}
              />
              <span style={{ fontSize: 10, color: 'var(--text-faint)', minWidth: 14 }}>{style.stroke_width ?? 2}</span>
            </div>
          </label>
          {/* 점 표지(협조점·전단점·전투초·검문소 …) 크기 배율 — 도형에 저장(style.size). 운용자 요청
              2026-09-03 "협조점 크기 조절". 줌 배율 위에 곱해지므로 1 = 기본 크기. */}
          {shape.type === 'preset' && shape.points.length === 1 && (
            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-mute)' }}
              title="점 부호 크기 배율 — 이 도형에만 적용, 도면에 저장">
              크기
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <input type="range" min={0.5} max={3} step={0.25} value={style.size ?? 1}
                  onChange={e => onUpdate({ style: { ...style, size: Number(e.target.value) } })}
                  style={{ width: 72 }}
                />
                <span style={{ fontSize: 10, color: 'var(--text-faint)', minWidth: 14 }}>{(style.size ?? 1).toFixed(2).replace(/\.?0+$/, '')}×</span>
              </div>
            </label>
          )}
          {/* 점선은 반영 경로가 있는 도형에만 노출 — ① 네이티브 드레이프(dashed 레이어
              분기: 기본 도형·boundary·축선·pl/feba/route 등 선형 프리셋) ② 캔버스
              applyStroke(장식선·기동로). 완성형 캔버스 글리프(견제·고착·표적류 등)는
              dash 를 소비하지 않아 체크해도 무동작이었다(2026-07-29). */}
          {(isNativeShape(shape) || shape.type === 'decorated_line' || shape.type === 'movement_path' || shape.type === 'unit_link') && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--text-mute)', cursor: 'pointer' }}>
            <input type="checkbox" checked={!!style.stroke_dasharray}
              onChange={e => onUpdate({ style: { ...style, stroke_dasharray: e.target.checked ? '6,4' : null } })}
            />
            점선
          </label>
          )}
          {shape.type === 'line' && (
            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-mute)', cursor: 'pointer' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input type="checkbox" checked={!!style.outline}
                  onChange={e => onUpdate({ style: { ...style, outline: e.target.checked ? '#ffffff' : null } })}
                />
                경계선
              </span>
              {style.outline && (
                <input type="color" value={style.outline}
                  onChange={e => onUpdate({ style: { ...style, outline: e.target.value } })}
                  style={{ width: 28, height: 22, padding: 1, border: 'none', borderRadius: 3, cursor: 'pointer' }}
                />
              )}
            </label>
          )}
          {shape.type === 'decorated_line' && (
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-mute)' }}>
              모티프
              <select value={style.motif ?? 'slash_iii'}
                onChange={e => onUpdate({ style: { ...style, motif: e.target.value as import('@geo/lib/overlay/types').DecorMotif } })}
                style={{ padding: '3px 6px', background: 'var(--bg-card-dark)', border: '1px solid var(--line)', borderRadius: 4, color: 'var(--text)', fontSize: 11 }}
              >
                <option value="slash_iii">경계선 III (///)</option>
                <option value="slash_ii">경계선 II (//)</option>
                <option value="slash_i">경계선 I (/)</option>
                <option value="zigzag">FLOT (지그재그)</option>
                <option value="barbs">접촉선 (가시)</option>
                <option value="obstacle">장애물선 (번개)</option>
              </select>
            </label>
          )}
          {/* Label input: always shown for line-type and preset shapes, shown when set for others */}
          {(shape.type === 'line' || shape.type === 'arrow' || shape.type === 'decorated_line' || shape.type === 'preset' || shape.type === 'unit_link' || lbl != null) && (
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text-mute)' }}>
              이름
              <input
                value={lbl?.text ?? ''}
                placeholder="선 위에 표시될 이름"
                onChange={e => {
                  const text = e.target.value
                  if (text === '') onUpdate({ label: null })
                  else onUpdate({ label: { ...(lbl ?? { anchor: 'mid' as const }), text } })
                }}
                style={{ padding: '3px 6px', background: 'var(--bg-card-dark)', border: '1px solid var(--line)', borderRadius: 4, color: 'var(--text)', fontSize: 12 }}
              />
            </label>
          )}
        </div>
      </div>
      )}

      {/* 정점 — 번호 칩(지도 손잡이 옆 번호와 같은 수) + 고른 점 한 줄. 사이 삽입은 지도의
          "+" 중간점 손잡이 몫이고, 여기서는 고른 점의 앞/뒤에 붙이기만 둔다(양끝 연장 포함). */}
      {canEdit && (() => {
        const n = shape.points.length
        const k = activeVertexIdx !== null && activeVertexIdx < n ? activeVertexIdx : null
        const mgrsOf = (pt: LonLat) => latLonToMgrs(pt[1], pt[0]) ?? `${pt[0].toFixed(5)}, ${pt[1].toFixed(5)}`
        return (
          <div className="ov-prop-f">
            <label>버텍스 ({n}개)</label>
            <div className="ov-vtx-chips">
              {shape.points.map((pt, i) => (
                <button
                  key={i} type="button"
                  className={`ov-vtx-chip${k === i ? ' is-on' : ''}`}
                  title={mgrsOf(pt)}
                  onClick={() => onVertexActivate(i)}
                >{i + 1}</button>
              ))}
            </div>
            {k === null ? (
              <div className="ov-vtx-row is-empty">지도나 번호를 눌러 점을 고르세요</div>
            ) : (
              <div className="ov-vtx-row">
                <span className="ov-vtx-no">{k + 1}번</span>
                <span className="ov-vtx-mgrs">{mgrsOf(shape.points[k])}</span>
                {canAddRemove && (
                  <>
                    <button type="button" className="ov-vtx-btn" title="이 점 앞에 추가" onClick={() => onVertexInsert(k)}>◂+</button>
                    <button type="button" className="ov-vtx-btn" title="이 점 뒤에 추가" onClick={() => onVertexInsert(k + 1)}>+▸</button>
                    <button
                      type="button" className="ov-vtx-btn is-del" title="점 삭제"
                      disabled={n <= minPts}
                      onClick={() => onVertexDelete(k)}
                    >✕</button>
                  </>
                )}
              </div>
            )}
          </div>
        )
      })()}

      </fieldset>
      </div>
    </aside>
  )
}
