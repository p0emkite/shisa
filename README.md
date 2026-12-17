# RAMEN WORKS — v0.0.1

오리지널 픽셀 아트 라멘 타이쿤의 P0/P1 수직 시제품. PC/모바일 웹에서 플레이하도록 설계했다. 정식 출시판(v0.1)이 아니다.

## 실행

Node.js 22 이상 권장 (Vite 7 지원 버전). 프로젝트 루트에서:

```bash
npm ci
npm run dev
```

터미널에 표시되는 주소에서 실행한다. 배포 빌드:

```bash
npm run typecheck
npm test
npm run build
npm run preview
```

별도 배포용 오프라인 HTML은 `python scripts/make_offline_preview.py <출력파일.html>`로 생성 가능하다. 브라우저 파일 URL의 localStorage 동작은 브라우저에 따라 달라질 수 있어 개발/배포에서는 HTTP(S)를 권장한다.

## 플레이

1. 새 게임 → 재고 확인 및 구매 → 영업 시작.
2. 식권 발행 후 착석한 손님의 주문표를 선택.
3. 빈 그릇 선택 → 주문에 맞는 면을 선택 → 냄비 클릭.
4. 타이머의 초록 구간에서 냄비 다시 클릭하여 건지기.
5. 주문의 육수와 토핑을 각각 정확히 담고 서빙.
6. 식사 후 dirty 그릇을 클릭하여 세척. 2초 후 재사용 가능.
7. 영업 180초 및 최대 30초 마감 이후 정산. 재고/현금 이월 후 다음 날.
8. ESC 또는 일시정지 버튼으로 멈추기. 다른 탭/창으로 전환하면 자동 일시정지. 새로고침 후 이어하기 시 영업 중이었다면 재개 버튼.
   
쇼유 65G, 시오 70G. 정확한 시간/가격/재료는 seed에 정의되어 있다. 식권은 주문 발행 토큰으로 사용하며 수입은 서빙 수락 시 확정한다.

## AI 개발 기준

- `docs/GDD.md`: 사용자 최종 배치가 반영된 v1.2 프로젝트 기준. 원본 v1.1과 JSON 수치는 변경하지 않았으며 배치 정정 및 P1 범위를 기록.
- `src/data/ramen_game_seed_v1.0.json`: 원본 밸런스/콘텐츠.
- `src/data/seed.ts`: 참조, 원가, ID 검증.
- `src/engine/`: 순수 상태 머신, 주문/대기, 판정, 재고/경제.
- `src/storage/save.ts`: 버전, 검증, 백업, 복구.
- `src/render/`, `public/assets/original/`: 대체 가능한 독자 임시 에셋, Canvas2D 장면, 소리.
- `src/main.ts`, `src/styles.css`: 화면/입력/렌더링 (게임 규칙 직접 변경 금지).
- `tests/`: 엔진 테스트. `scripts/browser_smoke.py`: 실제 Chromium UI 테스트 및 스크린샷.
- `docs/ASSET_MANIFEST.md`, `docs/QA.md`, `CHANGELOG.md`: 에셋/검수/버전 기록.

## GitHub 연결 및 배포

개발 원격 저장소: [p0emkite/shisa](https://github.com/p0emkite/shisa). 원격 저장소에서 관리하되 공개 플레이 배포는 별도로 진행한다. CI는 push/PR에서 자동으로 typecheck, test, build를 실행한다. GitHub Pages 배포는 별도로 Pages Source를 GitHub Actions로 설정하고 **수동** workflow 실행 시 빌드 산출물을 배포하도록 준비했다. Vite `base: './'`는 프로젝트 페이지 경로에도 대응한다.

## 다음 단계

P2: 레시피 3종 추가, 커스텀/사이드, 고객 및 티어 확장, 시설 업그레이드, 장기 밸런스. P3: 외관 별도 씬, 캐릭터/애니메이션·BGM·튜토리얼, 정식 픽셀 아트 교체, 실기기 및 사용자 플레이테스트. 원작 IP 스킨은 권한 확인 후 별도 고려.
