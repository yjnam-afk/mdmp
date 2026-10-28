"""VLM 지시문

MDMP 이식 — aetem app/services/opord/prompts.py 에서 TASK_ORG_SYSTEM_PROMPT · TASK_ORG_BRANCH_CUES · build_task_org_prompt · build_diagram_units_prompt 만 그대로 옮겼다(그 밖 aetem 기반 시설 의존은 없다)."""
from __future__ import annotations

TASK_ORG_SYSTEM_PROMPT = """\
당신은 한국군 군대부호(MIL-STD-2525)를 읽는 전문가다. 번호 붙은 부호 조각들을 보고 지정된 JSON 으로만 응답한다
(설명·markdown 금지). 그림에 실제로 보이는 것만 옮긴다 — 안 보이거나 불확실하면 빈 값·null, 지어내지 않는다.
"""

# 부호 안 그림 → 병과 코드 단서(편성표 그림에 자주 나오는 것만).
TASK_ORG_BRANCH_CUES = {
    "121100": "보병 — 사각형을 가르는 X자 대각선",
    "120500": "전차 — 가운데 타원(궤도)",
    "121300": "정찰 — 대각선 한 줄(/)",
    "120400": "대전차 — 위로 꺾인 꺾쇠(∧)",
    "130300": "포병 — 가운데 채운 원(●)만",
    "130301": "자주포 — 가로로 긴 캡슐(타원) 안에 채운 점",
    "130300:0051": "차량화 포병 — 채운 원 + 아래 바퀴 두 개(o─o)",
    "130800": "박격포병 — 위쪽 화살표",
    "140700": "공병 — 위 가로선에 세로줄 세 개(┬┬, 문 모양)",
    "161100": "정비 — 양쪽 괄호를 잇는 가로선 )─(",
    "161300": "의무 — 사각형을 가득 가르는 십자(+)",
    "130100": "방공 — 사각형 아래쪽에 걸친 아치(⌒)",
    "111000": "통신 — 번개(지그재그 사선)",
    "140100": "화생방 — 끝에 점이 있는 엇갈린 두 곡선",
}


# 적 편제도(빨간 마름모)에만 더하는 단서 — 아군 편성표 지시문은 aetem 그대로 둔다.
TASK_ORG_RED_CUES = {
    "130300:4100": "다연장로켓 — 채운 원(●) 위에 꺾쇠 두 개(∧∧)",
}


def build_task_org_prompt(n_chips: int, n_headings: int, n_rowheads: int = 0, side: str = "blue") -> str:
    """번호 붙은 칩 묶음 그림 1장 판독 지시문 — 운용자가 누를 때만 1회.

    n_rowheads(MDMP 추가, 기본 0 = aetem 그대로): 관계 행이 5개가 아닌 표의 첫 열 행 머리 조각 R1~Rn 도 글자로 읽힌다.
    side(MDMP 추가, 기본 'blue' = aetem 그대로): 'red' 면 부호가 빨간 마름모(적)라고 알리고 적 편제 단서를 더한다."""
    red = side == "red"
    heads = f" 소제목 글자 조각 H1~H{n_headings} 도 있다." if n_headings else ""
    rowheads = f" 표 첫 열의 행 머리 글자 조각 R1~R{n_rowheads} 도 있다(세로쓰기일 수 있다 — 읽은 차례대로 한 줄로)." if n_rowheads else ""
    shape = "빨간 마름모 부호(적) 하나와 그 왼쪽·오른쪽의 작은 글자(122mm·RPG 같은 장비 표기 포함)" if red else "부호 하나와 그 왼쪽·오른쪽의 작은 글자"
    frame = "마름모" if red else "사각형"
    cues = {**TASK_ORG_BRANCH_CUES, **TASK_ORG_RED_CUES} if red else TASK_ORG_BRANCH_CUES
    return "\n".join([
        f"이미지는 {'적 편제도' if red else '과업편성표'}에서 잘라 낸 부호 조각 {n_chips}개(빨간 번호 #1~#{n_chips})를 모은 것이다.{heads}{rowheads}",
        f"조각마다 가운데 {shape}가 있다. 부호 위 점·막대(제대 표시)는 읽지 않는다.",
        "",
        "{",
        '  "items": [',
        '    { "no": "1",                    ← 빨간 번호(#는 뺀다)',
        '      "branch": "121100",           ← 아래 병과 코드 | null',
        f'      "inner": "",                  ← 부호 {frame} 안에 쓰인 글자(GSR·TOD·MI·CSS·헌병·TACP·정찰 등), 없으면 ""',
        '      "left": "1",                  ← 부호 왼쪽 글자(부대 번호·본부 등), 없으면 ""',
        '      "right": ["-1", "3"] },       ← 부호 오른쪽 글자 줄들, 위에서 아래 순서(없으면 [])',
        '    { "no": "H1", "text": "기동타격대" }   ← 소제목 조각은 글자만',
        *(['    { "no": "R1", "text": "주요부대" }     ← 행 머리 조각도 글자만'] if n_rowheads else []),
        "  ]",
        "}",
        "",
        "병과 코드(부호 안 그림 — 마름모 안이라도 같은 그림이면 같은 코드):" if red else "병과 코드(부호 안 그림):",
        *[f"- {k}: {v}" for k, v in cues.items()],
        f"- {frame} 안이 글자뿐이면 inner 에 그 글자를 쓰고 branch 는 null. 위에 없는 그림이면 null.",
        "",
        "주의: 모든 번호를 빠짐없이 한 번씩. 글자는 보이는 그대로(괄호·하이픈 포함). 조각 밖 글자는 옮기지 않는다.",
        "JSON만 출력하라.",
    ])


def build_diagram_units_prompt(n_chips: int, n_labels: int = 0) -> str:
    """지도 그림 부호·기준점 이름표 번호판 1장 판독 지시문(FP-078 W4) — 운용자가 누를 때만 1회. 제대·위치는 묻지 않는다."""
    labels = (f" 기준점 이름표 조각 L1~L{n_labels} 도 있다 — 십자 오른쪽 위 글자(예: AA003)만 text 로." if n_labels else "")
    return "\n".join([
        f"이미지는 작전 지도 그림에서 잘라 낸 부호 조각 {n_chips}개(빨간 번호 #1~#{n_chips})를 모은 것이다.{labels}",
        "조각마다 가운데 부호 하나(파란 사각형 = 아군, 빨간 마름모 = 적)와 그 왼쪽·오른쪽의 작은 글자가 있다.",
        "부호 위 점·막대·X(제대 표시)는 읽지 않는다. 바탕 지도의 지명(마을·고지 이름)은 옮기지 않는다.",
        "",
        "{",
        '  "items": [',
        '    { "no": "1",                    ← 빨간 번호(#는 뺀다)',
        '      "branch": "121100",           ← 아래 병과 코드 | null',
        '      "inner": "",                  ← 부호 안에 쓰인 글자(GSR·TOD·MI·CSS·헌병·TACP·정찰 등), 없으면 ""',
        '      "left": "1",                  ← 부호 바로 왼쪽 글자(부대 번호), 없으면 ""',
        '      "right": ["3"] },             ← 부호 바로 오른쪽 글자 줄들(부대 번호·122RL 같은 장비 표기), 위에서 아래 순서(없으면 [])',
        '    { "no": "L1", "text": "AA003" }   ← 기준점 이름표 조각은 글자만',
        "  ]",
        "}",
        "",
        "병과 코드(부호 안 그림 — 마름모 안이라도 같은 그림이면 같은 코드):",
        *[f"- {k}: {v}" for k, v in TASK_ORG_BRANCH_CUES.items()],
        "- 부호 안이 글자뿐이면 inner 에 그 글자를 쓰고 branch 는 null. 위에 없는 그림이면 null.",
        "",
        "주의: 모든 번호를 빠짐없이 한 번씩. 글자는 보이는 그대로(괄호·하이픈 포함). 조각 밖·다른 부호의 글자는 옮기지 않는다.",
        "JSON만 출력하라.",
    ])
