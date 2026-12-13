# 피드백 메일 알림

Cloudflare Worker `photo-feedback-alerts`는 운영용 KV의 접수 키만 5분마다 확인해요. 미리보기 접수와 글 내용은 읽지 않아요. 새 접수 건수, 마지막 접수 시각(한국 시간), 비공개 보관함 링크를 한 통으로 묶어서 보내요.

최근 24시간 동안의 키를 비교해서 늦게 보이는 건과 전송 실패 건을 다음 주기에 다시 확인해요. 메일 발송 요청이 성공하면 전송한 키만 별도 KV에 최대 48시간 보관해요. 메일 발송 직후 기록 저장이 실패하면 알림이 중복될 수 있어요. 발송 후 반송된 메일은 재시도하지 않아요.

## 운영

- 홈페이지와 별도로 배포해요. 공개 URL이나 웹 요청 처리기가 없어요.
- Cloudflare에서 수신 주소를 확인한 뒤 Worker의 `OWNER_EMAIL` 비밀값으로 설정해요. 개인 메일 주소를 공개 저장소나 사이트 코드에 넣지 않아요.
- 처음 배포할 때는 저장소 밖에 둔 `OWNER_EMAIL` 전용 JSON 파일을 `--secrets-file`로 지정해요. 이후에는 저장소 루트에서 `npx wrangler deploy -c .github/feedback-alerts/wrangler.jsonc`로 갱신해요.
- 변경 후 `node --test tests/feedback-alerts.test.mjs`로 중복 방지, 날짜 전환, 전송 실패 후 재시도와 환경 분리를 확인해요.
