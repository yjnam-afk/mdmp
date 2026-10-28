// 부대 심볼 제대(echelon)·병과(branch) 선택 목록 — overlay 에디터의 심볼 드롭다운 공용.
// shape 편집 패널(ShapeEditPanel)과 메인 에디터(OverlayEditor)가 함께 쓴다.
//
// 코드는 MIL-STD-2525D canonical 표(정본: app/services/infra/sidc_reference.py)를 따른다.
// 한글 라벨은 백엔드 GET /labels/units 가 정본 — 여기선 손복사하지 않고 런타임에 받아 붙인다.
// 아래 코드 목록은 "전용 글리프(lib/editor/symbols.ts:getBranchGlyph)가 있는 병과"로 한정한
// 표시 순서 + 부분집합일 뿐이다. 코드↔글리프↔토큰↔백엔드 정합은 언어 경계라 vitest 가 닿지
// 못하므로 tests/test_invariants.py(TestFrontendSidcMirror)가 강제한다.

import { useQuery } from '@tanstack/react-query'
import { fetchUnitLabels } from '@geo/api/labels'

export interface UnitOption { label: string; code: string }

export const ECHELON_CODES: string[] = [
  '12', // 분대
  '13', // 반
  '14', // 소대
  '15', // 중대
  '19', // 대 (한국군 커스텀 — 중대와 대대 사이, 캐럿 ^. 2525D 비표준, sidc_reference.py 주석 참조)
  '16', // 대대
  '17', // 연대
  '18', // 여단
  '21', // 사단
  '22', // 군단
]

export const BRANCH_CODES: string[] = [
  '121100', // 보병
  '121102', // 기보
  '120500', // 기갑
  '121300', // 정찰
  '120400', // 대전차
  '130300', // 포병
  '130301', // 자주포
  '130300:4100', // 다연장로켓포
  '130800', // 박격포병
  '130802', // 차량화 박격포
  '130300:4151', // 차량화 다연장로켓
  '130300:0051', // 차량화 포병
  '111000', // 통신
  '110200', // 민사
  '110600', // 심리전
  '151000', // 정보
  '140700', // 공병
  '140700:0900', // 전투공병
  '140700:0600', // 도하
  '163400', // 보급
  '160400', // 탄약
  '163200', // 보충
  '163600', // 수송
  '121900', // 드론
  '150504', // 전자전공격
  '150500', // 전자전지원
  '990200', // 열상장비
  '990300', // 지상감시레이더
  '990100', // 전술항공통제
  '990400', // 기동타격
  '990600', // UAV
  '990500', // 군사정찰
  '990700', // 미상
  '990800', // 로봇
  '990900', // 공격드론
  '991000', // 기관총 (커스텀 — 2525D 지상부대에 없음, 지상화기)
  '991100', // 기관포 (커스텀 — 2525D 지상부대에 없음, 지상화기)
  '992100', // 경보병 (커스텀 — 적 작전예상도 표기 '경보', 침투 부대)
  '992000', // 포병종심정찰대 (커스텀 — 표기 '포종', 정찰병·비침투)
  '992300', // 방사포 (커스텀 — 적 다연장로켓, 경로 글리프: 발사대 상자+받침다리)
  '130100', // 방공
  '130101', // 대공화기
  '120600', // 항공
  '120600:0300', // 공격헬기
  '140100', // 화생방
  '140200', // 전투지원
  '141200', // 헌병
  '141700', // 경비
  '160600', // 전투근무지원
  '160900', // 근로
  '161100', // 정비
  '161300', // 의무
  '161300:7500', // 의무후송
  '121700', // 특수
]

// 코드 목록 + 백엔드 라벨을 합쳐 드롭다운 옵션을 만든다. 라벨 로드 전(또는 실패 시)에는
// 코드 문자열을 라벨로 폴백 — 드롭다운은 항상 사용 가능하다.
export function useUnitOptions(): { echelonOptions: UnitOption[]; branchOptions: UnitOption[] } {
  const { data } = useQuery({ queryKey: ['unitLabels'], queryFn: fetchUnitLabels })
  const echelonOptions = ECHELON_CODES.map(code => ({ code, label: data?.echelon[code] ?? code }))
  const branchOptions = BRANCH_CODES.map(code => ({ code, label: data?.branch[code] ?? code }))
  return { echelonOptions, branchOptions }
}
