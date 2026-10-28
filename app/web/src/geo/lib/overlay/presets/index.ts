import type { OverlayShape, ProjectFn, PresetId, LonLat, ShapeStyle, ShapeLabel, ObstacleProps } from '../types'
import * as obj from './obj'
import * as ea from './ea'
import * as fire_mark from './fire_mark'
import * as combat_outpost from './combat_outpost'
import * as nai from './nai'
import * as tai from './tai'
import * as aa from './aa'
import * as checkpoint from './checkpoint'
import * as strongpoint from './strongpoint'
import * as frl from './frl'
import * as dp from './dp'
import * as decisive_point from './decisive_point'
import * as nfa from './nfa'
import * as pl from './pl'
import * as linear_target from './linear_target'
import * as rect_target from './rect_target'
import * as circular_target from './circular_target'
import * as trp from './trp'
import * as feba from './feba'
import * as route from './route'
import * as aoa from './aoa'
import * as avoap from './avoap'
import * as main_attack from './main_attack'
import * as op from './op'
import * as bp from './bp'
import * as gop from './gop'
import * as cop from './cop'
import * as feba_pt from './feba_pt'
import * as obstacle_zone from './obstacle_zone'
import * as move_block from './move_block'
import * as infil from './infil'
import * as contain from './contain'
import * as fix from './fix'
import * as encirclement from './encirclement'
import * as destroy from './destroy'
import * as minefield from './minefield'
import * as obstacle_lane from './obstacle_lane'
import * as remote_munition from './remote_munition'
import * as obstacle_group from './obstacle_group'
import * as at_ditch from './at_ditch'
import * as wire from './wire'
import * as mine from './mine'
import * as bridge from './bridge'

type Drawer = (ctx: CanvasRenderingContext2D, shape: OverlayShape, project: ProjectFn, skipGeometry?: boolean) => void
// createDefault returns only the stylistic overrides — type/preset_id/points are
// set by buildShape in overlayEditor.ts and must not be duplicated here.
export type PresetDefaults = { style?: ShapeStyle; label?: ShapeLabel | null; echelon?: string; props?: ObstacleProps }
type Defaulter = (points: LonLat[]) => PresetDefaults

export const PRESET_DRAW: Record<PresetId, Drawer> = {
  obj: obj.draw,
  ea: ea.draw,
  fire_mark: fire_mark.draw,
  combat_outpost: combat_outpost.draw,
  nai: nai.draw,
  tai: tai.draw,
  aa: aa.draw,
  checkpoint: checkpoint.draw,
  strongpoint: strongpoint.draw,
  frl: frl.draw,
  dp: dp.draw,
  decisive_point: decisive_point.draw,
  nfa: nfa.draw,
  pl: pl.draw,
  linear_target: linear_target.draw,
  rect_target: rect_target.draw,
  circular_target: circular_target.draw,
  trp: trp.draw,
  feba: feba.draw,
  route: route.draw,
  aoa: aoa.draw,
  avoap: avoap.draw,
  main_attack: main_attack.draw,
  op: op.draw,
  bp: bp.draw,
  gop: gop.draw,
  cop: cop.draw,
  feba_pt: feba_pt.draw,
  obstacle_zone: obstacle_zone.draw,
  move_block: move_block.draw,
  infil: infil.draw,
  contain: contain.draw,
  fix: fix.draw,
  encirclement: encirclement.draw,
  destroy: destroy.draw,
  minefield: minefield.draw,
  obstacle_lane: obstacle_lane.draw,
  remote_munition: remote_munition.draw,
  obstacle_group: obstacle_group.draw,
  at_ditch: at_ditch.draw,
  wire: wire.draw,
  mine: mine.draw,
  bridge: bridge.draw,
}

export const PRESET_CREATE_DEFAULT: Record<PresetId, Defaulter> = {
  obj: obj.createDefault,
  ea: ea.createDefault,
  fire_mark: fire_mark.createDefault,
  combat_outpost: combat_outpost.createDefault,
  nai: nai.createDefault,
  tai: tai.createDefault,
  aa: aa.createDefault,
  checkpoint: checkpoint.createDefault,
  strongpoint: strongpoint.createDefault,
  frl: frl.createDefault,
  dp: dp.createDefault,
  decisive_point: decisive_point.createDefault,
  nfa: nfa.createDefault,
  pl: pl.createDefault,
  linear_target: linear_target.createDefault,
  rect_target: rect_target.createDefault,
  circular_target: circular_target.createDefault,
  trp: trp.createDefault,
  feba: feba.createDefault,
  route: route.createDefault,
  aoa: aoa.createDefault,
  avoap: avoap.createDefault,
  main_attack: main_attack.createDefault,
  op: op.createDefault,
  bp: bp.createDefault,
  gop: gop.createDefault,
  cop: cop.createDefault,
  feba_pt: feba_pt.createDefault,
  obstacle_zone: obstacle_zone.createDefault,
  move_block: move_block.createDefault,
  infil: infil.createDefault,
  contain: contain.createDefault,
  fix: fix.createDefault,
  encirclement: encirclement.createDefault,
  destroy: destroy.createDefault,
  minefield: minefield.createDefault,
  obstacle_lane: obstacle_lane.createDefault,
  remote_munition: remote_munition.createDefault,
  obstacle_group: obstacle_group.createDefault,
  at_ditch: at_ditch.createDefault,
  wire: wire.createDefault,
  mine: mine.createDefault,
  bridge: bridge.createDefault,
}

export const PRESET_META: Record<PresetId, { label: string; minPoints: number; maxPoints: number }> = {
  obj:            { label: '목표',     minPoints: 2, maxPoints: 2 },
  ea:             { label: '교전지역', minPoints: 3, maxPoints: 64 },
  fire_mark:      { label: '협조점', minPoints: 1, maxPoints: 1 },
  combat_outpost: { label: '전투초', minPoints: 1, maxPoints: 1 },
  nai:            { label: '관심관측지역', minPoints: 2, maxPoints: 2 },
  tai:            { label: '관심타격지역', minPoints: 2, maxPoints: 2 },
  aa:             { label: '집결지',  minPoints: 3, maxPoints: 64 },
  checkpoint:     { label: '검문소', minPoints: 1, maxPoints: 1 },
  strongpoint:    { label: '거점',   minPoints: 1, maxPoints: 1 },
  frl:            { label: '화력참조선', minPoints: 2, maxPoints: 2 },
  dp:             { label: '결심지점', minPoints: 1, maxPoints: 1 },
  decisive_point: { label: '결정적 지점', minPoints: 2, maxPoints: 2 },
  nfa:            { label: '사격금지구역', minPoints: 3, maxPoints: 64 },
  pl:             { label: '통제선', minPoints: 2, maxPoints: 64 },
  linear_target:  { label: '선표적', minPoints: 1, maxPoints: 1 },
  rect_target:    { label: '사각표적', minPoints: 1, maxPoints: 1 },
  circular_target:{ label: '원형표적', minPoints: 1, maxPoints: 1 },
  trp:            { label: '표적기준점', minPoints: 1, maxPoints: 1 },
  feba:           { label: '전단', minPoints: 2, maxPoints: 64 },
  route:          { label: '이동로', minPoints: 2, maxPoints: 64 },
  aoa:            { label: '전진축', minPoints: 2, maxPoints: 64 },
  avoap:          { label: '접근로', minPoints: 2, maxPoints: 64 },
  main_attack:    { label: '주타격축선', minPoints: 2, maxPoints: 64 },
  op:             { label: '관측소', minPoints: 1, maxPoints: 1 },
  bp:             { label: '전투진지', minPoints: 2, maxPoints: 64 },
  gop:            { label: '일반초', minPoints: 1, maxPoints: 1 },
  cop:            { label: '전투초', minPoints: 1, maxPoints: 1 },
  feba_pt:        { label: '전단', minPoints: 1, maxPoints: 1 },
  obstacle_zone:  { label: '장애물지대', minPoints: 3, maxPoints: 64 },
  move_block:     { label: '이동장애물', minPoints: 3, maxPoints: 64 },
  infil:          { label: '침투로', minPoints: 2, maxPoints: 64 },
  contain:        { label: '견제', minPoints: 2, maxPoints: 2 },
  fix:            { label: '고착', minPoints: 2, maxPoints: 2 },
  encirclement:   { label: '포위', minPoints: 2, maxPoints: 2 },
  destroy:        { label: '섬멸', minPoints: 2, maxPoints: 2 },
  minefield:      { label: '지뢰지대', minPoints: 3, maxPoints: 64 },
  obstacle_lane:  { label: '통로', minPoints: 2, maxPoints: 2 },
  remote_munition:{ label: '원격운용통제탄 지대', minPoints: 2, maxPoints: 64 },
  obstacle_group: { label: '장애물군', minPoints: 2, maxPoints: 64 },
  at_ditch:       { label: '대전차호', minPoints: 2, maxPoints: 64 },
  wire:           { label: '철조망', minPoints: 2, maxPoints: 64 },
  mine:           { label: '지뢰', minPoints: 1, maxPoints: 1 },
  bridge:         { label: '교량', minPoints: 1, maxPoints: 1 },
}
