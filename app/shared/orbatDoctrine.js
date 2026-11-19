// 교리 예하편제 — aetem app/config/orbat_doctrine.yaml (ATP 7-100.2, North Korean Tactics 2020)의 적 (red) 템플릿을 옮긴 것.
// 명령서가 적을 상급 제대명 (「151연대」)으로만 부르고 예하 편제는 쓰지 않는 관례를 메운다 — 결정론적 (지어내지 않음), 행마다
// source: 'doctrine'. key = 제대 · 병과 (보병연대 · 보병대대 · 보병중대 · 포병대대 · 박격포대대). weapons = 부대 하나의 주요 화기.
export const DOCTRINE = {
  '연대/보병': [
    { echelon: '대대', branch: '보병', count: 3, label: '보병대대' },
    { echelon: '대대', branch: '포병', count: 1, label: '포병대대(122mm)', weapons: { '122mm 자주포': 18 } },
    { echelon: '대대', branch: '박격포', count: 1, label: '박격포대대(120mm)', weapons: { '120mm 박격포': 18 } },
    { echelon: '중대', branch: '포병', count: 1, label: '방사포중대(107mm)', weapons: { '107mm 방사포': 9 } },
    { echelon: '중대', branch: '대전차', count: 1, label: '대전차포중대(76.2mm)', weapons: { '76.2mm 대전차포': 6 } },
    { echelon: '중대', branch: '대전차', count: 1, label: '대전차중대(AT-3/RPG)', weapons: { 'AT-3': 12, 'RPG-7': 12 } },
    { echelon: '중대', branch: '공병', count: 1, label: '공병중대' },
    { echelon: '중대', branch: '통신', count: 1, label: '통신중대' },
    { echelon: '소대', branch: '정찰', count: 1, label: '정찰소대' },
    { echelon: '소대', branch: '방공', count: 1, label: '방공소대(SA-7b)', weapons: { 'SA-7b': 12 } },
    { echelon: '소대', branch: '화학', count: 1, label: '화학소대' },
  ],
  '대대/보병': [
    { echelon: '중대', branch: '보병', count: 3, label: '보병중대' },
    { echelon: '중대', branch: '박격포', count: 1, label: '박격포중대(82mm)', weapons: { '82mm 박격포': 9 } },
    { echelon: '중대', branch: '방공', count: 1, label: '대공중대(14.5mm)', weapons: { '14.5mm 고사총': 9 } },
    { echelon: '소대', branch: '대전차', count: 1, label: '무반동총소대(82mm)', weapons: { '82mm 무반동총': 4 } },
    { echelon: '소대', branch: '박격포', count: 1, label: '자동유탄소대(30mm)', weapons: { 'AGS-17': 6 } },
    { echelon: '소대', branch: '통신', count: 1, label: '통신소대' },
  ],
  '중대/보병': [{ echelon: '소대', branch: '보병', count: 3, label: '소총소대', weapons: { '88식 보총': 25, 'RPG-7': 6 } }],
  '대대/포병': [{ echelon: '중대', branch: '포병', count: 3, label: '포병중대(포대)', weapons: { '122mm 자주포': 6 } }],
  '대대/박격포': [{ echelon: '중대', branch: '박격포', count: 3, label: '박격포중대(120mm)', weapons: { '120mm 박격포': 6 } }],
};
// 부대 이름 → 병과 (없으면 보병)
export const branchOf = (name) => (/전차|기갑/.test(name) ? '전차' : /박격포/.test(name) ? '박격포' : /포병|사포|포대|방사포/.test(name) ? '포병' : /대전차/.test(name) ? '대전차' : /공병/.test(name) ? '공병' : '보병');
export const weaponsText = (w) => Object.entries(w || {}).map(([k, n]) => `${k} ${n}`).join(' · ');

// 교리 편제 펼치기 (aetem ipb_seed.doctrine_forest 와 같은 규칙 — 사용자 2026-11-19 「교리에 나오는 적 편제를 넣는거 아냐?」 · 「aetem 한번 봐볼래?」):
//   주력 (비고 「주력」 · 없으면 상급 아래 첫 연대 · 대대) 아래에 ATP 7-100.2 표준편제 — 지휘 줄기 (보병대대 → 보병중대 → 소총소대) 는 끝까지,
//   지원대대 (포병 · 박격포) 는 한 단계 (포대 ×3 등). 명령서에서 읽은 부대 (상급 · 배속) 는 그대로 · 교리 줄은 source 'doctrine' (「교리」 표시).
//   이미 교리 줄이 있으면 그대로 돌려준다 (교관이 고친 편제를 덮지 않게)
export function expandDoctrine(oob) {
  const L = Array.isArray(oob) ? oob.map((x) => ({ ...x })) : [];
  if (!L.length || L.some((x) => x.source === 'doctrine')) return L;
  const key = (u) => `${u.echelon}/${branchOf(u.unit || '')}`;
  const can = (u) => ['연대', '대대'].includes(u.echelon) && DOCTRINE[key(u)];
  let i = L.findIndex((u) => /주력/.test(u.note || '') && can(u));
  if (i < 0) i = L.findIndex((u) => (u.depth || 0) > 0 && can(u));
  if (i < 0) i = L.findIndex(can);
  if (i < 0) return L;
  const kids = (echelon, branch, depth, level) => {
    const out = [];
    for (const c of DOCTRINE[`${echelon}/${branch}`] || []) {
      out.push({ unit: c.label, echelon: c.echelon, count: c.count, note: weaponsText(c.weapons), depth: Math.min(4, depth), source: 'doctrine' });
      const sub = DOCTRINE[`${c.echelon}/${c.branch}`];
      const command = c.branch === '보병', support = level === 0 && ['포병', '박격포'].includes(c.branch);
      if (sub && (command || support) && depth < 4) out.push(...kids(c.echelon, c.branch, depth + 1, level + 1));
    }
    return out;
  };
  const root = L[i], d0 = root.depth || 0;
  let end = i + 1; while (end < L.length && (L[end].depth || 0) > d0) end++; // 배속 부대 (명령서) 뒤에
  L.splice(end, 0, ...kids(root.echelon, branchOf(root.unit || ''), d0 + 1, 0));
  return L;
}
