// 학습자료 큐레이션 예시 데이터 (결과 공개 과제): 후보 답안마다 학습 포인트 · 선정 사유 · 전술임무과업 태그 · 상황 변수 · 교관 해설
//   우수 사례 상위 3건 · 전형적 오류 2건을 체크하고, 그 다섯 건을 학생 학습자료로 등록해 둔다 (등록 뒤 바뀐 내용 없음)
//   전형적 오류가 한 건도 없는 과제는 최저점 3건에 치명적 오류 태그와 코멘트를 붙여 오류 사례를 만든다
//   쓰던 DB 에 넣기: node src/seed/seedLearn.js (학습자료를 손대지 않은 결과 공개 과제만) · --force 는 모두 다시
import { db, run, one, now, J } from '../db.js';
import { RUBRIC_DEFAULT, PASS_INDEX, computeGrade } from '../../../shared/mdmp.js';
import { fileURLToPath } from 'node:url';

const iso = (min) => new Date(Date.now() + min * 60000).toISOString();
const DAY = 24 * 60;

// 화면 (app/web/src/screens/InstLearn.jsx) 과 같은 규칙: 분류 · 등록 확인용 서명
const gradeIndex = (score) => [96, 92, 86, 82, 78, 70, 60, 0].findIndex((x) => score >= x);
const kindOf = (c) => ((c.tags || []).length || gradeIndex(c.score) > PASS_INDEX ? 'bad' : c.candidate || gradeIndex(c.score) <= 1 ? 'good' : 'ref');
const LABEL = { good: '우수 사례', bad: '전형적 오류', ref: '참고 사례' };
const hash = (t) => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
const TAG_POINT = {
  '의도–실시 불일치': '임무분석', '필수과업 누락': '임무분석', '통제수단 미설정': '통제수단', '도/서식 간 모순': '도/서식 정합',
  '경계–주전투 연계 부재': '종심 · 지형 활용', '철수 기준 미설정': '철수 · 역습 통제', '역습 조건 미설정': '철수 · 역습 통제'
};

// 학습 포인트마다 [우수 사례 사유, 우수 사례 해설, 전형적 오류 사유, 전형적 오류 해설]
const TEXT = {
  atk: {
    '임무분석': ['필수과업과 최종상태를 분명히 적어 작전개념이 목표 확보로 바로 이어집니다.', '2단계에서 정한 최종상태가 3단계 작전개념과 7단계 지휘관 의도에 같은 말로 들어 있습니다. 단계 사이 연결을 보여 주기 좋은 예입니다.',
      '지휘관 의도에 최종상태가 없어 실시와 연결되지 않습니다.', '최종상태가 빠지면 방책 비교의 평가요소가 사라집니다. 2단계 산출물에서 최종상태부터 확인하게 합니다.'],
    '방책 차별성': ['두 방책을 하천 도하 지점과 주공 축선으로 분명히 나눴습니다.', '방책 비교표의 평가요소도 도하 지점 차이를 기준으로 잡았습니다. 방책을 나누는 기준이 비교까지 이어지는 예입니다.',
      '두 방책이 축선 이름만 다르고 부대 배치는 같습니다.', '방책을 나눌 때는 주공 위치나 기동 형태 중 하나가 달라야 합니다. 방책도 두 장을 겹쳐 보게 합니다.'],
    '전술임무과업': ['중대마다 확보, 고착, 차단 과업을 부대 배치와 맞게 줬습니다.', '조공에 고착, 주공에 확보를 주어 과업 동사와 기동이 맞습니다. 과업 동사를 고르는 근거를 설명하기 좋습니다.',
      '조공 과업을 「공격」으로만 써서 무엇을 해야 하는지 알 수 없습니다.', '「공격」은 작전 형태이고 과업이 아닙니다. 고착인지 견제인지 정하고 효과를 적게 합니다.'],
    '용어 · 부호': ['부대 부호와 통제선 이름을 교범대로 썼습니다.', '부호 크기와 제대 표시가 일정해 방책도를 처음 보는 사람도 읽을 수 있습니다.',
      '적 부대 부호를 아군 부호 모양으로 그렸습니다.', '적 부호는 마름모입니다. 부호가 틀리면 명령을 받는 쪽이 피아를 잘못 읽습니다.'],
    '통제수단': ['PL 1과 공격개시선을 워게임 사건 시점과 맞춰 뒀습니다.', '워게임 사건마다 어느 통제선을 넘는지 적혀 있어 동시통합을 설명하기 좋습니다.',
      '통제선 없이 목표만 그려 단계 전환 시점을 알 수 없습니다.', '단계를 나누는 통제선이 없으면 예비대 투입 시점도 정할 수 없습니다. 워게임 사건표와 함께 보게 합니다.'],
    '도/서식 정합': ['작전 투명도와 3항 실시 문장이 서로 맞습니다.', '투명도의 주공 축선, 목표, 통제선이 실시 문장에 같은 이름으로 나옵니다.',
      '작전 투명도의 주공 축선과 3항 실시의 주공이 서로 다릅니다.', '도/서식끼리 어긋나면 명령을 받는 쪽은 어느 것을 따라야 할지 모릅니다. 마지막에 투명도와 실시를 나란히 읽게 합니다.']
  },
  def: {
    '임무분석': ['저지해야 할 적과 고수할 지역을 분명히 적어 방어 목적이 드러납니다.', '2단계의 핵심 지형이 3단계 주방어지역 선정으로 이어집니다. 임무분석이 방책의 근거가 되는 예입니다.',
      '지휘관 의도에 방어 종료 시 상태가 없습니다.', '방어 종료 시 무엇을 지키고 있어야 하는지가 빠지면 역습과 철수 기준도 정할 수 없습니다.'],
    '종심 · 지형 활용': ['경계지대, 주방어지역, 예비대 위치를 지형에 맞춰 종심 있게 배치했습니다.', '고지와 하천을 따라 진지를 겹겹이 두어 적이 한 번에 돌파하기 어렵습니다.',
      '경계지대와 주방어지역이 붙어 있어 종심이 없습니다.', '경계부대가 물러날 공간이 없으면 주전투 전에 전투력을 잃습니다. 지형도에서 거리부터 재 보게 합니다.'],
    '전술임무과업': ['중대마다 고수, 저지, 지연 과업을 지형과 맞게 줬습니다.', '고수와 지연을 섞어 쓴 이유가 작전개념에 적혀 있습니다.',
      '모든 중대 과업을 「방어」로만 썼습니다.', '방어는 작전 형태입니다. 어느 중대가 고수하고 어느 중대가 지연하는지 나눠야 합니다.'],
    '용어 · 부호': ['진지, 장애물, 통제선 부호를 교범대로 썼습니다.', '장애물 부호에 효과(저지, 전환, 고착)가 함께 적혀 있습니다.',
      '장애물 부호에 효과 표시가 없습니다.', '장애물은 효과를 함께 써야 화력 계획과 연결됩니다.'],
    '철수 · 역습 통제': ['철수 기준과 역습 조건을 통제선과 시간으로 적었습니다.', '「적 주력이 PL 2를 넘으면」처럼 판단 기준이 구체적이라 결심수립에 쓰기 좋습니다.',
      '역습 조건이 「상황에 따라」로만 적혀 있습니다.', '역습 조건이 없으면 예비대가 언제 움직일지 아무도 모릅니다. 결심지점과 함께 정하게 합니다.'],
    '도/서식 정합': ['방어 투명도와 3항 실시가 서로 맞습니다.', '투명도의 진지 번호가 실시 문장과 장애물 계획에 같은 번호로 나옵니다.',
      '장애물 계획과 방어 투명도의 장애물 위치가 다릅니다.', '도/서식끼리 어긋나면 공병과 보병이 다른 곳을 준비합니다.']
  }
};
// 같은 학습 포인트의 두 번째 사유 (참고 사례 · 뒤쪽 우수 사례)
const ALT = {
  atk: {
    '임무분석': '명시과업과 추정과업을 나눠 적었지만 필수과업 고르는 근거가 짧습니다.',
    '방책 차별성': '두 방책의 기동 형태가 다르지만 비교표 평가요소와는 덜 연결됩니다.',
    '전술임무과업': '과업 동사는 맞지만 과업마다 기대 효과가 빠져 있습니다.',
    '용어 · 부호': '부호는 맞지만 통제선 이름이 투명도와 실시에서 조금 다릅니다.',
    '통제수단': '통제선은 있지만 워게임 사건 시점과 맞춰 보지 않았습니다.',
    '도/서식 정합': '투명도와 실시는 맞지만 화력 계획의 표적 번호가 하나 빠져 있습니다.'
  },
  def: {
    '임무분석': '핵심 지형은 찾았지만 방어 종료 시 상태가 짧게만 적혀 있습니다.',
    '종심 · 지형 활용': '종심은 있지만 예비대 위치가 역습 축선과 멉니다.',
    '전술임무과업': '과업 동사는 맞지만 지연 과업의 시간 기준이 없습니다.',
    '용어 · 부호': '부호는 맞지만 진지 번호가 투명도와 실시에서 다릅니다.',
    '철수 · 역습 통제': '철수 기준은 있지만 역습 조건이 시간으로만 적혀 있습니다.',
    '도/서식 정합': '투명도와 실시는 맞지만 장애물 계획 번호 하나가 빠져 있습니다.'
  }
};
const TMT = { atk: ['확보', '고착', '돌파', '격멸', '차단', '점령', '추격'], def: ['고수', '저지', '지연', '차단', '역습', '방어', '확보'] };
const VARS = {
  atk: ['예비대 1개 중대가 줄면 조공을 고착에 집중하고 주공 축선은 그대로 둡니다.', '목표 1이 북쪽 고지로 바뀌면 도하 지점을 B1으로 옮겨야 합니다.', '포병 지원이 절반으로 줄면 돌파 시점을 야간으로 늦춥니다.', ''],
  def: ['적 주공이 남쪽 축선으로 오면 역습 부대 집결지를 2번 진지 뒤로 옮깁니다.', '경계지대 깊이가 3km로 줄면 철수 기준을 PL 2로 앞당깁니다.', '공병 지원이 없으면 장애물을 주방어지역 앞 한 줄로 줄입니다.', '']
};
const BAD_COMMENT = '보완할 점: 지휘관 의도의 최종상태가 실시와 연결되지 않음. 통제선과 도/서식을 다시 맞출 것.';

export function seedLearnSample(tid, type, { force = false } = {}) {
  const t = type === 'def' ? 'def' : 'atk';
  const rubric = RUBRIC_DEFAULT[t];
  const P = Object.keys(TEXT[t]);
  const old = one('SELECT data FROM learn WHERE task_id = ?', tid);
  if (old && !force && JSON.parse(old.data || '{}').items) return false; // 교관이 손댄 학습자료는 두고
  const q = () => db.prepare("SELECT s.id, s.code, s.submitted_at, g.id gid, g.scores, g.tags, g.comment, g.annotations, g.candidate FROM submissions s JOIN grades g ON g.submission_id = s.id AND g.kind = 'first' WHERE s.task_id = ? AND s.is_key = 0 AND s.status = 'submitted' AND g.done = 1").all(tid)
    .map((r) => { const scores = JSON.parse(r.scores), tags = JSON.parse(r.tags), res = computeGrade(scores, tags, rubric.areas); return { ...r, scores, tags, annotations: JSON.parse(r.annotations), candidate: !!r.candidate, score: res.total, grade: res.grade }; })
    .sort((a, b) => b.score - a.score);
  let rows = q();
  if (rows.length < 4) return false;
  // 전형적 오류가 3건이 안 되면 오류 아닌 최저점 답안에 치명적 오류 태그를 붙여 채운다
  const lack = 3 - rows.filter((r) => kindOf(r) === 'bad').length;
  if (lack > 0) {
    rows.filter((r) => kindOf(r) !== 'bad').slice(-lack).forEach((r, i) => run('UPDATE grades SET tags = ?, comment = ? WHERE id = ?', J([rubric.fatal[i % rubric.fatal.length]]), BAD_COMMENT, r.gid));
    rows = q();
  }
  const items = {}, n = { good: 0, bad: 0, ref: 0 };
  for (const r of rows) {
    const k = kindOf(r), i = n[k]++;
    const tagPts = r.tags.map((x) => TAG_POINT[x]).filter((p) => P.includes(p));
    const main = k === 'bad' ? tagPts[0] || P[(i * 2 + 1) % P.length] : P[(i * 2) % P.length];
    const extra = P[(P.indexOf(main) + 3) % P.length];
    const [gr, gn, br, bn] = TEXT[t][main];
    if (k === 'good') items[r.id] = { on: i < 3, points: i % 2 ? [main] : [main, extra], reason: i < P.length ? gr : ALT[t][main], tmt: [TMT[t][i % 7], TMT[t][(i + 2) % 7]], vars: VARS[t][i % 4], note: i < 3 ? gn : '' };
    else if (k === 'bad') items[r.id] = { on: i < 2, points: [main], reason: br, tmt: [TMT[t][(i + 1) % 7]], vars: i < 2 ? VARS[t][(i + 1) % 4] : '', note: i < 4 ? bn : '' };
    else items[r.id] = { on: false, points: i % 3 === 2 ? [] : [main], reason: i % 3 === 2 ? '' : ALT[t][main], tmt: [], vars: '', note: '' };
  }
  // 학생 학습자료 = 체크한 답안 (화면의 등록과 같은 모양 · 같은 서명이라 「갱신」 안내가 뜨지 않는다)
  const opt = [true, true, true], scope = 1;
  const mapOf = (sid) => {
    const m = {};
    for (const o of db.prepare("SELECT layer, shapes, layers FROM overlays WHERE submission_id = ? AND coa IN ('1', 'common') ORDER BY version").all(sid)) m[o.layer] = { shapes: JSON.parse(o.shapes || '[]'), layers: JSON.parse(o.layers || '[]') };
    return m;
  };
  const book = rows.filter((r) => items[r.id].on).map((r) => {
    const it = items[r.id];
    const x = { id: r.id, code: r.code, score: r.score, grade: r.grade, kind: LABEL[kindOf(r)], points: it.points, reason: it.reason, tmt: it.tmt, vars: it.vars, note: it.note, scores: r.scores, tags: r.tags, comment: r.comment, annotations: r.annotations };
    x.sig = hash(JSON.stringify([x, opt, scope]));
    return { ...x, coa: '1', map: mapOf(r.id), submittedAt: r.submitted_at };
  });
  const good = rows.find((r) => kindOf(r) === 'good'), bad = rows.find((r) => kindOf(r) === 'bad');
  const data = { items, book, bookScope: scope, bookOpt: opt, opt, scope, a: good?.id ?? null, b: bad?.id ?? null, cur: good?.id ?? null };
  if (old) run('UPDATE learn SET data = ?, registered_by = COALESCE(registered_by, 101), registered_at = COALESCE(registered_at, ?), updated_at = ? WHERE task_id = ?', J(data), iso(-7 * DAY), now(), tid);
  else run('INSERT INTO learn (task_id, data, registered_by, registered_at, updated_at) VALUES (?, ?, 101, ?, ?)', tid, J(data), iso(-7 * DAY), now());
  return true;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const force = process.argv.includes('--force');
  let done = 0;
  for (const t of db.prepare("SELECT id, type FROM tasks WHERE status = 'released'").all()) if (seedLearnSample(t.id, t.type, { force })) done++;
  console.log(`학습자료 예시: 결과 공개 과제 ${done}개에 넣음`);
}
