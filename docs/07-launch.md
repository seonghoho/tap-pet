# 출시 준비

## 1. 계정과 키 (운영자가 직접)

| 서비스 | 할 일 | 넣을 값 |
| --- | --- | --- |
| PostHog | 프로젝트 생성 (사용자가 한국이면 US/EU 아무 곳이나 가능, EU 사용자 비중이 크면 EU) | `NUXT_PUBLIC_POSTHOG_KEY`, `NUXT_PUBLIC_POSTHOG_HOST` |
| Sentry | Vue 프로젝트 생성 | `NUXT_PUBLIC_SENTRY_DSN` |
| 도메인 | 배포 주소 확정 | `NUXT_PUBLIC_SITE_URL` |
| 토스페이먼츠 | 가맹점 가입 → 개발자센터에서 API 키 확인 (먼저 `test_` 키로 확인) | `NUXT_PUBLIC_TOSS_CLIENT_KEY`, `NUXT_TOSS_SECRET_KEY` |
| 닫아둔 동안의 알림 | 아래 6번 | `NUXT_PUBLIC_PUSH_KEY`, `NUXT_PUSH_PRIVATE_KEY`, `NUXT_PUSH_CONTACT`, `CRON_SECRET` |
| 구매 영수증 서명 | 아무 긴 무작위 문자열 (`openssl rand -base64 32`) | `NUXT_PURCHASE_SIGNING_SECRET` |

키가 비어 있으면 해당 기능은 꺼진 채로 동작한다. 로컬 개발은 아무 키 없이 된다.

## 2. 배포

Nuxt 기본 출력(`nuxt build` → `.output/`)을 그대로 쓴다. 결제 승인이 서버 라우트(`/api/purchases/*`)에서 일어나므로 정적 배포(`nuxt generate`)는 쓰지 않는다. Vercel·Netlify는 Nuxt를 자동 인식하므로 저장소 연결 후 위 환경 변수만 넣으면 된다.

```bash
npm ci
npm run test
npm run lint
npm run build
```

## 3. 배포 후 확인

- [x] `/privacy.html`에서 운영자 이름과 연락 이메일(노란 표시)을 채웠는지
- [ ] 카카오톡·슬랙에 주소와 친구 링크(`/invite/cat`, `/dare/cat`, `/island/cat`)를 붙였을 때 각각의 미리보기 이미지가 뜨는지 (카카오 캐시는 [공유 디버거](https://developers.kakao.com/tool/debugger/sharing)에서 초기화)
- [ ] PostHog Activity에 `tab_pet_pet_created`가 들어오는지, `app_env`가 `production`인지 (켜는 순서: `docs/11-stats.md`)
- [ ] 설정에서 "익명 사용 통계 보내기"를 끄면 이벤트가 멈추는지
- [ ] Sentry에 테스트 오류가 잡히는지 (브라우저 콘솔에서 `setTimeout(() => { throw new Error('sentry check') })`)
- [ ] 휴대폰에서 친구 카드 공유 창이 뜨는지

## 4. 결제 (토스페이먼츠)

흐름: 상점에서 구매 → 토스 결제창 → `/?purchase=success`로 복귀 → 서버가 `POST /v1/payments/confirm`로 승인 → 서명된 구매 기록을 브라우저에 저장.

- 가격은 `constants/shop.ts`가 기준이다. 서버는 주문번호에서 상품을 찾아 그 가격과 결제 금액을 비교하므로, 브라우저에서 금액을 바꿔도 승인되지 않는다.
- 계정이 없으므로 구매 기록은 브라우저와 백업 코드에 담긴다. 기록이 사라지면 상점의 "구매 복원"에 주문번호를 넣으면 서버가 토스에 결제 상태를 조회해 다시 발급한다.
- 키가 비어 있으면 상점은 "준비 중"으로 보이고 결제 버튼이 꺼진다.

테스트 키로 확인할 것:
- [ ] 꾸미기 팩 구매 → 복귀 후 "구매 완료" 알림, 설정에 "옷 입히기"가 생기는지
- [ ] 결제창에서 취소 → 오류 알림 없이 그대로인지
- [ ] 성공 페이지를 새로고침해도 한 번만 승인되는지
- [ ] 브라우저 데이터를 지운 뒤 주문번호로 복원되는지
- [ ] 토스 개발자센터에서 결제 내역과 금액이 맞는지

## 5. 광고

사이드바 디스플레이 광고(AdSense)는 제거했다. 업무 탭처럼 보이는 화면에 광고가 뜨면 위장이 깨지기 때문이다. `public/ads.txt`는 추후 보상형 광고를 쓸 경우를 위해 남겨 두었다.

## 6. 홈 화면 설치와 알림

키 없이 되는 것: 홈 화면 설치(안드로이드는 버튼, 아이폰은 안내), 네트워크 없이 열기, 게임이 뒤에 켜져 있는 동안의 알림.

게임을 닫아둔 동안에도 알림을 보내려면 서버가 "언제 부를지"를 기억해야 한다. 켜는 순서:

1. `npm run push:keys`를 실행해 나온 두 줄을 Vercel 환경 변수에 넣는다. 한 번 정하면 바꾸지 않는다. 바꾸면 모두가 게임을 한 번 다시 열어야 알림이 이어진다.
2. `NUXT_PUSH_CONTACT`에 `mailto:` 주소를 넣는다. 문제가 생겼을 때 Google·Apple이 연락하는 곳이다.
3. Vercel 프로젝트의 Storage에서 Upstash Redis를 만들어 연결한다. `KV_REST_API_URL`, `KV_REST_API_TOKEN`이 자동으로 들어간다.
4. `CRON_SECRET`에 긴 무작위 문자열을 넣는다 (`openssl rand -base64 32`).
5. `public/privacy.html` 4번 항목이 실제 운영과 맞는지, 시행일을 확인한다. 바뀌면 7일 전에 알리기로 되어 있다.
6. 다시 배포한다. 공개 키는 빌드할 때 들어가므로 환경 변수만 바꾸면 켜지지 않는다.

보내는 시각: 무료 요금제는 하루 한 번만 실행할 수 있어 한국 시간 저녁 7시쯤 모아 보낸다. 유료 요금제에서 `NUXT_PUSH_SCHEDULE`을 `0 * * * *`로 바꾸면 친구마다 배고파진 시각에 맞춰 보낸다(받는 사람의 밤 10시~아침 9시는 피한다). 하루 한 번으로 두면 다른 시간대 이용자는 밤에 받을 수 있다.

서버에 남는 것은 브라우저가 준 알림 주소와 보낼 시각뿐이다. 이름과 문구는 기기에 있고, 보내고 나면 지운다.

확인할 것:
- [ ] 안드로이드 크롬에서 설치하고, 알림을 켜고, 닫은 뒤 알림이 오는지 (`/api/push/send`를 `Authorization: Bearer <CRON_SECRET>`로 직접 불러 볼 수 있지만, 가장 이른 시각이 떠난 뒤 3시간이다)
- [ ] 아이폰에서 홈 화면에 추가하고, 코드로 친구를 옮기고, 알림을 켜는지 (iOS 16.4 이상)
- [ ] 한 번 실행에서 `isFinished`가 `false`로 나오면 시간 안에 다 못 보낸 것이다. 더 자주 실행한다.
