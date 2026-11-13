/** 인증 제공자 */
export const AuthProvider = {
  LOCAL: 'LOCAL',
  KAKAO: 'KAKAO',
  GOOGLE: 'GOOGLE',
} as const;
export type AuthProvider = (typeof AuthProvider)[keyof typeof AuthProvider];

/** 프로필 관계 */
export const RelationshipType = {
  SELF: 'SELF',
  PARENT: 'PARENT',
  CHILD: 'CHILD',
  SPOUSE: 'SPOUSE',
  PATIENT: 'PATIENT',
  OTHER: 'OTHER',
} as const;
export type RelationshipType = (typeof RelationshipType)[keyof typeof RelationshipType];

/** 성별 */
export const Gender = {
  MALE: 'MALE',
  FEMALE: 'FEMALE',
  OTHER: 'OTHER',
} as const;
export type Gender = (typeof Gender)[keyof typeof Gender];

/** 공유 권한 */
export const ShareRole = {
  CAREGIVER_EDITOR: 'CAREGIVER_EDITOR',
  VIEWER: 'VIEWER',
} as const;
export type ShareRole = (typeof ShareRole)[keyof typeof ShareRole];

/** 프로필 내 사용자 역할 (소유자 포함) */
export type ProfileRole = 'OWNER' | ShareRole;

/** 공유 상태 */
export const ShareStatus = {
  PENDING: 'PENDING',
  ACCEPTED: 'ACCEPTED',
  REVOKED: 'REVOKED',
} as const;
export type ShareStatus = (typeof ShareStatus)[keyof typeof ShareStatus];

/** 복용 단위 */
export const DosageUnit = {
  TABLET: 'TABLET',
  CAPSULE: 'CAPSULE',
  PACKET: 'PACKET',
  ML: 'ML',
  DROP: 'DROP',
  PUFF: 'PUFF',
  PATCH: 'PATCH',
  OTHER: 'OTHER',
} as const;
export type DosageUnit = (typeof DosageUnit)[keyof typeof DosageUnit];

/** 스케줄 유형 */
export const ScheduleType = {
  TIME_SLOT: 'TIME_SLOT',
  EXACT_TIME: 'EXACT_TIME',
  INTERVAL_HOURS: 'INTERVAL_HOURS',
} as const;
export type ScheduleType = (typeof ScheduleType)[keyof typeof ScheduleType];

/** 생활 슬롯 */
export const TimeSlot = {
  MORNING: 'MORNING',
  LUNCH: 'LUNCH',
  DINNER: 'DINNER',
  BEDTIME: 'BEDTIME',
} as const;
export type TimeSlot = (typeof TimeSlot)[keyof typeof TimeSlot];

/** 식전/식후 복용 시점 */
export const MealTiming = {
  BEFORE_MEAL: 'BEFORE_MEAL',
  AFTER_MEAL: 'AFTER_MEAL',
  WITH_MEAL: 'WITH_MEAL',
  EMPTY_STOMACH: 'EMPTY_STOMACH',
  ANYTIME: 'ANYTIME',
} as const;
export type MealTiming = (typeof MealTiming)[keyof typeof MealTiming];

/** 복약 상태 */
export const IntakeStatus = {
  PENDING: 'PENDING',
  SNOOZED: 'SNOOZED',
  TAKEN: 'TAKEN',
  SKIPPED: 'SKIPPED',
  MISSED: 'MISSED',
} as const;
export type IntakeStatus = (typeof IntakeStatus)[keyof typeof IntakeStatus];

/** 월간 달력 일자별 배지 */
export const DailyCalendarBadge = {
  ALL_TAKEN: 'ALL_TAKEN',
  PARTIAL: 'PARTIAL',
  HAS_MISSED: 'HAS_MISSED',
  NONE: 'NONE',
} as const;
export type DailyCalendarBadge =
  (typeof DailyCalendarBadge)[keyof typeof DailyCalendarBadge];
