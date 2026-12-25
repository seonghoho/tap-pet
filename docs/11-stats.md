# 통계 보기

목표는 하나다: 사람들이 **어디서 그만두는지** 보고 다음에 고칠 곳을 정하는 것. 이벤트 목록은 `docs/06-analytics-events.md`에 있다.

## 1. 켜기 (한 번만, 운영자가 직접)

1. [PostHog](https://posthog.com)에 가입하고 프로젝트를 만든다.
2. 프로젝트 설정에서 **Project API key**(`phc_`로 시작)와 **Project ID**(숫자)를 확인한다.
3. Vercel 프로젝트 → Settings → Environment Variables의 Production에 넣는다.
   - `NUXT_PUBLIC_POSTHOG_KEY`: `phc_`로 시작하는 키
   - `NUXT_PUBLIC_POSTHOG_HOST`: 미국 서버면 `https://us.i.posthog.com`, 유럽 서버면 `https://eu.i.posthog.com`
4. 다시 배포한다. 키는 빌드할 때 들어가므로 환경 변수만 바꾸면 켜지지 않는다.
5. 게임을 열어 친구를 만들고 한 번 돌본 뒤, PostHog의 Activity에 `tab_pet_pet_created`와 `tab_pet_care_performed`가 보이는지 확인한다. 광고 차단기가 켜져 있으면 보이지 않는다.

켜기 전에 `public/privacy.html`의 PostHog 항목이 고른 서버와 맞는지 확인한다.

## 2. 대시보드 만들기 (명령 한 번)

1. PostHog의 개인 설정 → Personal API keys에서 키를 만든다. 권한은 `dashboard:write`와 `insight:write` 둘만 준다. `phx_`로 시작한다.
2. 내 컴퓨터의 저장소 폴더에 있는 `.env`에 적는다. 이 파일은 저장소에 올라가지 않는다. 이 키는 Vercel에 넣지 않는다.

   ```
   POSTHOG_PERSONAL_API_KEY=phx_...
   POSTHOG_PROJECT_ID=12345
   NUXT_PUBLIC_POSTHOG_HOST=https://us.i.posthog.com
   ```
3. `npm run stats:dashboard`를 실행하면 "Tab Pet 한눈에" 대시보드가 생기고 주소가 나온다.

다시 실행하면 같은 이름의 그래프를 고친다. 이 명령이 만든 그래프를 PostHog에서 직접 고쳤다면 되돌아가므로, 바꿀 때는 이름을 달리해 복사한다. 끝나면 키를 지워도 된다.

## 3. 읽는 법

위에서부터 본다. 앞이 새면 뒤를 고쳐도 소용이 없다. 기준은 `docs/09-beta-plan.md`의 어림값이고, 실제 숫자가 쌓이면 바꾼다.

| 그래프 | 볼 숫자 | 낮으면 먼저 볼 것 |
| --- | --- | --- |
| 1. 하루 이용자 | 연 사람 중 돌본 사람 | 들어왔을 때 할 일이 보이는지 |
| 2. 첫 1분 | 친구를 고른 사람 → 처음 돌봄 60% | 가장 많이 줄어드는 칸 (고르기 전이면 첫 화면과 로딩 시간) |
| 3. 둘째 날 | 25% | 첫날 끝에 내일 받을 선물이 눈에 띄는지, 알림을 켜는 비율 |
| 4. 7일째까지 | 어느 칸에서 가장 많이 줄어드는지 | 그 사이에 받을 것이 있는지 |
| 5. 다시 오는 사람 | Day 1 25%, Day 7 10% | Day 1이 낮으면 3번, Day 7만 낮으면 4번 |
| 6. 친구가 친구를 부르는지 | 보낸 사람이 있는데 시작한 사람이 없는지 | 링크를 눌렀을 때의 첫 화면 |
| 7. 돌봄 횟수가 모자란 사람 | 30% 이상이면 | `constants/pet.ts`의 횟수를 늘림 |
| 8. 간식 받기를 한 사람 | 비율의 변화 | 게임 버튼이 보이는지 |
| 9. 구매 | 꾸미기 → 결제창 3%, 결제창 → 구매 70% | 가격, 결제 흐름 |

## 4. 숫자를 믿기 전에

- 한 칸에 100명이 안 되면 비율이 크게 흔들린다. 그때는 방향만 본다.
- 사람은 브라우저로 센다. 휴대폰과 PC를 같이 쓰면 두 명, 브라우저 데이터를 지우면 새 사람이다.
- 통계를 끈 사람과 광고 차단기를 쓰는 사람은 빠진다. 실제보다 적게 나온다.
- 대시보드는 실제 사이트(`app_env = production`)만 센다. Vercel의 미리보기 배포는 `staging`으로 표시된다.
- 둘째 날 선물(3번)과 연속 돌봄 선물(4번)은 기능이 나온 뒤에 온 사람부터 뜻이 있다.
