"""pdfium 호출 직렬화 — 프로세스 단일 락.

pdfium(pypdfium2 5.12.1)은 스레드 안전하지 않다. FastAPI 는 sync 라우트를 anyio
스레드풀에서 병렬로 돌리므로, IPB 화면 한 번 로드에 `aoa-plan`·`battalion-ao`·
`blue-placement` 가 같은 OPORD PDF 를 동시에 파싱해 워커가 통째로 죽었다
(2026-07-28 격리 재현: 8스레드 동시 파싱 3/3 즉사 — SIGABRT/SIGSEGV, 락 적용 후
120회 0실패 · 파싱당 ~15ms). 크래시가 안 나는 회차에도 동시 파싱은 호출 대부분을
예외로 실패시키는데, `gazetteer._opord_text_for_situation` 이 그걸 삼켜 적 접근로·
대대 AO 가 **아무 표시 없이 빈 값**이 된다 — 크래시보다 이쪽이 조용해서 더 위험하다.

문서가 달라도 pdfium 전역 상태를 공유하므로, 락은 문서별이 아니라 **프로세스 단일 정본**이다.
pdfium 객체는 이 락 안에서 열고 **닫아야** 한다 — 자식(page·textpage)을 락 밖에 살려두면
GC 파이널라이저가 락 없이 close 를 호출해 같은 경쟁이 되살아난다.

이 모듈은 pypdfium2 를 임포트하지 않는다(컨테이너 전용 의존) — 로컬 pytest 에서도 안전하다.
"""
from __future__ import annotations

import threading

# 재진입 허용 — pdfium 헬퍼끼리 서로 부른다(diagram_anchors._wide_raster_pages →
# diagram.placed_raster). 현재 스코프는 중첩되지 않지만, 스코프를 넓히는 수정이
# 자기 자신과 교착하지 않게 RLock 으로 둔다.
pdfium_lock = threading.RLock()
