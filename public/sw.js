/* global self */

function normalizePositiveIntArray(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  var result = [];
  for (var i = 0; i < value.length; i += 1) {
    var item = value[i];
    if (
      (typeof item === 'number' && Number.isInteger(item) && item > 0) ||
      (typeof item === 'string' && /^\d+$/.test(item))
    ) {
      var parsedId = Number(item);
      if (parsedId > 0 && result.indexOf(parsedId) === -1) {
        result.push(parsedId);
      }
    }
  }
  return result;
}

function parseWebPushPayload(pushData) {
  var fallback = {
    title: '필로그 복약 알림',
    body: '오늘의 복약 일정을 확인해 주세요.',
    url: '/',
    tag: 'phill-log-notification',
    data: {},
  };

  if (!pushData) {
    return fallback;
  }

  try {
    var parsed = pushData.json();
    if (!parsed || typeof parsed !== 'object') {
      return fallback;
    }

    var nestedData = parsed.data && typeof parsed.data === 'object' ? parsed.data : {};
    var intakeLogIds = normalizePositiveIntArray(nestedData.intakeLogIds);
    var groupName =
      typeof nestedData.groupName === 'string' && nestedData.groupName.trim()
        ? nestedData.groupName.trim()
        : null;
    var count =
      typeof nestedData.count === 'number' && Number.isInteger(nestedData.count) && nestedData.count >= 0
        ? nestedData.count
        : intakeLogIds.length > 0
          ? intakeLogIds.length
          : nestedData.intakeLogId != null
            ? 1
            : null;

    return {
      title: typeof parsed.title === 'string' && parsed.title ? parsed.title : fallback.title,
      body: typeof parsed.body === 'string' && parsed.body ? parsed.body : fallback.body,
      url: typeof parsed.url === 'string' && parsed.url ? parsed.url : nestedData.url || '/',
      tag: typeof parsed.tag === 'string' && parsed.tag ? parsed.tag : fallback.tag,
      data: {
        url: typeof parsed.url === 'string' && parsed.url ? parsed.url : nestedData.url || '',
        type: nestedData.type || null,
        profileId: nestedData.profileId ?? null,
        intakeLogId: nestedData.intakeLogId ?? null,
        intakeLogIds: intakeLogIds,
        count: count,
        groupName: groupName,
        snoozeCount: nestedData.snoozeCount ?? null,
      },
    };
  } catch {
    try {
      var text = pushData.text();
      return {
        title: fallback.title,
        body: text || fallback.body,
        url: fallback.url,
        tag: fallback.tag,
        data: { url: fallback.url },
      };
    } catch {
      return fallback;
    }
  }
}

function resolveDefaultPathByType(data) {
  if (!data || typeof data !== 'object') {
    return '/';
  }

  var type = data.type;
  var profileId = data.profileId;
  var hasValidProfile = typeof profileId === 'number' || (typeof profileId === 'string' && /^\d+$/.test(profileId));

  if (
    type === 'INTAKE_REMINDER' ||
    type === 'INTAKE_SNOOZE_REMINDER' ||
    type === 'CAREGIVER_MISSED_ALERT'
  ) {
    return hasValidProfile ? '/profiles/' + profileId + '/intake-logs' : '/';
  }

  return hasValidProfile ? '/profiles/' + profileId + '/intake-logs' : '/';
}

function resolveNotificationTargetUrl(data, origin) {
  var fallbackPath = resolveDefaultPathByType(data);
  var rawUrl = data && typeof data.url === 'string' && data.url ? data.url : fallbackPath;
  var targetUrl;

  try {
    targetUrl = new URL(rawUrl, origin);
    if (targetUrl.origin !== origin) {
      targetUrl = new URL(fallbackPath, origin);
    }
  } catch {
    targetUrl = new URL(fallbackPath, origin);
  }

  if (data && (typeof data.intakeLogId === 'number' || (typeof data.intakeLogId === 'string' && /^\d+$/.test(data.intakeLogId)))) {
    if (!targetUrl.searchParams.has('intakeLogId')) {
      targetUrl.searchParams.set('intakeLogId', String(data.intakeLogId));
    }
  }

  var intakeLogIds = data ? normalizePositiveIntArray(data.intakeLogIds) : [];
  var bundleCount =
    data && typeof data.count === 'number' && Number.isInteger(data.count)
      ? data.count
      : intakeLogIds.length;
  var isBundled = intakeLogIds.length >= 2 || bundleCount >= 2;

  if (isBundled) {
    if (intakeLogIds.length > 0 && !targetUrl.searchParams.has('intakeLogIds')) {
      targetUrl.searchParams.set('intakeLogIds', intakeLogIds.join(','));
    }
    if (
      data &&
      typeof data.groupName === 'string' &&
      data.groupName.trim() &&
      !targetUrl.searchParams.has('groupName')
    ) {
      targetUrl.searchParams.set('groupName', data.groupName.trim());
    }
  }

  if (data && typeof data.type === 'string' && data.type && !targetUrl.searchParams.has('notificationType')) {
    targetUrl.searchParams.set('notificationType', data.type);
  }

  return targetUrl.toString();
}

self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', function (event) {
  var payload = parseWebPushPayload(event.data);
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      tag: payload.tag,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      renotify: true,
      data: payload.data,
    }),
  );
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();

  var targetUrl = resolveNotificationTargetUrl(event.notification.data, self.location.origin);

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
      for (var i = 0; i < clientList.length; i += 1) {
        var client = clientList[i];
        if (!client.url || !client.url.startsWith(self.location.origin)) {
          continue;
        }
        if (typeof client.navigate === 'function') {
          return client.navigate(targetUrl).then(function (navigated) {
            return navigated ? navigated.focus() : client.focus();
          });
        }
        return client.focus();
      }
      return self.clients.openWindow(targetUrl);
    }),
  );
});
