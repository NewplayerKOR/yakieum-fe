import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

/**
 * 로컬 백엔드(http://localhost:8080) 및 Vite 프록시(/api) 실연동 E2E API·예외 시나리오 검증 스크립트.
 * 실행 전 Vite 개발 서버(http://localhost:5173)와 로컬 백엔드(http://localhost:8080)가 기동되어 있어야 한다.
 */

const BASE_URL = process.env.QA_API_BASE_URL || 'http://localhost:5173/api';

const results = [];

function record(name, passed, details) {
  results.push({ name, passed, details });
  const tag = passed ? 'PASS' : 'FAIL';
  console.log(`[${tag}] ${name} -> ${JSON.stringify(details)}`);
}

function extractCookieValue(headers, cookieName) {
  const rawCookies = typeof headers.getSetCookie === 'function' ? headers.getSetCookie() : [];
  for (const raw of rawCookies) {
    const [pair] = raw.split(';');
    const eqIndex = pair.indexOf('=');
    if (eqIndex > 0 && pair.slice(0, eqIndex).trim() === cookieName) {
      return {
        value: pair.slice(eqIndex + 1).trim(),
        raw,
      };
    }
  }
  return null;
}

async function requestApi(method, path, { token, cookie, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (cookie) {
    headers.Cookie = cookie;
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }

  return {
    status: response.status,
    json,
    refreshCookie: extractCookieValue(response.headers, 'refresh_token'),
  };
}

function getKstTodayString() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
}

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const ts = Date.now();
  const today = getKstTodayString();
  const password = 'Password123!';
  const ownerEmail = `qa_live_owner_${ts}@yakieum.com`;
  const editorEmail = `qa_live_editor_${ts}@yakieum.com`;
  const viewerEmail = `qa_live_viewer_${ts}@yakieum.com`;

  // 1. 프록시 경유 헬스체크
  const health = await requestApi('GET', '/health');
  record(
    '01. 프록시 경유 헬스체크 (GET /api/health, yakieum-back)',
    health.status === 200 &&
      health.json?.data?.status === 'UP' &&
      health.json?.data?.service === 'yakieum-back',
    { status: health.status, data: health.json?.data },
  );

  // 2. 회원가입 및 HttpOnly Refresh 쿠키 발급
  const ownerSignup = await requestApi('POST', '/v1/auth/signup', {
    body: {
      email: ownerEmail,
      password,
      name: 'QA소유자',
      birthDate: '1990-05-15',
      gender: 'MALE',
    },
  });
  let ownerToken = ownerSignup.json?.data?.accessToken;
  let ownerCookie = ownerSignup.refreshCookie?.value;
  const ownerSelfProfileId = ownerSignup.json?.data?.defaultProfileId;
  record(
    '02. 회원가입 + 기본 SELF 프로필 + HttpOnly 쿠키 발급',
    ownerSignup.status === 201 &&
      Boolean(ownerToken) &&
      Boolean(ownerCookie) &&
      Boolean(ownerSelfProfileId),
    {
      status: ownerSignup.status,
      defaultProfileId: ownerSelfProfileId,
      hasRefreshCookie: Boolean(ownerCookie),
    },
  );

  // 3. 중복 이메일 회원가입 및 잘못된 로그인 예외
  const dupSignup = await requestApi('POST', '/v1/auth/signup', {
    body: { email: ownerEmail, password, name: '중복가입' },
  });
  record(
    '03. 중복 이메일 회원가입 차단 (USER_EMAIL_DUPLICATED)',
    dupSignup.status === 409 && dupSignup.json?.code === 'USER_EMAIL_DUPLICATED',
    { status: dupSignup.status, code: dupSignup.json?.code },
  );

  const badLogin = await requestApi('POST', '/v1/auth/login', {
    body: { email: ownerEmail, password: 'WrongPassword!' },
  });
  record(
    '04. 비밀번호 오류 로그인 차단 (AUTH_INVALID_CREDENTIALS)',
    badLogin.status === 401 && badLogin.json?.code === 'AUTH_INVALID_CREDENTIALS',
    { status: badLogin.status, code: badLogin.json?.code },
  );

  // 4. 만료/무효 AccessToken 401 -> refresh 재발급 -> 원 요청 재시도 검증
  const expiredProfilesCall = await requestApi('GET', '/v1/profiles', {
    token: 'expired.invalid.jwt.token',
  });
  const rotatedRefresh = await requestApi('POST', '/v1/auth/refresh', {
    token: 'expired.invalid.jwt.token',
    cookie: `refresh_token=${ownerCookie}`,
  });
  const nextOwnerToken = rotatedRefresh.json?.data?.accessToken;
  const nextOwnerCookie = rotatedRefresh.refreshCookie?.value || ownerCookie;
  const retriedProfilesCall = await requestApi('GET', '/v1/profiles', {
    token: nextOwnerToken,
  });
  record(
    '05. AccessToken 만료(401) -> Refresh 쿠키 재발급(200) -> 재시도(200)',
    expiredProfilesCall.status === 401 &&
      expiredProfilesCall.json?.code === 'AUTH_UNAUTHORIZED' &&
      rotatedRefresh.status === 200 &&
      Boolean(nextOwnerToken) &&
      retriedProfilesCall.status === 200,
    {
      expiredStatus: expiredProfilesCall.status,
      expiredCode: expiredProfilesCall.json?.code,
      refreshStatus: rotatedRefresh.status,
      retriedStatus: retriedProfilesCall.status,
    },
  );

  // 회전된 이전 쿠키 재사용 차단 검증
  if (nextOwnerCookie !== ownerCookie) {
    const reuseRotated = await requestApi('POST', '/v1/auth/refresh', {
      cookie: `refresh_token=${ownerCookie}`,
    });
    record(
      '06. 회전 완료된 이전 Refresh 쿠키 재사용 차단 (AUTH_REFRESH_TOKEN_EXPIRED)',
      reuseRotated.status === 401 && reuseRotated.json?.code === 'AUTH_REFRESH_TOKEN_EXPIRED',
      { status: reuseRotated.status, code: reuseRotated.json?.code },
    );
  }
  ownerToken = nextOwnerToken;
  ownerCookie = nextOwnerCookie;

  // 5. 내 정보 조회/수정 및 SELF 프로필 삭제 금지
  const updateMe = await requestApi('PATCH', '/v1/users/me', {
    token: ownerToken,
    body: { name: 'QA소유자수정', pushEnabled: true, timezone: 'Asia/Seoul' },
  });
  const deleteSelf = await requestApi('DELETE', `/v1/profiles/${ownerSelfProfileId}`, {
    token: ownerToken,
  });
  record(
    '07. 내 정보 수정 및 기본 SELF 프로필 삭제 차단 (PROFILE_SELF_DELETE_FORBIDDEN)',
    updateMe.status === 200 &&
      updateMe.json?.data?.name === 'QA소유자수정' &&
      deleteSelf.status === 400 &&
      deleteSelf.json?.code === 'PROFILE_SELF_DELETE_FORBIDDEN',
    {
      updateMeStatus: updateMe.status,
      deleteSelfStatus: deleteSelf.status,
      deleteSelfCode: deleteSelf.json?.code,
    },
  );

  // 6. 고령자 프로필 생성 + e약은요 검색/상세 경고 + 약물 등록
  const seniorProfile = await requestApi('POST', '/v1/profiles', {
    token: ownerToken,
    body: {
      name: '어머니QA',
      relationship: 'PARENT',
      birthDate: '1950-03-10',
      gender: 'FEMALE',
      allergyMemo: '아세트아미노펜, 페니실린',
      morningSlotTime: '08:00',
      lunchSlotTime: '12:30',
      dinnerSlotTime: '18:30',
      bedtimeSlotTime: '22:30',
      missedThresholdMinutes: 120,
    },
  });
  const seniorProfileId = seniorProfile.json?.data?.profileId;

  // [Phase 08] MISSED -> TAKEN 및 중복 재전송 검증용 당일 경과 시간 스케줄 사전 생성 (1분 주기 스케줄러 대기 최소화)
  const missedQaProfile = await requestApi('POST', '/v1/profiles', {
    token: ownerToken,
    body: {
      name: '오프라인동기화QA',
      relationship: 'OTHER',
      birthDate: '1988-08-08',
      gender: 'FEMALE',
      morningSlotTime: '08:00',
      lunchSlotTime: '12:30',
      dinnerSlotTime: '18:30',
      bedtimeSlotTime: '22:30',
      missedThresholdMinutes: 10,
    },
  });
  const missedQaProfileId = missedQaProfile.json?.data?.profileId;
  const missedQaMed = await requestApi('POST', `/v1/profiles/${missedQaProfileId}/medications`, {
    token: ownerToken,
    body: {
      displayName: '오프라인큐테스트약',
      dosageAmount: 1,
      dosageUnit: 'TABLET',
      totalQuantity: 5,
      remainingQuantity: 5,
    },
  });
  const missedQaMedId = missedQaMed.json?.data?.medicationId;
  const missedQaSched = await requestApi('POST', `/v1/profiles/${missedQaProfileId}/schedules`, {
    token: ownerToken,
    body: {
      medicationId: missedQaMedId,
      scheduleType: 'EXACT_TIME',
      customPlannedTime: '00:01',
      mealTiming: 'ANYTIME',
      daysOfWeek: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
      startDate: today,
      alarmEnabled: false,
    },
  });
  // 당일(today) On-Demand IntakeLog 보정 생성 유도
  await requestApi('GET', `/v1/profiles/${missedQaProfileId}/intake-logs?date=${today}`, {
    token: ownerToken,
  });

  const drugSearch = await requestApi(
    'GET',
    `/v1/drugs/search?keyword=${encodeURIComponent('타이레놀')}&page=0&size=5`,
    { token: ownerToken },
  );
  const firstItemSeq = drugSearch.json?.data?.content?.[0]?.itemSeq ?? null;
  let warningCount = 0;
  if (firstItemSeq) {
    const drugDetail = await requestApi(
      'GET',
      `/v1/drugs/${firstItemSeq}?profileId=${seniorProfileId}`,
      { token: ownerToken },
    );
    warningCount = drugDetail.json?.data?.warnings?.length ?? 0;
  }

  const createMed = await requestApi('POST', `/v1/profiles/${seniorProfileId}/medications`, {
    token: ownerToken,
    body: {
      itemSeq: firstItemSeq,
      displayName: 'QA테스트해열진통제',
      dosageAmount: 1,
      dosageUnit: 'TABLET',
      totalQuantity: 4,
      remainingQuantity: 4,
      instructionsMemo: '식후 복용',
    },
  });
  const medId = createMed.json?.data?.medicationId;
  record(
    '08. 고령자 프로필·e약은요 검색·맞춤 주의 배지·약물 등록',
    seniorProfile.status === 201 &&
      seniorProfile.json?.data?.ageGroupWarningTarget === 'SENIOR' &&
      drugSearch.status === 200 &&
      createMed.status === 201 &&
      createMed.json?.data?.lowStockWarning === false,
    {
      profileId: seniorProfileId,
      drugTotal: drugSearch.json?.data?.totalElements,
      warningCount,
      medicationId: medId,
    },
  );

  // 7. 하이브리드 스케줄 검증 (잘못된 설정 차단 + TIME_SLOT + EXACT_TIME)
  const invalidSched = await requestApi('POST', `/v1/profiles/${seniorProfileId}/schedules`, {
    token: ownerToken,
    body: {
      medicationId: medId,
      scheduleType: 'TIME_SLOT',
      timeSlot: null,
      mealTiming: 'AFTER_MEAL',
      daysOfWeek: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
      startDate: today,
      alarmEnabled: true,
    },
  });
  const schedSlot = await requestApi('POST', `/v1/profiles/${seniorProfileId}/schedules`, {
    token: ownerToken,
    body: {
      medicationId: medId,
      scheduleType: 'TIME_SLOT',
      timeSlot: 'MORNING',
      mealTiming: 'AFTER_MEAL',
      daysOfWeek: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
      startDate: today,
      alarmEnabled: true,
    },
  });
  const schedExact = await requestApi('POST', `/v1/profiles/${seniorProfileId}/schedules`, {
    token: ownerToken,
    body: {
      medicationId: medId,
      scheduleType: 'EXACT_TIME',
      customPlannedTime: '23:50',
      mealTiming: 'ANYTIME',
      daysOfWeek: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
      startDate: today,
      alarmEnabled: true,
    },
  });
  record(
    '09. 하이브리드 스케줄 생성 및 SCHEDULE_INVALID_CONFIG 차단',
    invalidSched.status === 400 &&
      invalidSched.json?.code === 'SCHEDULE_INVALID_CONFIG' &&
      schedSlot.status === 201 &&
      schedExact.status === 201,
    {
      invalidCode: invalidSched.json?.code,
      slotPlannedTime: schedSlot.json?.data?.plannedTime,
      exactPlannedTime: schedExact.json?.data?.plannedTime,
    },
  );

  // 8. 일일 복약 체크(TAKEN 차감/lowStockWarning, PENDING 롤백 복원, Snooze 3회 초과 차단)
  const checklist = await requestApi(
    'GET',
    `/v1/profiles/${seniorProfileId}/intake-logs?date=${today}`,
    { token: ownerToken },
  );
  const logs = checklist.json?.data?.logs ?? [];
  const slotLog = logs.find((item) => item.scheduleId === schedSlot.json?.data?.scheduleId);
  const exactLog = logs.find((item) => item.scheduleId === schedExact.json?.data?.scheduleId);

  const takenRes = await requestApi(
    'PATCH',
    `/v1/profiles/${seniorProfileId}/intake-logs/${slotLog.logId}/status`,
    { token: ownerToken, body: { status: 'TAKEN', note: 'QA 복용 확인' } },
  );
  const snoozeTakenRes = await requestApi(
    'POST',
    `/v1/profiles/${seniorProfileId}/intake-logs/${slotLog.logId}/snooze`,
    { token: ownerToken, body: { snoozeMinutes: 10 } },
  );
  const rollbackRes = await requestApi(
    'PATCH',
    `/v1/profiles/${seniorProfileId}/intake-logs/${slotLog.logId}/status`,
    { token: ownerToken, body: { status: 'PENDING' } },
  );
  record(
    '10. 복약 체크(잔여 수량 차감·부족 경고), TAKEN Snooze 차단, PENDING 롤백 복원',
    takenRes.status === 200 &&
      Number(takenRes.json?.data?.medicationRemainingQuantity) === 3 &&
      takenRes.json?.data?.lowStockWarning === true &&
      snoozeTakenRes.status === 400 &&
      snoozeTakenRes.json?.code === 'INTAKE_INVALID_STATUS_TRANSITION' &&
      rollbackRes.status === 200 &&
      Number(rollbackRes.json?.data?.medicationRemainingQuantity) === 4 &&
      rollbackRes.json?.data?.lowStockWarning === false,
    {
      takenRemaining: takenRes.json?.data?.medicationRemainingQuantity,
      takenLowStock: takenRes.json?.data?.lowStockWarning,
      snoozeTakenCode: snoozeTakenRes.json?.code,
      restoredRemaining: rollbackRes.json?.data?.medicationRemainingQuantity,
    },
  );

  const snoozeStatuses = [];
  for (let i = 1; i <= 4; i += 1) {
    const res = await requestApi(
      'POST',
      `/v1/profiles/${seniorProfileId}/intake-logs/${exactLog.logId}/snooze`,
      { token: ownerToken, body: { snoozeMinutes: i % 2 === 1 ? 10 : 30 } },
    );
    snoozeStatuses.push({
      attempt: i,
      status: res.status,
      code: res.json?.code,
      snoozeCount: res.json?.data?.snoozeCount ?? null,
    });
  }
  record(
    '11. 다시 알림(Snooze) 3회 성공 및 4회째 차단 (INTAKE_SNOOZE_LIMIT_EXCEEDED)',
    snoozeStatuses[0].status === 200 &&
      snoozeStatuses[1].status === 200 &&
      snoozeStatuses[2].status === 200 &&
      snoozeStatuses[3].status === 400 &&
      snoozeStatuses[3].code === 'INTAKE_SNOOZE_LIMIT_EXCEEDED',
    snoozeStatuses,
  );

  // 9. 보호자 공유 초대, 취소 코드 차단, 중복 수락 차단, CAREGIVER_EDITOR·VIEWER 권한 검증
  const editorSignup = await requestApi('POST', '/v1/auth/signup', {
    body: { email: editorEmail, password, name: 'QA공동관리자' },
  });
  const editorToken = editorSignup.json?.data?.accessToken;

  const viewerSignup = await requestApi('POST', '/v1/auth/signup', {
    body: { email: viewerEmail, password, name: 'QA열람자' },
  });
  const viewerToken = viewerSignup.json?.data?.accessToken;

  const cancelledInvite = await requestApi('POST', `/v1/profiles/${seniorProfileId}/shares/invite`, {
    token: ownerToken,
    body: { shareRole: 'VIEWER', receiveMissedAlert: true, validHours: 24 },
  });
  await requestApi(
    'DELETE',
    `/v1/profiles/${seniorProfileId}/shares/${cancelledInvite.json?.data?.shareId}`,
    { token: ownerToken },
  );

  const editorInvite = await requestApi('POST', `/v1/profiles/${seniorProfileId}/shares/invite`, {
    token: ownerToken,
    body: { shareRole: 'CAREGIVER_EDITOR', receiveMissedAlert: true, validHours: 24 },
  });
  const viewerInvite = await requestApi('POST', `/v1/profiles/${seniorProfileId}/shares/invite`, {
    token: ownerToken,
    body: { shareRole: 'VIEWER', receiveMissedAlert: true, validHours: 24 },
  });

  const acceptCancelled = await requestApi('POST', '/v1/profiles/shares/accept', {
    token: viewerToken,
    body: { inviteCode: cancelledInvite.json?.data?.inviteCode },
  });
  const acceptNonExistent = await requestApi('POST', '/v1/profiles/shares/accept', {
    token: viewerToken,
    body: { inviteCode: 'YI-0000-0000' },
  });
  const ownerSelfAccept = await requestApi('POST', '/v1/profiles/shares/accept', {
    token: ownerToken,
    body: { inviteCode: editorInvite.json?.data?.inviteCode },
  });
  record(
    '12. 무효/취소 초대 코드(SHARE_INVITE_INVALID) 및 소유자 중복 수락(SHARE_ALREADY_MEMBER) 차단',
    acceptCancelled.status === 400 &&
      acceptCancelled.json?.code === 'SHARE_INVITE_INVALID' &&
      acceptNonExistent.status === 400 &&
      acceptNonExistent.json?.code === 'SHARE_INVITE_INVALID' &&
      ownerSelfAccept.status === 409 &&
      ownerSelfAccept.json?.code === 'SHARE_ALREADY_MEMBER',
    {
      cancelledCode: acceptCancelled.json?.code,
      nonExistentCode: acceptNonExistent.json?.code,
      ownerSelfCode: ownerSelfAccept.json?.code,
    },
  );

  const editorAccept = await requestApi('POST', '/v1/profiles/shares/accept', {
    token: editorToken,
    body: { inviteCode: editorInvite.json?.data?.inviteCode },
  });
  const viewerAccept = await requestApi('POST', '/v1/profiles/shares/accept', {
    token: viewerToken,
    body: { inviteCode: viewerInvite.json?.data?.inviteCode },
  });

  const editorCheck = await requestApi(
    'PATCH',
    `/v1/profiles/${seniorProfileId}/intake-logs/${slotLog.logId}/status`,
    { token: editorToken, body: { status: 'TAKEN', note: '공동 간병 체크' } },
  );
  const editorOwnerOnlyFail = await requestApi(
    'POST',
    `/v1/profiles/${seniorProfileId}/shares/invite`,
    { token: editorToken, body: { shareRole: 'VIEWER', receiveMissedAlert: true } },
  );

  const viewerWriteStatusFail = await requestApi(
    'PATCH',
    `/v1/profiles/${seniorProfileId}/intake-logs/${slotLog.logId}/status`,
    { token: viewerToken, body: { status: 'PENDING' } },
  );
  const viewerWriteSnoozeFail = await requestApi(
    'POST',
    `/v1/profiles/${seniorProfileId}/intake-logs/${exactLog.logId}/snooze`,
    { token: viewerToken, body: { snoozeMinutes: 10 } },
  );
  const viewerWriteMedFail = await requestApi(
    'POST',
    `/v1/profiles/${seniorProfileId}/medications`,
    { token: viewerToken, body: { displayName: '차단약물', dosageAmount: 1, dosageUnit: 'TABLET' } },
  );
  const viewerPatchProfileFail = await requestApi('PATCH', `/v1/profiles/${seniorProfileId}`, {
    token: viewerToken,
    body: { name: '차단수정' },
  });

  record(
    '13. CAREGIVER_EDITOR 공동 체크·OWNER 전용 차단 및 VIEWER 쓰기 차단(403)',
    editorAccept.status === 200 &&
      viewerAccept.status === 200 &&
      editorCheck.status === 200 &&
      editorCheck.json?.data?.checkedByUserName === 'QA공동관리자' &&
      editorOwnerOnlyFail.status === 403 &&
      editorOwnerOnlyFail.json?.code === 'PROFILE_OWNER_ONLY' &&
      viewerWriteStatusFail.status === 403 &&
      viewerWriteStatusFail.json?.code === 'PROFILE_ACCESS_DENIED' &&
      viewerWriteSnoozeFail.status === 403 &&
      viewerWriteMedFail.status === 403 &&
      viewerPatchProfileFail.status === 403,
    {
      checkedBy: editorCheck.json?.data?.checkedByUserName,
      editorOwnerOnlyCode: editorOwnerOnlyFail.json?.code,
      viewerStatusCode: viewerWriteStatusFail.json?.code,
      viewerSnoozeCode: viewerWriteSnoozeFail.json?.code,
      viewerMedCode: viewerWriteMedFail.json?.code,
      viewerProfileCode: viewerPatchProfileFail.json?.code,
    },
  );

  // 10. [Phase 05] pregnantOrNursing 생성·토글 및 임부금기(DANGER)·3단계 심각도 경보 검증
  const pregnantProfileCreate = await requestApi('POST', '/v1/profiles', {
    token: ownerToken,
    body: {
      name: '가임기QA',
      relationship: 'SPOUSE',
      birthDate: '1993-06-20',
      gender: 'FEMALE',
      pregnantOrNursing: false,
      morningSlotTime: '08:00',
      lunchSlotTime: '12:30',
      dinnerSlotTime: '18:30',
      bedtimeSlotTime: '22:30',
      missedThresholdMinutes: 60,
    },
  });
  const pregnantProfileId = pregnantProfileCreate.json?.data?.profileId;
  const pregnantToggleOn = await requestApi('PATCH', `/v1/profiles/${pregnantProfileId}`, {
    token: ownerToken,
    body: { pregnantOrNursing: true },
  });
  const ibuDetail = await requestApi(
    'GET',
    `/v1/drugs/197700120?profileId=${pregnantProfileId}`,
    { token: ownerToken },
  );
  const aspDetail = await requestApi(
    'GET',
    `/v1/drugs/199001012?profileId=${pregnantProfileId}`,
    { token: ownerToken },
  );
  const ibuWarnings = ibuDetail.json?.data?.warnings ?? [];
  const aspWarnings = aspDetail.json?.data?.warnings ?? [];
  const hasPregDanger = ibuWarnings.some(
    (w) => w.type === 'PREGNANCY_CONTRAINDICATION' && w.severity === 'DANGER' && w.source === 'DUR',
  );
  const hasDosageInfo = ibuWarnings.some(
    (w) => w.type === 'DOSAGE_LIMIT' && w.severity === 'INFO',
  );
  const hasSplitWarning = aspWarnings.some(
    (w) => w.type === 'SPLIT_CAUTION' && w.severity === 'WARNING',
  );
  record(
    '14. pregnantOrNursing 토글 및 임부금기(DANGER)·3단계 경고(DANGER/WARNING/INFO) 검증',
    pregnantProfileCreate.status === 201 &&
      pregnantProfileCreate.json?.data?.pregnantOrNursing === false &&
      pregnantToggleOn.status === 200 &&
      pregnantToggleOn.json?.data?.pregnantOrNursing === true &&
      ibuDetail.status === 200 &&
      aspDetail.status === 200 &&
      hasPregDanger &&
      hasDosageInfo &&
      hasSplitWarning,
    {
      pregnantProfileId,
      initialFlag: pregnantProfileCreate.json?.data?.pregnantOrNursing,
      updatedFlag: pregnantToggleOn.json?.data?.pregnantOrNursing,
      ibuWarnings: ibuWarnings.map((w) => `${w.type}:${w.severity}:${w.source}`),
      aspWarnings: aspWarnings.map((w) => `${w.type}:${w.severity}:${w.source}`),
    },
  );

  // 11. [Phase 05] etcOtc(ALL/ETC/OTC)·includeCanceled 검색 및 durSummary·consultationNotice 상세 검증
  const searchAll = await requestApi(
    'GET',
    `/v1/drugs/search?keyword=${encodeURIComponent('타이레놀')}&etcOtc=ALL&includeCanceled=false&page=0&size=10`,
    { token: ownerToken },
  );
  const searchEtc = await requestApi(
    'GET',
    `/v1/drugs/search?keyword=${encodeURIComponent('리피토')}&etcOtc=ETC&includeCanceled=false&page=0&size=10`,
    { token: ownerToken },
  );
  const searchOtc = await requestApi(
    'GET',
    `/v1/drugs/search?keyword=${encodeURIComponent('이부프로펜')}&etcOtc=OTC&includeCanceled=false&page=0&size=10`,
    { token: ownerToken },
  );
  const searchWithCanceled = await requestApi(
    'GET',
    `/v1/drugs/search?keyword=${encodeURIComponent('타이레놀')}&etcOtc=ALL&includeCanceled=true&page=0&size=10`,
    { token: ownerToken },
  );
  const etcFirst = searchEtc.json?.data?.content?.[0];
  const otcFirst = searchOtc.json?.data?.content?.[0];
  record(
    '15. etcOtc(ALL/ETC/OTC)·includeCanceled 검색 및 durSummary·consultationNotice 상세 검증',
    searchAll.status === 200 &&
      searchEtc.status === 200 &&
      searchOtc.status === 200 &&
      searchWithCanceled.status === 200 &&
      etcFirst?.etcOtcName === '전문의약품' &&
      otcFirst?.etcOtcName === '일반의약품' &&
      Boolean(ibuDetail.json?.data?.durSummary?.hasPregnancyTaboo) &&
      Boolean(ibuDetail.json?.data?.durSummary?.hasElderlyCaution) &&
      Boolean(ibuDetail.json?.data?.consultationNotice),
    {
      allTotal: searchAll.json?.data?.totalElements,
      withCanceledTotal: searchWithCanceled.json?.data?.totalElements,
      etcFirst: { itemSeq: etcFirst?.itemSeq, etcOtcName: etcFirst?.etcOtcName, dataSource: etcFirst?.dataSource },
      otcFirst: { itemSeq: otcFirst?.itemSeq, etcOtcName: otcFirst?.etcOtcName, dataSource: otcFirst?.dataSource },
      hasConsultationNotice: Boolean(ibuDetail.json?.data?.consultationNotice),
    },
  );

  // 12. [Phase 05] 다건 처방전 DUR 일괄 사전 체크(교차 충돌·VIEWER 허용·유효성 에러) 검증
  // 기존 활성 약물로 리피토(200410090) 등록 후 크레스토(200210097)와 기존 약물 교차 충돌 확인
  const lipitorMed = await requestApi('POST', `/v1/profiles/${seniorProfileId}/medications`, {
    token: ownerToken,
    body: {
      itemSeq: '200410090',
      displayName: '리피토정10밀리그램',
      dosageAmount: 1,
      dosageUnit: 'TABLET',
      totalQuantity: 30,
      remainingQuantity: 30,
    },
  });
  const durCheckPair = await requestApi('POST', `/v1/profiles/${pregnantProfileId}/medications/dur-check`, {
    token: ownerToken,
    body: {
      itemSeqs: ['200410090', '200210097'],
      includeActiveMedications: false,
    },
  });
  const durCheckViewerExisting = await requestApi(
    'POST',
    `/v1/profiles/${seniorProfileId}/medications/dur-check`,
    {
      token: viewerToken,
      body: {
        itemSeqs: ['200210097'],
        includeActiveMedications: true,
      },
    },
  );
  const durCheckEmptyFail = await requestApi(
    'POST',
    `/v1/profiles/${seniorProfileId}/medications/dur-check`,
    {
      token: ownerToken,
      body: { itemSeqs: [], includeActiveMedications: true },
    },
  );
  const over21Seqs = Array.from({ length: 21 }, (_, idx) => String(202000001 + idx));
  const durCheckOverLimitFail = await requestApi(
    'POST',
    `/v1/profiles/${seniorProfileId}/medications/dur-check`,
    {
      token: ownerToken,
      body: { itemSeqs: over21Seqs, includeActiveMedications: false },
    },
  );
  const pairConflicts = durCheckPair.json?.data?.conflicts ?? [];
  const existingConflicts = durCheckViewerExisting.json?.data?.conflicts ?? [];
  record(
    '16. dur-check 교차 충돌(동시/기존 약물)·VIEWER 허용·유효성 에러(0건/21건) 검증',
    lipitorMed.status === 201 &&
      durCheckPair.status === 200 &&
      pairConflicts.some((c) => c.type === 'EFFICACY_DUPLICATION' && c.existingMedication === false) &&
      durCheckViewerExisting.status === 200 &&
      existingConflicts.some(
        (c) => c.type === 'EFFICACY_DUPLICATION' && c.existingMedication === true && Boolean(c.targetMedicationId),
      ) &&
      durCheckEmptyFail.status === 400 &&
      durCheckOverLimitFail.status === 400,
    {
      pairConflictTypes: pairConflicts.map((c) => `${c.type}:${c.existingMedication}`),
      viewerStatus: durCheckViewerExisting.status,
      existingConflictTypes: existingConflicts.map((c) => `${c.type}:${c.existingMedication}`),
      emptyStatus: durCheckEmptyFail.status,
      emptyCode: durCheckEmptyFail.json?.code,
      over21Status: durCheckOverLimitFail.status,
      over21Code: durCheckOverLimitFail.json?.code,
    },
  );

  // 13. [Phase 06] 약물 그룹화(groupName) CRUD·공백("") 해제·?groupName= 필터(미분류 포함)·groups 목록·필터 시 전체 교차 DUR 경고 유지 검증
  const crestorMed = await requestApi('POST', `/v1/profiles/${seniorProfileId}/medications`, {
    token: ownerToken,
    body: {
      itemSeq: '200210097',
      displayName: '크레스토정10밀리그램',
      groupName: '  고지혈증약  ',
      dosageAmount: 1,
      dosageUnit: 'TABLET',
      totalQuantity: 30,
      remainingQuantity: 30,
      instructionsMemo: '저녁 식후 복용',
    },
  });
  const rhinitisMed = await requestApi('POST', `/v1/profiles/${seniorProfileId}/medications`, {
    token: ownerToken,
    body: {
      displayName: '코싹정QA',
      groupName: '비염약',
      dosageAmount: 1,
      dosageUnit: 'TABLET',
      totalQuantity: 20,
      remainingQuantity: 20,
      instructionsMemo: '코막힘 완화용',
    },
  });
  const rhinitisMedId = rhinitisMed.json?.data?.medicationId;

  const groupsOwnerRes = await requestApi(
    'GET',
    `/v1/profiles/${seniorProfileId}/medications/groups`,
    { token: ownerToken },
  );
  const groupsViewerRes = await requestApi(
    'GET',
    `/v1/profiles/${seniorProfileId}/medications/groups`,
    { token: viewerToken },
  );
  const filteredLipidMeds = await requestApi(
    'GET',
    `/v1/profiles/${seniorProfileId}/medications?groupName=${encodeURIComponent('고지혈증약')}`,
    { token: ownerToken },
  );
  const filteredUngroupedMeds = await requestApi(
    'GET',
    `/v1/profiles/${seniorProfileId}/medications?groupName=`,
    { token: ownerToken },
  );
  const patchKeepGroup = await requestApi(
    'PATCH',
    `/v1/profiles/${seniorProfileId}/medications/${rhinitisMedId}`,
    {
      token: ownerToken,
      body: { displayName: '코싹정QA수정' },
    },
  );
  const patchClearGroup = await requestApi(
    'PATCH',
    `/v1/profiles/${seniorProfileId}/medications/${rhinitisMedId}`,
    {
      token: ownerToken,
      body: { groupName: '' },
    },
  );
  const patchRestoreGroup = await requestApi(
    'PATCH',
    `/v1/profiles/${seniorProfileId}/medications/${rhinitisMedId}`,
    {
      token: ownerToken,
      body: { groupName: '비염약' },
    },
  );
  const lipidMedItem = (filteredLipidMeds.json?.data ?? [])[0];
  const hasCrossConflictWhileFiltered = (lipidMedItem?.warnings ?? []).some(
    (w) =>
      w.type === 'EFFICACY_DUPLICATION' &&
      w.conflictingMedicationId === lipitorMed.json?.data?.medicationId,
  );
  const ungroupedList = filteredUngroupedMeds.json?.data ?? [];

  record(
    '17. [Phase 06] 약물 groupName 등록/트림·"" 초기화·?groupName= 필터(미분류 포함)·groups 조회 및 교차 DUR 유지',
    crestorMed.status === 201 &&
      crestorMed.json?.data?.groupName === '고지혈증약' &&
      rhinitisMed.status === 201 &&
      rhinitisMed.json?.data?.groupName === '비염약' &&
      groupsOwnerRes.status === 200 &&
      JSON.stringify(groupsOwnerRes.json?.data) === JSON.stringify(['고지혈증약', '비염약']) &&
      groupsViewerRes.status === 200 &&
      (filteredLipidMeds.json?.data ?? []).length === 1 &&
      hasCrossConflictWhileFiltered &&
      ungroupedList.length >= 2 &&
      ungroupedList.every((m) => m.groupName === null) &&
      patchKeepGroup.status === 200 &&
      patchKeepGroup.json?.data?.groupName === '비염약' &&
      patchClearGroup.status === 200 &&
      patchClearGroup.json?.data?.groupName === null &&
      patchRestoreGroup.status === 200 &&
      patchRestoreGroup.json?.data?.groupName === '비염약',
    {
      groups: groupsOwnerRes.json?.data,
      filteredLipidCount: (filteredLipidMeds.json?.data ?? []).length,
      hasCrossConflictWhileFiltered,
      ungroupedCount: ungroupedList.length,
      keptGroup: patchKeepGroup.json?.data?.groupName,
      clearedGroup: patchClearGroup.json?.data?.groupName,
      restoredGroup: patchRestoreGroup.json?.data?.groupName,
    },
  );

  // 14. [Phase 06] 다중 시간대 스케줄 일괄 등록(POST .../schedules/batch) 및 원자적 전체 롤백·권한/유효성 검증
  const batchRollbackFail = await requestApi(
    'POST',
    `/v1/profiles/${seniorProfileId}/schedules/batch`,
    {
      token: ownerToken,
      body: {
        schedules: [
          {
            medicationId: rhinitisMedId,
            scheduleType: 'TIME_SLOT',
            timeSlot: 'MORNING',
            mealTiming: 'AFTER_MEAL',
            daysOfWeek: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
            startDate: today,
            alarmEnabled: true,
          },
          {
            medicationId: rhinitisMedId,
            scheduleType: 'TIME_SLOT',
            timeSlot: null,
            mealTiming: 'AFTER_MEAL',
            daysOfWeek: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
            startDate: today,
            alarmEnabled: true,
          },
        ],
      },
    },
  );
  const schedulesAfterRollback = await requestApi(
    'GET',
    `/v1/profiles/${seniorProfileId}/schedules?medicationId=${rhinitisMedId}`,
    { token: ownerToken },
  );
  const batchEmptyFail = await requestApi(
    'POST',
    `/v1/profiles/${seniorProfileId}/schedules/batch`,
    {
      token: ownerToken,
      body: { schedules: [] },
    },
  );
  const batchViewerFail = await requestApi(
    'POST',
    `/v1/profiles/${seniorProfileId}/schedules/batch`,
    {
      token: viewerToken,
      body: {
        schedules: [
          {
            medicationId: rhinitisMedId,
            scheduleType: 'TIME_SLOT',
            timeSlot: 'MORNING',
            mealTiming: 'AFTER_MEAL',
            daysOfWeek: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
            startDate: today,
            alarmEnabled: true,
          },
        ],
      },
    },
  );
  const batchSuccess = await requestApi(
    'POST',
    `/v1/profiles/${seniorProfileId}/schedules/batch`,
    {
      token: ownerToken,
      body: {
        schedules: [
          {
            medicationId: rhinitisMedId,
            scheduleType: 'TIME_SLOT',
            timeSlot: 'MORNING',
            mealTiming: 'AFTER_MEAL',
            daysOfWeek: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
            startDate: today,
            alarmEnabled: true,
          },
          {
            medicationId: rhinitisMedId,
            scheduleType: 'TIME_SLOT',
            timeSlot: 'DINNER',
            mealTiming: 'AFTER_MEAL',
            daysOfWeek: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
            startDate: today,
            alarmEnabled: true,
          },
        ],
      },
    },
  );
  const batchSchedules = batchSuccess.json?.data?.schedules ?? [];

  record(
    '18. [Phase 06] schedules/batch 다중 시간대 일괄 등록 성공 및 오류 시 원자적 전체 롤백·권한 차단 검증',
    batchRollbackFail.status === 400 &&
      batchRollbackFail.json?.code === 'SCHEDULE_INVALID_CONFIG' &&
      Array.isArray(schedulesAfterRollback.json?.data) &&
      schedulesAfterRollback.json.data.length === 0 &&
      batchEmptyFail.status === 400 &&
      batchEmptyFail.json?.code === 'COMMON_INVALID_INPUT' &&
      batchViewerFail.status === 403 &&
      batchViewerFail.json?.code === 'PROFILE_ACCESS_DENIED' &&
      batchSuccess.status === 201 &&
      batchSuccess.json?.data?.createdCount === 2 &&
      batchSchedules.length === 2 &&
      batchSchedules.every((s) => s.medicationGroupName === '비염약'),
    {
      rollbackStatus: batchRollbackFail.status,
      rollbackCode: batchRollbackFail.json?.code,
      persistedCountAfterRollback: schedulesAfterRollback.json?.data?.length,
      emptyCode: batchEmptyFail.json?.code,
      viewerCode: batchViewerFail.json?.code,
      createdCount: batchSuccess.json?.data?.createdCount,
      scheduleGroups: batchSchedules.map((s) => `${s.timeSlot}:${s.medicationGroupName}`),
    },
  );

  // 15. [Phase 06] 체크리스트(medicationGroupName)·순응도 통계(groupName) 및 sw.js 단건/묶음 Web Push 파싱 검증
  const checklistAfterBatch = await requestApi(
    'GET',
    `/v1/profiles/${seniorProfileId}/intake-logs?date=${today}`,
    { token: ownerToken },
  );
  const rhinitisLogs = (checklistAfterBatch.json?.data?.logs ?? []).filter(
    (item) => item.medicationId === rhinitisMedId,
  );
  if (rhinitisLogs[0]) {
    await requestApi(
      'PATCH',
      `/v1/profiles/${seniorProfileId}/intake-logs/${rhinitisLogs[0].logId}/status`,
      { token: ownerToken, body: { status: 'TAKEN', note: '비염약 아침 복용 완료' } },
    );
  }
  const statsAfterBatch = await requestApi(
    'GET',
    `/v1/profiles/${seniorProfileId}/statistics/adherence?startDate=${today}&endDate=${today}`,
    { token: ownerToken },
  );
  const rhinitisStatItem = (statsAfterBatch.json?.data?.byMedication ?? []).find(
    (item) => item.medicationId === rhinitisMedId,
  );

  // sw.js VM 실행으로 단건 및 동시간대 묶음 WebPushPayload 파싱/라우팅 검증
  const swCode = fs.readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8');
  const swContext = {
    self: {
      location: { origin: 'http://localhost:5173' },
      skipWaiting: () => {},
      clients: { claim: async () => {}, matchAll: async () => [], openWindow: async () => {} },
      registration: { showNotification: async () => {} },
      addEventListener: () => {},
    },
    URL,
  };
  vm.runInNewContext(swCode, swContext);
  const logIdsForPush = rhinitisLogs.map((l) => l.logId);
  const parsedSinglePush = swContext.parseWebPushPayload({
    json: () => ({
      title: '복약 시간 알림',
      body: '어머니QA님의 [비염약 · 코싹정QA수정] 복용 시간입니다.',
      url: `/profiles/${seniorProfileId}/intake-logs`,
      tag: `intake-reminder-${logIdsForPush[0]}`,
      data: {
        type: 'INTAKE_REMINDER',
        profileId: seniorProfileId,
        intakeLogId: logIdsForPush[0],
        intakeLogIds: [logIdsForPush[0]],
        count: 1,
        groupName: '비염약',
      },
    }),
  });
  const singlePushTargetUrl = new URL(
    swContext.resolveNotificationTargetUrl(parsedSinglePush.data, 'http://localhost:5173'),
  );
  const parsedBundledPush = swContext.parseWebPushPayload({
    json: () => ({
      title: '복약 시간 알림',
      body: '어머니QA님의 [비염약 · 코싹정QA수정 외 1건] 복용 시간입니다.',
      url: `/profiles/${seniorProfileId}/intake-logs`,
      tag: `intake-reminder-group-${logIdsForPush[0]}`,
      data: {
        type: 'INTAKE_REMINDER',
        profileId: seniorProfileId,
        intakeLogId: logIdsForPush[0],
        intakeLogIds: logIdsForPush,
        count: logIdsForPush.length,
        groupName: '비염약',
      },
    }),
  });
  const bundledPushTargetUrl = new URL(
    swContext.resolveNotificationTargetUrl(parsedBundledPush.data, 'http://localhost:5173'),
  );

  record(
    '19. [Phase 06] 체크리스트(medicationGroupName)·순응도 통계(groupName) 및 sw.js 단건/묶음 푸시 파싱 검증',
    rhinitisLogs.length === 2 &&
      rhinitisLogs.every((l) => l.medicationGroupName === '비염약') &&
      rhinitisStatItem?.groupName === '비염약' &&
      singlePushTargetUrl.searchParams.get('intakeLogId') === String(logIdsForPush[0]) &&
      !singlePushTargetUrl.searchParams.has('intakeLogIds') &&
      bundledPushTargetUrl.searchParams.get('intakeLogIds') === logIdsForPush.join(',') &&
      bundledPushTargetUrl.searchParams.get('groupName') === '비염약' &&
      bundledPushTargetUrl.searchParams.get('notificationType') === 'INTAKE_REMINDER',
    {
      rhinitisLogCount: rhinitisLogs.length,
      rhinitisLogGroups: rhinitisLogs.map((l) => l.medicationGroupName),
      statGroupName: rhinitisStatItem?.groupName,
      singleUrl: singlePushTargetUrl.pathname + singlePushTargetUrl.search,
      bundledUrl: bundledPushTargetUrl.pathname + bundledPushTargetUrl.search,
    },
  );

  // 16. 캘린더·통계 조회 및 Web Push 구독 등록/해제 + 로그아웃 세션 폐기
  const [year, month] = today.split('-').map(Number);
  const calendarRes = await requestApi(
    'GET',
    `/v1/profiles/${seniorProfileId}/intake-logs/calendar?year=${year}&month=${month}`,
    { token: viewerToken },
  );
  const statsRes = await requestApi(
    'GET',
    `/v1/profiles/${seniorProfileId}/statistics/adherence?startDate=${today}&endDate=${today}`,
    { token: viewerToken },
  );

  const fakeEndpoint = `https://fcm.googleapis.com/fcm/send/qa-live-${ts}`;
  const subCreate = await requestApi('POST', '/v1/notifications/subscriptions', {
    token: ownerToken,
    body: {
      endpoint: fakeEndpoint,
      p256dh: 'BIPUL12DLfytvTajnryr2PRdQALive',
      auth: 'FPssNDTKnInHVndQALive',
      userAgent: 'QA-Live-E2E/1.0',
    },
  });
  const subDelete = await requestApi('DELETE', '/v1/notifications/subscriptions', {
    token: ownerToken,
    body: { endpoint: fakeEndpoint },
  });

  // 17. [Phase 08] MISSED -> TAKEN 전이 시 actualTakenAt 보존 및 중복 재전송 400(잔여 수량 중복 미차감) 검증
  let missedTargetLog = null;
  for (let attempt = 0; attempt < 33; attempt += 1) {
    const res = await requestApi(
      'GET',
      `/v1/profiles/${missedQaProfileId}/intake-logs?date=${today}`,
      { token: ownerToken },
    );
    const found = (res.json?.data?.logs ?? []).find(
      (item) => item.scheduleId === missedQaSched.json?.data?.scheduleId,
    );
    if (found?.status === 'MISSED') {
      missedTargetLog = found;
      break;
    }
    await sleep(2000);
  }

  const clientActualTakenAt = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  let missedToTakenRes = null;
  let duplicateTakenRes = null;
  let medAfterDuplicateRes = null;
  if (missedTargetLog) {
    missedToTakenRes = await requestApi(
      'PATCH',
      `/v1/profiles/${missedQaProfileId}/intake-logs/${missedTargetLog.logId}/status`,
      {
        token: ownerToken,
        body: {
          status: 'TAKEN',
          actualTakenAt: clientActualTakenAt,
          note: '오프라인 뒤늦은 복용 동기화',
        },
      },
    );
    duplicateTakenRes = await requestApi(
      'PATCH',
      `/v1/profiles/${missedQaProfileId}/intake-logs/${missedTargetLog.logId}/status`,
      {
        token: ownerToken,
        body: {
          status: 'TAKEN',
          actualTakenAt: clientActualTakenAt,
          note: '중복 재전송 방어 검증',
        },
      },
    );
    medAfterDuplicateRes = await requestApi(
      'GET',
      `/v1/profiles/${missedQaProfileId}/medications`,
      { token: ownerToken },
    );
  }
  const persistedMed = (medAfterDuplicateRes?.json?.data ?? []).find(
    (m) => m.medicationId === missedQaMedId,
  );
  const returnedTakenEpoch = missedToTakenRes?.json?.data?.actualTakenAt
    ? new Date(missedToTakenRes.json.data.actualTakenAt).getTime()
    : null;
  const expectedTakenEpoch = new Date(clientActualTakenAt).getTime();

  record(
    '21. [Phase 08] MISSED -> TAKEN actualTakenAt 보존 및 중복 재전송 400(remainingQuantity 미차감) 검증',
    Boolean(missedTargetLog) &&
      missedToTakenRes?.status === 200 &&
      missedToTakenRes?.json?.data?.previousStatus === 'MISSED' &&
      missedToTakenRes?.json?.data?.currentStatus === 'TAKEN' &&
      returnedTakenEpoch === expectedTakenEpoch &&
      Number(missedToTakenRes?.json?.data?.medicationRemainingQuantity) === 4 &&
      duplicateTakenRes?.status === 400 &&
      duplicateTakenRes?.json?.code === 'INTAKE_INVALID_STATUS_TRANSITION' &&
      Number(persistedMed?.remainingQuantity) === 4,
    {
      missedLogId: missedTargetLog?.logId ?? null,
      previousStatus: missedToTakenRes?.json?.data?.previousStatus ?? null,
      currentStatus: missedToTakenRes?.json?.data?.currentStatus ?? null,
      clientActualTakenAt,
      returnedActualTakenAt: missedToTakenRes?.json?.data?.actualTakenAt ?? null,
      duplicateStatus: duplicateTakenRes?.status ?? null,
      duplicateCode: duplicateTakenRes?.json?.code ?? null,
      remainingAfterDuplicate: persistedMed?.remainingQuantity ?? null,
    },
  );

  // 18. [Phase 08] Tier 1(검색) -> Tier 2(dur-check·약물 등록) -> Tier 3(상세) 선택적 조회 회귀 검증
  const tier1Search = await requestApi(
    'GET',
    `/v1/drugs/search?keyword=${encodeURIComponent('타이레놀')}&etcOtc=ALL&includeCanceled=false&page=0&size=5`,
    { token: ownerToken },
  );
  const tier1First = tier1Search.json?.data?.content?.[0];
  const tier2DurCheck = tier1First
    ? await requestApi('POST', `/v1/profiles/${missedQaProfileId}/medications/dur-check`, {
        token: ownerToken,
        body: { itemSeqs: [tier1First.itemSeq], includeActiveMedications: true },
      })
    : null;
  const tier2CreateMed = tier1First
    ? await requestApi('POST', `/v1/profiles/${missedQaProfileId}/medications`, {
        token: ownerToken,
        body: {
          itemSeq: tier1First.itemSeq,
          displayName: tier1First.itemName,
          dosageAmount: 1,
          dosageUnit: 'TABLET',
        },
      })
    : null;
  const tier3Detail = tier1First
    ? await requestApi(
        'GET',
        `/v1/drugs/${tier1First.itemSeq}?profileId=${missedQaProfileId}`,
        { token: ownerToken },
      )
    : null;

  record(
    '22. [Phase 08] Tier 1(drugs/search) -> Tier 2(dur-check·등록) -> Tier 3(drugs/{itemSeq}) 선택적 조회 회귀 검증',
    tier1Search.status === 200 &&
      Boolean(tier1First?.itemSeq) &&
      Boolean(tier1First?.dataSource) &&
      tier2DurCheck?.status === 200 &&
      Array.isArray(tier2DurCheck?.json?.data?.items) &&
      tier2CreateMed?.status === 201 &&
      Boolean(tier2CreateMed?.json?.data?.medicationId) &&
      tier3Detail?.status === 200 &&
      tier3Detail?.json?.data?.itemSeq === tier1First?.itemSeq &&
      Boolean(tier3Detail?.json?.data?.consultationNotice) &&
      Array.isArray(tier3Detail?.json?.data?.warnings),
    {
      tier1ItemSeq: tier1First?.itemSeq ?? null,
      tier1DataSource: tier1First?.dataSource ?? null,
      tier2DurStatus: tier2DurCheck?.status ?? null,
      tier2MedStatus: tier2CreateMed?.status ?? null,
      tier3DetailStatus: tier3Detail?.status ?? null,
      tier3HasConsultationNotice: Boolean(tier3Detail?.json?.data?.consultationNotice),
    },
  );

  // 19. [Phase 11] 비밀번호 변경 (PATCH /api/v1/users/me/password) 불일치 방어·정상 변경·새 비밀번호 재로그인 검증
  const newEditorPassword = 'NewPassword456!';
  const editorPwMismatch = await requestApi('PATCH', '/v1/users/me/password', {
    token: editorToken,
    body: { currentPassword: 'WrongPassword999!', newPassword: newEditorPassword },
  });
  const editorPwChangeOk = await requestApi('PATCH', '/v1/users/me/password', {
    token: editorToken,
    body: { currentPassword: password, newPassword: newEditorPassword },
  });
  const editorOldPwLoginFail = await requestApi('POST', '/v1/auth/login', {
    body: { email: editorEmail, password },
  });
  const editorNewPwLoginOk = await requestApi('POST', '/v1/auth/login', {
    body: { email: editorEmail, password: newEditorPassword },
  });
  const editorNewToken = editorNewPwLoginOk.json?.data?.accessToken;

  record(
    '23. [Phase 11] PATCH /users/me/password 불일치(400 USER_PASSWORD_MISMATCH)·정상 변경(200)·새 비밀번호 재로그인 검증',
    editorPwMismatch.status === 400 &&
      editorPwMismatch.json?.code === 'USER_PASSWORD_MISMATCH' &&
      editorPwChangeOk.status === 200 &&
      editorOldPwLoginFail.status === 401 &&
      editorOldPwLoginFail.json?.code === 'AUTH_INVALID_CREDENTIALS' &&
      editorNewPwLoginOk.status === 200 &&
      Boolean(editorNewToken),
    {
      mismatchStatus: editorPwMismatch.status,
      mismatchCode: editorPwMismatch.json?.code,
      changeStatus: editorPwChangeOk.status,
      oldLoginStatus: editorOldPwLoginFail.status,
      newLoginStatus: editorNewPwLoginOk.status,
    },
  );

  // 20. [Phase 11] 다건 일괄 복약 체크 (PATCH .../intake-logs/batch-status) 및 alreadyUpdated 멱등 건너뜀·잔여 수량 중복 미차감 검증
  const batchMedA = await requestApi('POST', `/v1/profiles/${seniorProfileId}/medications`, {
    token: ownerToken,
    body: {
      displayName: '일괄체크약A',
      groupName: '점심묶음',
      dosageAmount: 1,
      dosageUnit: 'TABLET',
      totalQuantity: 10,
      remainingQuantity: 10,
    },
  });
  const batchMedB = await requestApi('POST', `/v1/profiles/${seniorProfileId}/medications`, {
    token: ownerToken,
    body: {
      displayName: '일괄체크약B',
      groupName: '점심묶음',
      dosageAmount: 1,
      dosageUnit: 'TABLET',
      totalQuantity: 10,
      remainingQuantity: 10,
    },
  });
  const batchMedC = await requestApi('POST', `/v1/profiles/${seniorProfileId}/medications`, {
    token: ownerToken,
    body: {
      displayName: '일괄체크약C',
      groupName: '점심묶음',
      dosageAmount: 1,
      dosageUnit: 'TABLET',
      totalQuantity: 10,
      remainingQuantity: 10,
    },
  });
  const batchMedAId = batchMedA.json?.data?.medicationId;
  const batchMedBId = batchMedB.json?.data?.medicationId;
  const batchMedCId = batchMedC.json?.data?.medicationId;

  for (const medIdForBatch of [batchMedAId, batchMedBId, batchMedCId]) {
    await requestApi('POST', `/v1/profiles/${seniorProfileId}/schedules`, {
      token: ownerToken,
      body: {
        medicationId: medIdForBatch,
        scheduleType: 'TIME_SLOT',
        timeSlot: 'LUNCH',
        mealTiming: 'AFTER_MEAL',
        daysOfWeek: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
        startDate: today,
        alarmEnabled: true,
      },
    });
  }

  const checklistBeforeBatchStatus = await requestApi(
    'GET',
    `/v1/profiles/${seniorProfileId}/intake-logs?date=${today}`,
    { token: ownerToken },
  );
  const logsBeforeBatch = checklistBeforeBatchStatus.json?.data?.logs ?? [];
  const batchLogA = logsBeforeBatch.find((l) => l.medicationId === batchMedAId);
  const batchLogB = logsBeforeBatch.find((l) => l.medicationId === batchMedBId);
  const batchLogC = logsBeforeBatch.find((l) => l.medicationId === batchMedCId);

  const batchStatusFirst =
    batchLogA && batchLogB
      ? await requestApi('PATCH', `/v1/profiles/${seniorProfileId}/intake-logs/batch-status`, {
          token: ownerToken,
          body: {
            logIds: [batchLogA.logId, batchLogB.logId],
            status: 'TAKEN',
            note: '점심 약물 일괄 체크',
          },
        })
      : null;

  const batchStatusIdempotent =
    batchLogA && batchLogC
      ? await requestApi('PATCH', `/v1/profiles/${seniorProfileId}/intake-logs/batch-status`, {
          token: ownerToken,
          body: {
            logIds: [batchLogA.logId, batchLogC.logId],
            status: 'TAKEN',
            note: '기 완료 항목 포함 재일괄 체크',
          },
        })
      : null;

  const medsAfterBatchStatus = await requestApi(
    'GET',
    `/v1/profiles/${seniorProfileId}/medications`,
    { token: ownerToken },
  );
  const persistedMedA = (medsAfterBatchStatus.json?.data ?? []).find(
    (m) => m.medicationId === batchMedAId,
  );
  const persistedMedB = (medsAfterBatchStatus.json?.data ?? []).find(
    (m) => m.medicationId === batchMedBId,
  );
  const persistedMedC = (medsAfterBatchStatus.json?.data ?? []).find(
    (m) => m.medicationId === batchMedCId,
  );
  const idempotentItemA = (batchStatusIdempotent?.json?.data?.items ?? []).find(
    (item) => item.logId === batchLogA?.logId,
  );
  const idempotentItemC = (batchStatusIdempotent?.json?.data?.items ?? []).find(
    (item) => item.logId === batchLogC?.logId,
  );

  record(
    '24. [Phase 11] PATCH .../intake-logs/batch-status 다건 일괄 TAKEN·alreadyUpdated 멱등 건너뜀·잔여 수량 중복 미차감 검증',
    batchStatusFirst?.status === 200 &&
      batchStatusFirst?.json?.data?.updatedCount === 2 &&
      batchStatusFirst?.json?.data?.skippedCount === 0 &&
      batchStatusIdempotent?.status === 200 &&
      batchStatusIdempotent?.json?.data?.updatedCount === 1 &&
      batchStatusIdempotent?.json?.data?.skippedCount === 1 &&
      idempotentItemA?.alreadyUpdated === true &&
      idempotentItemC?.alreadyUpdated === false &&
      Number(persistedMedA?.remainingQuantity) === 9 &&
      Number(persistedMedB?.remainingQuantity) === 9 &&
      Number(persistedMedC?.remainingQuantity) === 9,
    {
      firstUpdated: batchStatusFirst?.json?.data?.updatedCount ?? null,
      firstSkipped: batchStatusFirst?.json?.data?.skippedCount ?? null,
      secondUpdated: batchStatusIdempotent?.json?.data?.updatedCount ?? null,
      secondSkipped: batchStatusIdempotent?.json?.data?.skippedCount ?? null,
      itemAAlreadyUpdated: idempotentItemA?.alreadyUpdated ?? null,
      itemCAlreadyUpdated: idempotentItemC?.alreadyUpdated ?? null,
      remainingA: persistedMedA?.remainingQuantity ?? null,
      remainingB: persistedMedB?.remainingQuantity ?? null,
      remainingC: persistedMedC?.remainingQuantity ?? null,
    },
  );

  // 21. [Phase 11] public/sw.js CAREGIVER_TAKEN_ALERT 단건·일괄 페이로드 파싱 및 checkedByUserName 포함 딥링크 URL 생성 검증
  const parsedCaregiverSingle = swContext.parseWebPushPayload({
    json: () => ({
      title: '가족 대리 복약 완료',
      body: 'QA공동관리자님이 어머니QA님의 복약을 완료했습니다.',
      url: `/profiles/${seniorProfileId}/intake-logs`,
      tag: `caregiver-taken-${batchLogA?.logId ?? 1}`,
      data: {
        type: 'CAREGIVER_TAKEN_ALERT',
        profileId: seniorProfileId,
        intakeLogId: batchLogA?.logId ?? 1,
        intakeLogIds: [batchLogA?.logId ?? 1],
        count: 1,
        checkedByUserName: '  QA공동관리자  ',
      },
    }),
  });
  const caregiverSingleUrl = new URL(
    swContext.resolveNotificationTargetUrl(parsedCaregiverSingle.data, 'http://localhost:5173'),
  );
  const caregiverBatchIds = [batchLogA?.logId ?? 1, batchLogB?.logId ?? 2];
  const parsedCaregiverBatch = swContext.parseWebPushPayload({
    json: () => ({
      title: '가족 대리 복약 완료',
      body: 'QA공동관리자님이 어머니QA님의 약물 2건 복약을 완료했습니다.',
      url: `/profiles/${seniorProfileId}/intake-logs`,
      tag: `caregiver-taken-batch-${caregiverBatchIds[0]}`,
      data: {
        type: 'CAREGIVER_TAKEN_ALERT',
        profileId: seniorProfileId,
        intakeLogId: caregiverBatchIds[0],
        intakeLogIds: caregiverBatchIds,
        count: caregiverBatchIds.length,
        groupName: '점심묶음',
        checkedByUserName: 'QA공동관리자',
      },
    }),
  });
  const caregiverBatchUrl = new URL(
    swContext.resolveNotificationTargetUrl(parsedCaregiverBatch.data, 'http://localhost:5173'),
  );

  record(
    '25. [Phase 11] sw.js CAREGIVER_TAKEN_ALERT 단건·일괄 페이로드 파싱 및 checkedByUserName 포함 딥링크 URL 검증',
    parsedCaregiverSingle.data.checkedByUserName === 'QA공동관리자' &&
      caregiverSingleUrl.pathname === `/profiles/${seniorProfileId}/intake-logs` &&
      caregiverSingleUrl.searchParams.get('notificationType') === 'CAREGIVER_TAKEN_ALERT' &&
      caregiverSingleUrl.searchParams.get('intakeLogId') === String(caregiverBatchIds[0]) &&
      !caregiverSingleUrl.searchParams.has('intakeLogIds') &&
      caregiverSingleUrl.searchParams.get('checkedByUserName') === 'QA공동관리자' &&
      caregiverBatchUrl.searchParams.get('notificationType') === 'CAREGIVER_TAKEN_ALERT' &&
      caregiverBatchUrl.searchParams.get('intakeLogIds') === caregiverBatchIds.join(',') &&
      caregiverBatchUrl.searchParams.get('groupName') === '점심묶음' &&
      caregiverBatchUrl.searchParams.get('checkedByUserName') === 'QA공동관리자',
    {
      singleUrl: caregiverSingleUrl.pathname + caregiverSingleUrl.search,
      batchUrl: caregiverBatchUrl.pathname + caregiverBatchUrl.search,
    },
  );

  // 22. [Phase 11] DELETE /api/v1/users/me 비밀번호 불일치 방어·정상 탈퇴·공유 대리 체크 이력 익명 보존·재접근 차단 검증
  const editorDeleteMismatch = await requestApi('DELETE', '/v1/users/me', {
    token: editorNewToken,
    body: { currentPassword: 'WrongPassword999!' },
  });
  const editorDeleteOk = await requestApi('DELETE', '/v1/users/me', {
    token: editorNewToken,
    body: { currentPassword: newEditorPassword },
  });
  const checklistAfterEditorDelete = await requestApi(
    'GET',
    `/v1/profiles/${seniorProfileId}/intake-logs?date=${today}`,
    { token: ownerToken },
  );
  const preservedSlotLog = (checklistAfterEditorDelete.json?.data?.logs ?? []).find(
    (l) => l.logId === slotLog.logId,
  );
  const deletedEditorReaccess = await requestApi('GET', '/v1/users/me', {
    token: editorNewToken,
  });
  const deletedEditorRelogin = await requestApi('POST', '/v1/auth/login', {
    body: { email: editorEmail, password: newEditorPassword },
  });

  record(
    '26. [Phase 11] DELETE /users/me 불일치(400 USER_PASSWORD_MISMATCH)·정상 탈퇴(200)·대리 체크 이력 익명 보존·재접근 차단 검증',
    editorDeleteMismatch.status === 400 &&
      editorDeleteMismatch.json?.code === 'USER_PASSWORD_MISMATCH' &&
      editorDeleteOk.status === 200 &&
      Boolean(preservedSlotLog) &&
      preservedSlotLog?.status === 'TAKEN' &&
      preservedSlotLog?.checkedByUserName === null &&
      (deletedEditorReaccess.status === 401 || deletedEditorReaccess.status === 404) &&
      deletedEditorRelogin.status === 401 &&
      deletedEditorRelogin.json?.code === 'AUTH_INVALID_CREDENTIALS',
    {
      mismatchStatus: editorDeleteMismatch.status,
      mismatchCode: editorDeleteMismatch.json?.code,
      deleteStatus: editorDeleteOk.status,
      preservedLogStatus: preservedSlotLog?.status ?? null,
      preservedCheckedBy: preservedSlotLog?.checkedByUserName,
      reaccessStatus: deletedEditorReaccess.status,
      reloginStatus: deletedEditorRelogin.status,
      reloginCode: deletedEditorRelogin.json?.code,
    },
  );

  // 23. [Phase 12] 알림 세부 설정/DND (GET/PATCH /v1/notifications/preferences)
  const prefGet = await requestApi('GET', '/v1/notifications/preferences', { token: ownerToken });
  const prefPatchOk = await requestApi('PATCH', '/v1/notifications/preferences', {
    token: ownerToken,
    body: {
      quietHoursEnabled: true,
      quietStartTime: '22:00',
      quietEndTime: '07:00',
      receiveIntakeReminder: true,
      receiveMissedAlert: true,
      receiveCaregiverTakenAlert: false,
      receiveLowStockAlert: true,
    },
  });
  const prefPatchSameTimeFail = await requestApi('PATCH', '/v1/notifications/preferences', {
    token: ownerToken,
    body: {
      quietHoursEnabled: true,
      quietStartTime: '22:00',
      quietEndTime: '22:00',
    },
  });
  record(
    '27. [Phase 12] 알림 세부 설정·자정 경계 DND(22:00~07:00) 수정 및 동일 시각 차단 검증',
    prefGet.status === 200 &&
      prefPatchOk.status === 200 &&
      prefPatchOk.json?.data?.quietHoursEnabled === true &&
      String(prefPatchOk.json?.data?.quietStartTime).startsWith('22:00') &&
      String(prefPatchOk.json?.data?.quietEndTime).startsWith('07:00') &&
      prefPatchOk.json?.data?.receiveCaregiverTakenAlert === false &&
      prefPatchSameTimeFail.status === 400,
    {
      getStatus: prefGet.status,
      patchStatus: prefPatchOk.status,
      quietStart: prefPatchOk.json?.data?.quietStartTime,
      quietEnd: prefPatchOk.json?.data?.quietEndTime,
      sameTimeStatus: prefPatchSameTimeFail.status,
      sameTimeCode: prefPatchSameTimeFail.json?.code,
    },
  );

  // 24. [Phase 12] 인앱 알림 이력함 (조회·단건/전체 읽음) 및 sw.js LOW_STOCK_ALERT 딥링크 검증
  const notifList = await requestApi('GET', '/v1/notifications?unreadOnly=false&page=0&size=20', {
    token: ownerToken,
  });
  const notifItems = notifList.json?.data?.notifications?.content ?? [];
  const firstNotifId = notifItems[0]?.notificationId ?? null;
  const notifReadOne = firstNotifId
    ? await requestApi('PATCH', `/v1/notifications/${firstNotifId}/read`, { token: ownerToken })
    : null;
  const notifReadAll = await requestApi('PATCH', '/v1/notifications/read-all', { token: ownerToken });
  const parsedLowStockPush = swContext.parseWebPushPayload({
    json: () => ({
      title: '약물 소진 임박 알림',
      body: '어머니QA님의 약물이 곧 소진됩니다.',
      tag: `low-stock-${rhinitisMedId}`,
      data: {
        type: 'LOW_STOCK_ALERT',
        profileId: seniorProfileId,
        medicationId: rhinitisMedId,
        daysRemaining: 2,
      },
    }),
  });
  const lowStockUrl = new URL(
    swContext.resolveNotificationTargetUrl(parsedLowStockPush.data, 'http://localhost:5173'),
  );
  record(
    '28. [Phase 12] 인앱 알림 이력함 조회·단건/전체 읽음 및 sw.js LOW_STOCK_ALERT 딥링크 검증',
    notifList.status === 200 &&
      typeof notifList.json?.data?.unreadCount === 'number' &&
      Array.isArray(notifItems) &&
      (firstNotifId === null || (notifReadOne?.status === 200 && notifReadOne?.json?.data?.read === true)) &&
      notifReadAll.status === 200 &&
      typeof notifReadAll.json?.data?.updatedCount === 'number' &&
      lowStockUrl.pathname === `/profiles/${seniorProfileId}/medications` &&
      lowStockUrl.searchParams.get('notificationType') === 'LOW_STOCK_ALERT',
    {
      listStatus: notifList.status,
      unreadCount: notifList.json?.data?.unreadCount,
      itemCount: notifItems.length,
      readOneStatus: notifReadOne?.status ?? 'skipped-empty',
      readAllUpdated: notifReadAll.json?.data?.updatedCount,
      lowStockUrl: lowStockUrl.pathname + lowStockUrl.search,
    },
  );

  // 25. [Phase 12] 가족 전체 오늘 대시보드 (GET /v1/dashboard/today)
  const familyDashboard = await requestApi('GET', `/v1/dashboard/today?date=${today}`, {
    token: ownerToken,
  });
  const dashProfiles = familyDashboard.json?.data?.profiles ?? [];
  const dashSenior = dashProfiles.find((p) => p.profileId === seniorProfileId);
  record(
    '29. [Phase 12] 가족 전체 오늘 대시보드 (GET /v1/dashboard/today) 집계 및 프로필 요약 검증',
    familyDashboard.status === 200 &&
      Number(familyDashboard.json?.data?.totalProfiles) >= 2 &&
      Boolean(dashSenior) &&
      typeof dashSenior?.adherenceRate === 'number' &&
      typeof dashSenior?.lowStockMedicationCount === 'number',
    {
      totalProfiles: familyDashboard.json?.data?.totalProfiles,
      totalPendingCount: familyDashboard.json?.data?.totalPendingCount,
      seniorAdherenceRate: dashSenior?.adherenceRate ?? null,
      seniorLowStockCount: dashSenior?.lowStockMedicationCount ?? null,
    },
  );

  // 26. [Phase 12] PRN 약물 등록 -> 1차 기록 -> 409 안전 가드 -> force:true -> 목록 -> 삭제(수량 복원)
  const prnMedCreate = await requestApi('POST', `/v1/profiles/${seniorProfileId}/medications`, {
    token: ownerToken,
    body: {
      displayName: 'QA두통PRN약',
      dosageAmount: 1,
      dosageUnit: 'TABLET',
      totalQuantity: 10,
      remainingQuantity: 10,
      prn: true,
      minIntervalHours: 4,
      maxDailyDoses: 3,
    },
  });
  const prnMedId = prnMedCreate.json?.data?.medicationId;
  const prnFirstLog = prnMedId
    ? await requestApi('POST', `/v1/profiles/${seniorProfileId}/intake-logs/prn`, {
        token: ownerToken,
        body: { medicationId: prnMedId, dosageAmount: 1, note: '1차 두통 복용', force: false },
      })
    : null;
  const prnGuardBlocked = prnMedId
    ? await requestApi('POST', `/v1/profiles/${seniorProfileId}/intake-logs/prn`, {
        token: ownerToken,
        body: { medicationId: prnMedId, dosageAmount: 1, note: '간격 미달 시도', force: false },
      })
    : null;
  const prnForceOk = prnMedId
    ? await requestApi('POST', `/v1/profiles/${seniorProfileId}/intake-logs/prn`, {
        token: ownerToken,
        body: { medicationId: prnMedId, dosageAmount: 1, note: '강제 확인 복용', force: true },
      })
    : null;
  const prnListRes = await requestApi(
    'GET',
    `/v1/profiles/${seniorProfileId}/intake-logs/prn?startDate=${today}&endDate=${today}`,
    { token: ownerToken },
  );
  const prnForceLogId = prnForceOk?.json?.data?.prnLogId;
  const prnDeleteRes = prnForceLogId
    ? await requestApi('DELETE', `/v1/profiles/${seniorProfileId}/intake-logs/prn/${prnForceLogId}`, {
        token: ownerToken,
      })
    : null;
  const prnMedAfterDelete = prnMedId
    ? await requestApi('GET', `/v1/profiles/${seniorProfileId}/medications/${prnMedId}`, {
        token: ownerToken,
      })
    : null;
  record(
    '30. [Phase 12] PRN 등록->기록->409(PRN_SAFETY_GUARD_TRIGGERED)->force:true->삭제(수량 복원) 검증',
    prnMedCreate.status === 201 &&
      prnMedCreate.json?.data?.prn === true &&
      prnFirstLog?.status === 201 &&
      Number(prnFirstLog?.json?.data?.remainingQuantity) === 9 &&
      prnGuardBlocked?.status === 409 &&
      prnGuardBlocked?.json?.code === 'PRN_SAFETY_GUARD_TRIGGERED' &&
      prnForceOk?.status === 201 &&
      prnForceOk?.json?.data?.safetyOverride === true &&
      Number(prnForceOk?.json?.data?.remainingQuantity) === 8 &&
      prnListRes.status === 200 &&
      (prnListRes.json?.data ?? []).filter((item) => item.medicationId === prnMedId).length >= 2 &&
      prnDeleteRes?.status === 200 &&
      Number(prnMedAfterDelete?.json?.data?.remainingQuantity) === 9,
    {
      prnMedId,
      firstRemaining: prnFirstLog?.json?.data?.remainingQuantity,
      guardStatus: prnGuardBlocked?.status,
      guardCode: prnGuardBlocked?.json?.code,
      forceSafetyOverride: prnForceOk?.json?.data?.safetyOverride,
      forceRemaining: prnForceOk?.json?.data?.remainingQuantity,
      deleteStatus: prnDeleteRes?.status,
      restoredRemaining: prnMedAfterDelete?.json?.data?.remainingQuantity,
    },
  );

  // 27. [Phase 12] 약물 리필 등록·이력 조회·소진 D-Day (daysRemaining) 검증
  const medBeforeRefill = await requestApi(
    'GET',
    `/v1/profiles/${seniorProfileId}/medications/${rhinitisMedId}`,
    { token: ownerToken },
  );
  const beforeRefillQty = Number(medBeforeRefill.json?.data?.remainingQuantity ?? 0);
  const refillCreate = await requestApi(
    'POST',
    `/v1/profiles/${seniorProfileId}/medications/${rhinitisMedId}/refill`,
    {
      token: ownerToken,
      body: { addedQuantity: 10, updateTotalQuantity: true, memo: 'QA 약국 재처방 리필' },
    },
  );
  const refillLogs = await requestApi(
    'GET',
    `/v1/profiles/${seniorProfileId}/medications/${rhinitisMedId}/refills`,
    { token: ownerToken },
  );
  const medAfterRefill = await requestApi(
    'GET',
    `/v1/profiles/${seniorProfileId}/medications/${rhinitisMedId}`,
    { token: ownerToken },
  );
  record(
    '31. [Phase 12] 약물 리필 등록·이력 조회 및 소진 D-Day(daysRemaining) 산출 검증',
    refillCreate.status === 201 &&
      Number(refillCreate.json?.data?.addedQuantity) === 10 &&
      refillLogs.status === 200 &&
      Array.isArray(refillLogs.json?.data) &&
      refillLogs.json.data.length >= 1 &&
      medAfterRefill.status === 200 &&
      Number(medAfterRefill.json?.data?.remainingQuantity) === beforeRefillQty + 10 &&
      typeof medAfterRefill.json?.data?.daysRemaining === 'number',
    {
      beforeRefillQty,
      afterRefillQty: medAfterRefill.json?.data?.remainingQuantity,
      refillHistoryCount: refillLogs.json?.data?.length,
      daysRemaining: medAfterRefill.json?.data?.daysRemaining,
      estimatedDepletionDate: medAfterRefill.json?.data?.estimatedDepletionDate,
    },
  );

  // 28. [Phase 12] 복약 이상반응·증상 메모 CRUD (POST/GET/PATCH/DELETE .../symptoms)
  const symptomCreate = await requestApi('POST', `/v1/profiles/${seniorProfileId}/symptoms`, {
    token: ownerToken,
    body: {
      medicationId: rhinitisMedId,
      occurredAt: new Date().toISOString(),
      severity: 'MILD',
      symptoms: ['속쓰림', '졸림'],
      memo: '식후 복용 후 가벼운 졸림',
    },
  });
  const symptomLogId = symptomCreate.json?.data?.symptomLogId;
  const symptomList = await requestApi(
    'GET',
    `/v1/profiles/${seniorProfileId}/symptoms?startDate=${today}&endDate=${today}&page=0&size=10`,
    { token: ownerToken },
  );
  const symptomUpdate = symptomLogId
    ? await requestApi('PATCH', `/v1/profiles/${seniorProfileId}/symptoms/${symptomLogId}`, {
        token: ownerToken,
        body: { severity: 'MODERATE', symptoms: ['속쓰림', '어지러움'], memo: '증상 메모 수정' },
      })
    : null;
  const symptomDelete = symptomLogId
    ? await requestApi('DELETE', `/v1/profiles/${seniorProfileId}/symptoms/${symptomLogId}`, {
        token: ownerToken,
      })
    : null;
  record(
    '32. [Phase 12] 복약 이상반응·증상 메모 CRUD (POST/GET/PATCH/DELETE .../symptoms) 검증',
    symptomCreate.status === 201 &&
      Boolean(symptomLogId) &&
      symptomList.status === 200 &&
      (symptomList.json?.data?.content ?? []).some((s) => s.symptomLogId === symptomLogId) &&
      symptomUpdate?.status === 200 &&
      symptomUpdate?.json?.data?.severity === 'MODERATE' &&
      symptomDelete?.status === 200,
    {
      symptomLogId,
      listTotal: symptomList.json?.data?.totalElements,
      updatedSeverity: symptomUpdate?.json?.data?.severity,
      deleteStatus: symptomDelete?.status,
    },
  );

  // 29. [Phase 12] 병원·약국 진료 요약 리포트 (GET .../reports/medical-summary)
  const medicalReport = await requestApi(
    'GET',
    `/v1/profiles/${seniorProfileId}/reports/medical-summary?days=30`,
    { token: ownerToken },
  );
  const reportData = medicalReport.json?.data;
  record(
    '33. [Phase 12] 병원·약국 진료 요약 리포트 (GET .../reports/medical-summary?days=30) 구조 검증',
    medicalReport.status === 200 &&
      reportData?.days === 30 &&
      reportData?.patientInfo?.profileId === seniorProfileId &&
      Array.isArray(reportData?.activeMedications) &&
      reportData.activeMedications.length >= 1 &&
      typeof reportData?.adherenceSummary?.adherenceRate === 'number' &&
      typeof reportData?.recentPrnSummary?.totalPrnCount === 'number' &&
      Array.isArray(reportData?.recentSymptoms),
    {
      days: reportData?.days,
      activeMedCount: reportData?.activeMedications?.length,
      adherenceRate: reportData?.adherenceSummary?.adherenceRate,
      prnTotal: reportData?.recentPrnSummary?.totalPrnCount,
      symptomCount: reportData?.recentSymptoms?.length,
    },
  );

  // 30. [Phase 12] 복약 스트릭·취약 시간대 인사이트 (GET .../statistics/insights)
  const insightsRes = await requestApi(
    'GET',
    `/v1/profiles/${seniorProfileId}/statistics/insights?days=30`,
    { token: ownerToken },
  );
  const insightsData = insightsRes.json?.data;
  record(
    '34. [Phase 12] 복약 스트릭·취약 시간대 인사이트 (GET .../statistics/insights) 검증',
    insightsRes.status === 200 &&
      typeof insightsData?.currentStreakDays === 'number' &&
      typeof insightsData?.longestStreakDays === 'number' &&
      Array.isArray(insightsData?.byTimeSlot),
    {
      currentStreakDays: insightsData?.currentStreakDays,
      longestStreakDays: insightsData?.longestStreakDays,
      weakestTimeSlot: insightsData?.weakestTimeSlot,
      slotCount: insightsData?.byTimeSlot?.length,
    },
  );

  // 31. [Phase 12] 복약 이력 CSV(UTF-8 BOM)/JSON 백업 다운로드 (GET .../intake-logs/export)
  const csvExportRaw = await fetch(
    `${BASE_URL}/v1/profiles/${seniorProfileId}/intake-logs/export?startDate=${today}&endDate=${today}&format=csv&includePrn=true&bom=true`,
    { headers: { Authorization: `Bearer ${ownerToken}` } },
  );
  const csvBytes = new Uint8Array(await csvExportRaw.arrayBuffer());
  const hasUtf8Bom = csvBytes.length >= 3 && csvBytes[0] === 0xef && csvBytes[1] === 0xbb && csvBytes[2] === 0xbf;
  const csvDisposition = csvExportRaw.headers.get('content-disposition') ?? '';

  const jsonExportRaw = await fetch(
    `${BASE_URL}/v1/profiles/${seniorProfileId}/intake-logs/export?startDate=${today}&endDate=${today}&format=json&includePrn=true`,
    { headers: { Authorization: `Bearer ${ownerToken}` } },
  );
  const jsonExportText = await jsonExportRaw.text();
  let jsonExportParsed = null;
  try {
    jsonExportParsed = JSON.parse(jsonExportText);
  } catch {
    jsonExportParsed = null;
  }

  const exportRangeFail = await requestApi(
    'GET',
    `/v1/profiles/${seniorProfileId}/intake-logs/export?startDate=2025-01-01&endDate=2026-11-20&format=csv`,
    { token: ownerToken },
  );
  record(
    '35. [Phase 12] 복약 이력 CSV(UTF-8 BOM)/JSON 백업 다운로드(yakieum-intake-*) 및 366일 초과 차단 검증',
    csvExportRaw.status === 200 &&
      hasUtf8Bom &&
      csvDisposition.toLowerCase().includes('attachment') &&
      csvDisposition.includes('yakieum-intake-') &&
      jsonExportRaw.status === 200 &&
      jsonExportParsed !== null &&
      exportRangeFail.status === 400,
    {
      csvStatus: csvExportRaw.status,
      hasUtf8Bom,
      csvDisposition,
      csvBytesLength: csvBytes.length,
      jsonStatus: jsonExportRaw.status,
      rangeFailStatus: exportRangeFail.status,
      rangeFailCode: exportRangeFail.json?.code,
    },
  );

  // 32. [Phase 12] 낱알 식별 (GET /v1/drugs/identify) 및 이메일 비밀번호 재설정 요청(계정 열거 방지 200)·무효 토큰 차단
  const pillIdentifyOk = await requestApi(
    'GET',
    `/v1/drugs/identify?shape=${encodeURIComponent('원형')}&color=${encodeURIComponent('하양')}&page=0&size=5`,
    { token: ownerToken },
  );
  const pillIdentifyEmptyFail = await requestApi('GET', '/v1/drugs/identify?page=0&size=5', {
    token: ownerToken,
  });
  const pwResetExisting = await requestApi('POST', '/v1/auth/password-reset/request', {
    body: { email: ownerEmail },
  });
  const pwResetNonExisting = await requestApi('POST', '/v1/auth/password-reset/request', {
    body: { email: `nonexistent_${ts}@yakieum.com` },
  });
  const pwResetInvalidToken = await requestApi('POST', '/v1/auth/password-reset/confirm', {
    body: { token: 'invalid-reset-token-qa', newPassword: 'NewResetPassword1!' },
  });
  const pillIdentifyHandledProperly =
    (pillIdentifyOk.status === 200 && Array.isArray(pillIdentifyOk.json?.data?.content)) ||
    ((pillIdentifyOk.status === 502 || pillIdentifyOk.status === 503) &&
      pillIdentifyOk.json?.code === 'DRUG_EXTERNAL_API_ERROR');
  record(
    '36. [Phase 12] 낱알 식별 검색(GET /v1/drugs/identify) 및 비밀번호 재설정(계정 열거 방지 200·무효 토큰 차단) 검증',
    pillIdentifyHandledProperly &&
      pillIdentifyEmptyFail.status === 400 &&
      pwResetExisting.status === 200 &&
      pwResetNonExisting.status === 200 &&
      pwResetInvalidToken.status === 400 &&
      pwResetInvalidToken.json?.code === 'AUTH_PASSWORD_RESET_TOKEN_INVALID',
    {
      identifyStatus: pillIdentifyOk.status,
      identifyCode: pillIdentifyOk.json?.code ?? (pillIdentifyOk.json?.success ? 'SUCCESS' : null),
      identifyTotal: pillIdentifyOk.json?.data?.totalElements ?? null,
      identifyEmptyStatus: pillIdentifyEmptyFail.status,
      resetExistingStatus: pwResetExisting.status,
      resetNonExistingStatus: pwResetNonExisting.status,
      invalidTokenCode: pwResetInvalidToken.json?.code,
    },
  );

  // 33. [Phase 12] 처방전·약봉투 OCR 초안 (POST .../medications/ocr-draft, multipart/form-data)
  const invalidOcrForm = new FormData();
  invalidOcrForm.append('file', new Blob(['not-an-image'], { type: 'text/plain' }), 'sample.txt');
  const ocrInvalidMimeRes = await fetch(
    `${BASE_URL}/v1/profiles/${seniorProfileId}/medications/ocr-draft`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: invalidOcrForm,
    },
  );
  const ocrInvalidMimeJson = await ocrInvalidMimeRes.json().catch(() => null);

  // 최소 1x1 유효 PNG 바이너리
  const png1x1Bytes = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  );
  const validOcrForm = new FormData();
  validOcrForm.append('file', new Blob([png1x1Bytes], { type: 'image/png' }), 'prescription.png');
  const ocrValidPngRes = await fetch(
    `${BASE_URL}/v1/profiles/${seniorProfileId}/medications/ocr-draft`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: validOcrForm,
    },
  );
  const ocrValidPngJson = await ocrValidPngRes.json().catch(() => null);
  const ocrValidHandledProperly =
    (ocrValidPngRes.status === 200 && Array.isArray(ocrValidPngJson?.data?.items)) ||
    ((ocrValidPngRes.status === 502 || ocrValidPngRes.status === 503) &&
      ocrValidPngJson?.code === 'OCR_EXTERNAL_API_ERROR');
  record(
    '37. [Phase 12] 처방전 OCR 초안(multipart/form-data) MIME 차단(400 OCR_INVALID_IMAGE) 및 PNG 요청 계약 검증',
    ocrInvalidMimeRes.status === 400 &&
      ocrInvalidMimeJson?.code === 'OCR_INVALID_IMAGE' &&
      ocrValidHandledProperly,
    {
      invalidMimeStatus: ocrInvalidMimeRes.status,
      invalidMimeCode: ocrInvalidMimeJson?.code,
      validPngStatus: ocrValidPngRes.status,
      validPngCode: ocrValidPngJson?.code ?? (ocrValidPngJson?.success ? 'SUCCESS' : null),
    },
  );

  // 34. [Phase 19 · Phase 22] Web Push 테스트 알림 즉시 진단(POST /v1/notifications/test) 및 sw.js v3(meta.osNotification·setAppBadge·pushsubscriptionchange) 검증
  const testPushUnauth = await requestApi('POST', '/v1/notifications/test');
  const testPushOk = await requestApi('POST', '/v1/notifications/test', {
    token: ownerToken,
  });
  const testPushData = testPushOk.json?.data;

  // sw.js v3 VM 실행으로 APP_SHELL_CACHE v3, TEST_NOTIFICATION 경로, meta.osNotification 텔레메트리, setAppBadge 및 pushsubscriptionchange 검증
  const swEventHandlers = {};
  const swPostedMessages = [];
  const swShownNotifications = [];
  const swBadgeCalls = [];
  const swResubscribeCalls = [];
  let swShowShouldFail = false;
  const swBroadcastCtx = {
    self: {
      location: { origin: 'http://localhost:5173' },
      skipWaiting: () => {},
      navigator: {
        setAppBadge: async (count) => {
          swBadgeCalls.push(count);
        },
      },
      clients: {
        claim: async () => {},
        matchAll: async () => [
          {
            url: 'http://localhost:5173/settings?tab=notifications',
            postMessage: (msg) => swPostedMessages.push({ target: 'same-origin', msg }),
          },
          {
            url: 'https://evil.example.com/',
            postMessage: (msg) => swPostedMessages.push({ target: 'cross-origin', msg }),
          },
        ],
        openWindow: async () => {},
      },
      registration: {
        showNotification: async (title, opts) => {
          if (swShowShouldFail) {
            throw new Error('OS notification blocked');
          }
          swShownNotifications.push({ title, opts });
        },
        getNotifications: async ({ tag } = {}) =>
          swShownNotifications.filter((n) => !tag || n.opts?.tag === tag),
        pushManager: {
          subscribe: async (opts) => {
            swResubscribeCalls.push(opts);
            return { endpoint: 'https://fcm.googleapis.com/fcm/send/rotated-sub' };
          },
        },
      },
      addEventListener: (name, fn) => {
        swEventHandlers[name] = fn;
      },
    },
    URL,
  };
  vm.runInNewContext(swCode, swBroadcastCtx);

  // (a) TEST_NOTIFICATION 성공: showNotification ok=true, activeCount=1, setAppBadge 미호출
  let swPushWaitPromise = Promise.resolve();
  swEventHandlers.push?.({
    data: {
      json: () => ({
        title: '[약이음] 알림 테스트',
        body: '이 기기에서 약이음 복약 알림을 정상적으로 수신할 수 있습니다.',
        url: '/settings?tab=notifications',
        tag: 'yakieum-test-notification',
        data: { type: 'TEST_NOTIFICATION' },
      }),
    },
    waitUntil: (p) => {
      swPushWaitPromise = p;
    },
  });
  await swPushWaitPromise;

  // (b) 일반 알림(unreadCount=4) 성공: setAppBadge(4) 호출 + badge-monochrome.png 확인
  let swIntakePushWait = Promise.resolve();
  swEventHandlers.push?.({
    data: {
      json: () => ({
        title: '복약 시간 알림',
        body: '어머니QA님의 약 복용 시간입니다.',
        url: `/profiles/${seniorProfileId}/intake-logs`,
        tag: 'intake-reminder-v3-qa',
        data: { type: 'INTAKE_REMINDER', profileId: seniorProfileId, unreadCount: 4 },
      }),
    },
    waitUntil: (p) => {
      swIntakePushWait = p;
    },
  });
  await swIntakePushWait;

  // (c) showNotification 실패 시 meta.osNotification.ok === false + unreadCount 미전달 시 setAppBadge(1) 폴백
  swShowShouldFail = true;
  let swFailPushWait = Promise.resolve();
  swEventHandlers.push?.({
    data: {
      json: () => ({
        title: 'OS 차단 시뮬레이션 알림',
        body: 'OS 알림 실패 텔레메트리 검증',
        url: '/',
        tag: 'intake-fail-v3-qa',
        data: { type: 'INTAKE_REMINDER', profileId: seniorProfileId },
      }),
    },
    waitUntil: (p) => {
      swFailPushWait = p;
    },
  });
  await swFailPushWait;
  swShowShouldFail = false;

  // (d) pushsubscriptionchange 자동 재구독 및 동일 오리진 YAKIEUM_PUSH_SUBSCRIPTION_CHANGED 브로드캐스트
  let swSubChangeWait = Promise.resolve();
  const mockAppServerKey = new Uint8Array([4, 1, 2, 3]);
  swEventHandlers.pushsubscriptionchange?.({
    oldSubscription: { options: { applicationServerKey: mockAppServerKey } },
    waitUntil: (p) => {
      swSubChangeWait = p;
    },
  });
  await swSubChangeWait;

  const testPushTargetUrl = new URL(
    swBroadcastCtx.resolveNotificationTargetUrl(
      { type: 'TEST_NOTIFICATION' },
      'http://localhost:5173',
    ),
  );
  const testPushMsg = swPostedMessages[0]?.msg;
  const failPushMsg = swPostedMessages[2]?.msg;
  const subChangeMsg = swPostedMessages[3]?.msg;

  record(
    '38. [Phase 19 · Phase 22] POST /v1/notifications/test 진단 및 sw.js v3(meta.osNotification·setAppBadge·pushsubscriptionchange) 검증',
    testPushUnauth.status === 401 &&
      testPushOk.status === 200 &&
      typeof testPushData?.vapidEnabled === 'boolean' &&
      typeof testPushData?.pushEnabled === 'boolean' &&
      typeof testPushData?.quietHoursActive === 'boolean' &&
      typeof testPushData?.activeSubscriptionCount === 'number' &&
      typeof testPushData?.sentCount === 'number' &&
      typeof testPushData?.failedCount === 'number' &&
      typeof testPushData?.goneCount === 'number' &&
      swCode.includes("'yakieum-app-shell-v3'") &&
      swShownNotifications.length === 2 &&
      swShownNotifications[0]?.opts?.badge === '/icons/badge-monochrome.png' &&
      swShownNotifications[0]?.opts?.silent === false &&
      swPostedMessages.length === 4 &&
      swPostedMessages.every((entry) => entry.target === 'same-origin') &&
      testPushMsg?.type === 'YAKIEUM_PUSH_RECEIVED' &&
      testPushMsg?.meta?.osNotification?.ok === true &&
      testPushMsg?.meta?.osNotification?.activeCount === 1 &&
      failPushMsg?.type === 'YAKIEUM_PUSH_RECEIVED' &&
      failPushMsg?.meta?.osNotification?.ok === false &&
      Boolean(failPushMsg?.meta?.osNotification?.error) &&
      JSON.stringify(swBadgeCalls) === JSON.stringify([4, 1]) &&
      swResubscribeCalls.length === 1 &&
      swResubscribeCalls[0]?.applicationServerKey === mockAppServerKey &&
      subChangeMsg?.type === 'YAKIEUM_PUSH_SUBSCRIPTION_CHANGED' &&
      subChangeMsg?.payload?.resubscribed === true &&
      testPushTargetUrl.pathname === '/settings' &&
      testPushTargetUrl.searchParams.get('tab') === 'notifications' &&
      testPushTargetUrl.searchParams.get('notificationType') === 'TEST_NOTIFICATION',
    {
      unauthStatus: testPushUnauth.status,
      testPushStatus: testPushOk.status,
      testPushData,
      swPostedCount: swPostedMessages.length,
      swBadgeCalls,
      swResubscribeCount: swResubscribeCalls.length,
      testOsNotif: testPushMsg?.meta?.osNotification ?? null,
      failOsNotif: failPushMsg?.meta?.osNotification ?? null,
      subChangePayload: subChangeMsg?.payload ?? null,
      testPushUrl: testPushTargetUrl.pathname + testPushTargetUrl.search,
    },
  );

  // 35. [Phase 20] 프로필 아바타 이미지 업로드·교체·삭제(POST/DELETE /v1/profiles/{profileId}/image) 권한·MIME·전파 검증
  const viewerAvatarForm = new FormData();
  viewerAvatarForm.append('file', new Blob([png1x1Bytes], { type: 'image/png' }), 'viewer.png');
  const viewerAvatarRes = await fetch(`${BASE_URL}/v1/profiles/${seniorProfileId}/image`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${viewerToken}` },
    body: viewerAvatarForm,
  });
  const viewerAvatarJson = await viewerAvatarRes.json().catch(() => null);

  const invalidAvatarForm = new FormData();
  invalidAvatarForm.append('file', new Blob(['not-an-image'], { type: 'text/plain' }), 'bad.txt');
  const invalidAvatarRes = await fetch(`${BASE_URL}/v1/profiles/${seniorProfileId}/image`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${ownerToken}` },
    body: invalidAvatarForm,
  });
  const invalidAvatarJson = await invalidAvatarRes.json().catch(() => null);

  const validAvatarForm = new FormData();
  validAvatarForm.append('file', new Blob([png1x1Bytes], { type: 'image/png' }), 'avatar1.png');
  const uploadAvatarRes = await fetch(`${BASE_URL}/v1/profiles/${seniorProfileId}/image`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${ownerToken}` },
    body: validAvatarForm,
  });
  const uploadAvatarJson = await uploadAvatarRes.json().catch(() => null);
  const uploadedAvatarUrl = uploadAvatarJson?.data?.profileImageUrl ?? null;

  let avatarReplaceUrl = null;
  let avatarInListMatches = false;
  let avatarInDashMatches = false;
  let deleteAvatarRes = null;
  let deleteAvatarIdempotentRes = null;
  if (uploadAvatarRes.status === 200 && uploadedAvatarUrl) {
    const replaceAvatarForm = new FormData();
    replaceAvatarForm.append('file', new Blob([png1x1Bytes], { type: 'image/png' }), 'avatar2.png');
    const replaceAvatarRes = await fetch(`${BASE_URL}/v1/profiles/${seniorProfileId}/image`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: replaceAvatarForm,
    });
    const replaceAvatarJson = await replaceAvatarRes.json().catch(() => null);
    avatarReplaceUrl = replaceAvatarJson?.data?.profileImageUrl ?? null;

    const profilesAfterAvatar = await requestApi('GET', '/v1/profiles', { token: ownerToken });
    const dashAfterAvatar = await requestApi('GET', `/v1/dashboard/today?date=${today}`, {
      token: ownerToken,
    });
    const listSenior = (profilesAfterAvatar.json?.data ?? []).find(
      (p) => p.profileId === seniorProfileId,
    );
    const dashSeniorAfter = (dashAfterAvatar.json?.data?.profiles ?? []).find(
      (p) => p.profileId === seniorProfileId,
    );
    avatarInListMatches = Boolean(avatarReplaceUrl) && listSenior?.profileImageUrl === avatarReplaceUrl;
    avatarInDashMatches = Boolean(avatarReplaceUrl) && dashSeniorAfter?.profileImageUrl === avatarReplaceUrl;

    deleteAvatarRes = await requestApi('DELETE', `/v1/profiles/${seniorProfileId}/image`, {
      token: ownerToken,
    });
    deleteAvatarIdempotentRes = await requestApi(
      'DELETE',
      `/v1/profiles/${seniorProfileId}/image`,
      { token: ownerToken },
    );
  }

  record(
    '39. [Phase 20] 프로필 아바타 VIEWER 차단(403)·비허용 MIME(400)·업로드/교체/목록·대시보드 전파 및 멱등 삭제 검증',
    viewerAvatarRes.status === 403 &&
      viewerAvatarJson?.code === 'PROFILE_ACCESS_DENIED' &&
      invalidAvatarRes.status === 400 &&
      invalidAvatarJson?.code === 'PROFILE_IMAGE_INVALID' &&
      uploadAvatarRes.status === 200 &&
      Boolean(uploadedAvatarUrl) &&
      Boolean(avatarReplaceUrl) &&
      avatarReplaceUrl !== uploadedAvatarUrl &&
      avatarInListMatches &&
      avatarInDashMatches &&
      deleteAvatarRes?.status === 200 &&
      deleteAvatarRes?.json?.data?.profileImageUrl === null &&
      deleteAvatarIdempotentRes?.status === 200 &&
      deleteAvatarIdempotentRes?.json?.data?.profileImageUrl === null,
    {
      viewerStatus: viewerAvatarRes.status,
      viewerCode: viewerAvatarJson?.code,
      invalidStatus: invalidAvatarRes.status,
      invalidCode: invalidAvatarJson?.code,
      uploadStatus: uploadAvatarRes.status,
      uploadCode: uploadAvatarJson?.code ?? null,
      uploadedAvatarUrl,
      avatarReplaceUrl,
      avatarInListMatches,
      avatarInDashMatches,
      deleteStatus: deleteAvatarRes?.status ?? null,
      deleteIdempotentStatus: deleteAvatarIdempotentRes?.status ?? null,
    },
  );

  // 36. [Phase 21] 이메일 회원가입 6자리 OTP 선인증 발송(200)·중복(409)·쿨다운(429)·오코드(400)·5회 폐기(400)·무효 토큰 가입 차단(400) 검증
  const otpQaEmail = `qa_live_otp_${ts}@yakieum.com`;
  const otpRequestOk = await requestApi('POST', '/v1/auth/signup/email-verification/request', {
    body: { email: otpQaEmail },
  });
  const otpRequestDup = await requestApi('POST', '/v1/auth/signup/email-verification/request', {
    body: { email: ownerEmail },
  });
  const otpRequestCooldown = await requestApi('POST', '/v1/auth/signup/email-verification/request', {
    body: { email: otpQaEmail },
  });

  const otpWrongAttempts = [];
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    const res = await requestApi('POST', '/v1/auth/signup/email-verification/confirm', {
      body: { email: otpQaEmail, code: '000000' },
    });
    otpWrongAttempts.push({ attempt, status: res.status, code: res.json?.code ?? null });
  }
  const signupInvalidOtpToken = await requestApi('POST', '/v1/auth/signup', {
    body: {
      email: otpQaEmail,
      password,
      name: 'QA무효토큰차단',
      emailVerificationToken: 'invalid-qa-email-verification-token',
    },
  });

  record(
    '40. [Phase 21] 회원가입 OTP 발송(200)·중복(409)·쿨다운(429)·오코드 1~4회(400)·5회 폐기(400)·무효 토큰 가입 차단(400) 검증',
    otpRequestOk.status === 200 &&
      otpRequestOk.json?.data?.expiresInSeconds === 300 &&
      otpRequestOk.json?.data?.resendCooldownSeconds === 60 &&
      otpRequestDup.status === 409 &&
      otpRequestDup.json?.code === 'USER_EMAIL_DUPLICATED' &&
      otpRequestCooldown.status === 429 &&
      otpRequestCooldown.json?.code === 'AUTH_EMAIL_VERIFICATION_COOLDOWN' &&
      otpWrongAttempts
        .slice(0, 4)
        .every((a) => a.status === 400 && a.code === 'AUTH_EMAIL_VERIFICATION_INVALID') &&
      otpWrongAttempts[4]?.status === 400 &&
      otpWrongAttempts[4]?.code === 'AUTH_EMAIL_VERIFICATION_ATTEMPTS_EXCEEDED' &&
      signupInvalidOtpToken.status === 400 &&
      signupInvalidOtpToken.json?.code === 'AUTH_EMAIL_VERIFICATION_INVALID',
    {
      requestStatus: otpRequestOk.status,
      expiresInSeconds: otpRequestOk.json?.data?.expiresInSeconds ?? null,
      resendCooldownSeconds: otpRequestOk.json?.data?.resendCooldownSeconds ?? null,
      dupStatus: otpRequestDup.status,
      dupCode: otpRequestDup.json?.code ?? null,
      cooldownStatus: otpRequestCooldown.status,
      cooldownCode: otpRequestCooldown.json?.code ?? null,
      wrongAttempts: otpWrongAttempts,
      invalidTokenSignupStatus: signupInvalidOtpToken.status,
      invalidTokenSignupCode: signupInvalidOtpToken.json?.code ?? null,
    },
  );

  const logoutRes = await requestApi('POST', '/v1/auth/logout', {
    token: ownerToken,
    cookie: `refresh_token=${ownerCookie}`,
  });
  const refreshAfterLogout = await requestApi('POST', '/v1/auth/refresh', {
    cookie: `refresh_token=${ownerCookie}`,
  });

  record(
    '20. 캘린더·순응도 통계, Web Push 구독 API 및 로그아웃 후 Refresh 차단',
    calendarRes.status === 200 &&
      Array.isArray(calendarRes.json?.data?.days) &&
      statsRes.status === 200 &&
      typeof statsRes.json?.data?.overallAdherenceRate === 'number' &&
      (subCreate.status === 201 || subCreate.status === 200) &&
      subDelete.status === 200 &&
      logoutRes.status === 200 &&
      refreshAfterLogout.status === 401 &&
      refreshAfterLogout.json?.code === 'AUTH_REFRESH_TOKEN_EXPIRED',
    {
      calendarToday: calendarRes.json?.data?.days?.find((d) => d.date === today),
      adherenceRate: statsRes.json?.data?.overallAdherenceRate,
      pushCreateStatus: subCreate.status,
      pushDeleteStatus: subDelete.status,
      logoutStatus: logoutRes.status,
      refreshAfterLogoutCode: refreshAfterLogout.json?.code,
    },
  );

  const passedCount = results.filter((item) => item.passed).length;
  const failedCount = results.filter((item) => !item.passed).length;
  console.log(`\n=== QA LIVE E2E SUMMARY: ${passedCount} passed, ${failedCount} failed (total ${results.length}) ===`);

  if (failedCount > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
