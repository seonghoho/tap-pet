# Tab Pet 이벤트 계측

코드의 단일 소스는 `composables/useAnalytics.ts`의 `AnalyticsEvents` 타입이다. 이벤트를 추가하거나 이름을 바꿀 때는 이 문서와 타입을 함께 고친다.

## 전송 방식

- PostHog 키를 넣으면 `plugins/observability.client.ts`가 아래 CustomEvent를 받아 보낸다. 켜는 순서와 대시보드는 `docs/11-stats.md`. `trackEvent()` 자체는 다음 두 곳으로만 보낸다.
  - `window.dataLayer`가 있으면 `{ event: 'tab_pet_<name>', ...props }`를 push (GTM/GA4 연동용)
  - 항상 `window`에 `tabpet:analytics` CustomEvent를 발생 (다른 SDK가 구독 가능)
- 개발 모드에서는 `console.debug('[analytics]', payload)`로 확인할 수 있다.
- 개인 정보(펫 이름, 백업 코드, 커스텀 제목 문구)는 보내지 않는다. `pet_created.custom_name`도 이름을 바꿨는지 여부만 보낸다.

## 핵심 지표

| 지표 | 정의 | 사용하는 이벤트 |
| --- | --- | --- |
| North star: 주간 돌봄 일수 | 사용자당 7일 중 `care_performed`가 1회 이상 있는 날 수 | `care_performed` |
| D1 / D7 리텐션 | `pet_created` 다음 날 / 7일째에 `care_performed` 또는 `return_visit` | `pet_created`, `care_performed`, `return_visit` |
| 첫 돌봄 전환율 | `pet_created` 후 10분 안에 `care_performed` | `pet_created`, `care_performed` |
| 위장 모드 선호 | `pet_created.title_mode`, `title_mode_changed` 비율 | |
| 제한 마찰 | 세션당 `care_limit_reached` 비율, 그중 `care_recharge_used` 비율 | |
| 바이럴 계수 (K) | 공유 1건당 `pet_created(source=invite)` 수 × 활성 사용자당 공유 수 | `share_card_created`, `invite_landed`, `pet_created` |
| 도전장 전환 | `challenge_landed` → `game_started(source=challenge)` 비율, `game_started` 중 `again` 비율 | |
| 설치·알림 효과 | `app_opened` 한 사용자의 D7 재방문율을 나머지와 비교 | `app_installed`, `app_opened`, `notifications_toggled` |
| 시즌 이벤트 참여 | 이벤트 기간 활성 사용자 중 `season_stamp` 1개 이상 비율, 1개 → 5개 완주율, 이벤트 밖 기간과 재방문율 비교 | `season_stamp` |
| 구매 전환 | `checkout_started` → `purchase_completed` 비율, 상점 노출 대비 구매율 | `shop_viewed`, `checkout_started`, `purchase_completed` |

## 첫 주 퍼널

1. 랜딩 (페이지뷰, 호스팅 분석 도구)
2. `pet_created`
3. 첫 `care_performed`, 이어서 `welcome_step(done=gift)`와 첫 `decor_bought`
4. `pin_tip_dismissed` (탭 고정 안내를 읽음)
5. 다음 날 `return_visit` 또는 `care_performed`, 약속한 선물 `tomorrow_gift_opened`
6. `streak_extended` (days ≥ 3)

## 이벤트 목록

| 이벤트 | 속성 | 언제 |
| --- | --- | --- |
| `pet_created` | `species`, `title_mode`, `custom_name`, `source` (`invite`/`direct`), `invited_same_species` | 온보딩에서 "같이 살기 시작" |
| `invite_landed` | `species`, `has_pet` | 친구 카드 링크(`/invite/<친구>?ref=share&pet=`)로 들어옴 |
| `care_performed` | `action`, `recommended`, `level` | 돌봄 횟수가 실제로 차감된 돌봄 |
| `care_limit_reached` | `level` | 돌봄 직후 남은 횟수가 0이 됨 |
| `care_recharge_used` | – | 하루 한 번 충전을 실제로 사용 |
| `daily_goal_claimed` | `streak`, `goal`, `all` (셋을 다 받았는지) | 오늘의 목표 하나의 보상 수령 |
| `friend_invited` | `species`, `friends`, `coins_left` | 코인으로 새 친구를 데려옴. `friends`는 이제 함께 사는 수 |
| `friend_called` | `species`, `friends` | 쉬던 친구를 불러 바꿔 돌봄 |
| `photo_taken` | `view` (`near`/`island`), `result` (`kept`/`full`/`failed`) | 섬 사진을 찍음. `result`는 앨범에 남았는지. 사진은 보내지 않음 |
| `photo_shared` | `result` (`shared`/`downloaded`), `source` (`camera`/`album`) | 섬 사진을 공유하거나 저장함 |
| `album_opened` | `memories` | 추억 앨범을 엶. `memories`는 모인 추억 수 |
| `decor_bought` | `item`, `coins_left` | 코인으로 섬 물건을 삼 |
| `island_shared` | `result` (`shared`/`copied`), `source` (`closet`/`visit`) | 섬 구경 링크를 보냄 |
| `island_visited` | `has_pet`, `gift` | 섬 구경 링크로 들어옴. `gift`는 하루 한 번 코인을 받았는지 |
| `welcome_step` | `done` (`pat`/`care`/`gift`/`game`) | 새 친구와의 첫 몇 분에서 한 단계를 마침. `game`은 선물을 연 뒤 놀자는 말을 듣고 게임을 엶. 돌봄을 먼저 하면 `pat`은 없음 |
| `tomorrow_gift_opened` | `streak` | 첫날 약속한 선물을 다음 날 이후에 엶 |
| `season_stamp` | `season`, `stamps` | 시즌 이벤트 중 그날 첫 돌봄으로 도장을 받음 (3개: 장식, 5개: 옷) |
| `streak_gift` | `days`, `gift` (물건 id/`coins`) | 연속 돌봄 선물을 받음 (3·7·14·30·50·100일, 친구마다 한 번씩) |
| `streak_extended` | `days` | 연속 돌봄 일수가 2일 이상으로 늘어남 |
| `return_visit` | `bucket`, `status` | 30분 이상 비운 뒤 복귀해 복귀 리포트가 뜸 |
| `title_mode_changed` | `mode` | 탭 제목 모드 변경 (온보딩/설정) |
| `notifications_toggled` | `enabled` | 알림 설정을 켜거나 끔 (권한 허용 후) |
| `notification_shown` | `status` | 브라우저 알림을 실제로 띄움 |
| `share_card_created` | `result` (`shared`/`downloaded`), `format` (`video`/`photo`), `source` (`panel`/`celebration`/`challenge`/`friends`) | 친구 카드 공유 또는 저장 |
| `celebration_shown` | `kind` (`level`/`streak`/`season`/`friend`), `value` | 레벨 업 또는 연속 돌봄 3·7·14·30·50·100일, 새 친구 축하 카드 |
| `backup_exported` | – | 백업 코드 복사 성공 |
| `backup_imported` | `ok` | 백업 코드 불러오기 시도 |
| `pin_tip_dismissed` | `tip` (`install`/`notify`/`send`/`pin`) | 홈 화면 설치, 알림, PC로 보내기, 탭 고정 안내를 닫음 (알림은 답한 뒤에도) |
| `install_prompted` | `result` (`accepted`/`dismissed`) | 브라우저의 설치 창에 답함 (아이폰은 이 창이 없음) |
| `app_installed` | – | 홈 화면에 설치됨 (아이폰은 알 수 없음) |
| `app_opened` | `from` (`homescreen`/`push`) | 홈 화면 아이콘이나 알림을 눌러 새로 엶 |
| `send_to_desktop` | `result` (`shared`/`copied`) | 휴대폰에서 "PC로 링크 보내기" |
| `pet_patted` | – | 페이지를 연 뒤 처음 펫을 쓰다듬음 (방문당 1회) |
| `shop_viewed` | `source` (`closet`) | 꾸미기 창(옷 입혀보기 + 상점)을 엶 |
| `game_started` | `game` (`snack`/`rope`/`song`), `source` (`home`/`weekly`/`challenge`/`again`) | 미니게임 한 판 시작 (`weekly`는 이번 주 도전) |
| `game_finished` | `game`, `score`, `best`, `rival` (`none`/`won`/`lost`/`draw`), `weekly_stars` (이번 주 도전일 때 0~3) | 한 판을 끝까지 함 (중간에 나가면 없음) |
| `challenge_landed` | `has_pet` | 친구의 도전장 링크로 들어옴 |
| `sound_toggled` | `enabled` | 소리를 켜거나 끔 |
| `outfit_tried` | `outfit` | 옷 팩 없이 옷을 입혀봄 |
| `checkout_started` | `product` | 토스 결제창을 열기 직전 |
| `purchase_completed` | `product`, `amount` | 서버 승인 후 구매 기록 저장 |
| `purchase_failed` | `code` | 결제 실패 또는 승인 실패 (사용자 취소 제외) |
| `purchase_restored` | `ok` | 주문번호로 구매 복원 시도 |
| `outfit_changed` | `outfit` | 옷 입히기 변경 |
| `feedback_sent` | `way` (`mail`/`link`/`copy`) | 설정의 의견 보내기를 누름. 쓴 글은 보내지 않음 |
| `speed_measured` | `moment` (`start`/`later`), `fps`, `slow_ms`, `device` (`phone`/`computer`), `quality`, `lighter`, `mates` | 섬을 10초 동안 그린 속도. 한 번 열 때 많아야 두 번: 5초가 지난 뒤(`start`)와 3분이 지난 뒤(`later`). `slow_ms`는 느린 5% 장면의 길이, `lighter`는 자동으로 가벼워진 단계(0~3), `mates`는 곁에 쉬는 친구 수. 그래픽카드 이름은 보내지 않음 |
