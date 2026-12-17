# 임시 에셋 등록

`public/assets/original/`의 18개 PNG는 이 프로젝트에서 Python/Pillow로 직접 만든 오리지널 임시 스프라이트다. 원작 캐릭터/게임 에셋, 원본 상품 사진, 라이선스 미확인 이미지나 음원을 사용하지 않았다.

- 9 재료: `noodle_medium`, `noodle_thin`, `broth_shoyu`, `broth_shio`, `chashu`, `menma`, `scallion`, `egg`, `nori`
- 2 완성 라멘: `shoyu`, `shio`
- 6 손님 임시 스킨: `guest_*`
- 1 조리 점원: `chef`
- 매장 배치는 `src/render/pixelScene.ts` 독립 렌더러. 정식 배경/가구 atlas로 교체 가능.
- 효과음: `src/render/audio.ts` Web Audio 합성. 외부 음악 없음.
- 생성 원본: `scripts/make_placeholder_art.py`. 스킨 교체는 동일 asset ID를 유지하거나 `src/render/assets.ts` 매핑을 갱신한다. 규칙/경제 코드는 변경하지 않는다.

정식 2D 픽셀 아트의 구체적 규격·모듈별 애니메이션·외관·점주 역할은 GDD의 P3 범위를 따른다. 이 임시 스프라이트는 최종 수준 품질을 의미하지 않는다.

## v0.0.2 이동형 화면
기존 PNG 재료·라멘·손님 스프라이트의 asset ID와 경로를 유지한다. `src/render/kitchenScene.ts`는 독자적인 640×400 논리 픽셀 매장, 시설, 보유 그릇 합성, 방향별 플레이어 및 걷기 프레임을 Canvas2D로 렌더링한다. `src/engine/kitchenLayout.ts`의 좌표와 물리 판정이 매장에 대응하며 정식 아트 교체 시 좌표 계약을 유지하거나 함께 수정한다. 원작 그림·기존 게임 에셋 미사용.
