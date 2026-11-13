// 요청 오류: 응답 코드 + 화면에 그대로 보일 문구 (index.js 의 오류 처리가 500 이어도 이 문구를 보낸다).
// 모든 모듈이 이 하나를 쓴다 — index.js 가 instanceof HttpError 로 서버가 일부러 낸 오류인지 가린다
export class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
// async 처리기: Express 4 는 async 함수의 오류를 받지 못한다 — 던진 HttpError 를 오류 처리로 넘긴다
export const asyncRoute = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
