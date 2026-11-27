/* global self, fetch */

var APP_SHELL_CACHE = 'yakieum-app-shell-v3';
var APP_SHELL_CACHE_PREFIX = 'yakieum-';
var LEGACY_APP_SHELL_CACHE_PREFIX = 'phill-log-';
var APP_SHELL_PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-512-maskable.png',
  '/icons/badge-monochrome.png',
];

function isApiPath(pathname) {
  return pathname === '/api' || pathname.indexOf('/api/') === 0;
}

function isNoCachePath(pathname) {
  return pathname === '/version.json' || pathname === '/sw.js';
}

function isHashedBuildAsset(pathname) {
  return pathname.indexOf('/assets/') === 0;
}

function isRevalidatingStaticAsset(pathname) {
  return pathname === '/manifest.webmanifest' || pathname.indexOf('/icons/') === 0;
}

function createFreshRequest(url) {
  if (typeof Request === 'function') {
    return new Request(url, { cache: 'no-cache' });
  }
  return url;
}

function isDocumentShellUrl(pathname) {
  return pathname === '/' || pathname === '/index.html';
}

function isNavigationRequest(request, url) {
  if (request.mode === 'navigate') {
    return true;
  }
  if (request.destination === 'document') {
    return true;
  }
  return isDocumentShellUrl(url.pathname);
}

function isCacheableResponse(response) {
  if (!response || !response.ok) {
    return false;
  }
  return !response.type || response.type === 'basic' || response.type === 'default';
}

function precacheAppShell() {
  if (typeof self.caches === 'undefined') {
    return Promise.resolve();
  }
  return self.caches.open(APP_SHELL_CACHE).then(function (cache) {
    var precacheRequests = APP_SHELL_PRECACHE_URLS.map(createFreshRequest);
    if (typeof cache.addAll === 'function') {
      return cache.addAll(precacheRequests).catch(function () {
        if (typeof cache.add !== 'function') {
          return undefined;
        }
        return Promise.all(
          precacheRequests.map(function (req) {
            return cache.add(req).catch(function () {
              return undefined;
            });
          }),
        );
      });
    }
    if (typeof cache.add === 'function') {
      return Promise.all(
        precacheRequests.map(function (req) {
          return cache.add(req).catch(function () {
            return undefined;
          });
        }),
      );
    }
    return undefined;
  });
}

function cleanupOldCaches() {
  if (typeof self.caches === 'undefined' || typeof self.caches.keys !== 'function') {
    return Promise.resolve();
  }
  return self.caches.keys().then(function (keys) {
    return Promise.all(
      keys.map(function (key) {
        var isCurrentAppCache = key.indexOf(APP_SHELL_CACHE_PREFIX) === 0;
        var isLegacyAppCache = key.indexOf(LEGACY_APP_SHELL_CACHE_PREFIX) === 0;
        if ((isCurrentAppCache && key !== APP_SHELL_CACHE) || isLegacyAppCache) {
          return self.caches.delete(key);
        }
        return Promise.resolve(false);
      }),
    );
  });
}

function handleStaticAssetFetch(request) {
  return self.caches.open(APP_SHELL_CACHE).then(function (cache) {
    return cache.match(request).then(function (cached) {
      if (cached) {
        return cached;
      }
      return fetch(request).then(function (networkResponse) {
        if (isCacheableResponse(networkResponse)) {
          cache.put(request, networkResponse.clone());
        }
        return networkResponse;
      });
    });
  });
}

function handleRevalidatingAssetFetch(request, event) {
  return self.caches.open(APP_SHELL_CACHE).then(function (cache) {
    return cache.match(request).then(function (cached) {
      var networkPromise = fetch(request, { cache: 'no-cache' })
        .then(function (networkResponse) {
          if (isCacheableResponse(networkResponse)) {
            cache.put(request, networkResponse.clone());
          }
          return networkResponse;
        })
        .catch(function (error) {
          if (cached) {
            return cached;
          }
          throw error;
        });

      if (cached) {
        if (event && typeof event.waitUntil === 'function') {
          event.waitUntil(networkPromise);
        }
        return cached;
      }
      return networkPromise;
    });
  });
}

function handleNavigationFetch(request, url) {
  return self.caches.open(APP_SHELL_CACHE).then(function (cache) {
    return fetch(request, { cache: 'no-cache' })
      .then(function (networkResponse) {
        if (isCacheableResponse(networkResponse)) {
          if (isDocumentShellUrl(url.pathname)) {
            cache.put('/index.html', networkResponse.clone());
          }
          if (url.pathname === '/') {
            cache.put('/', networkResponse.clone());
          }
        }
        return networkResponse;
      })
      .catch(function (error) {
        return cache.match('/index.html').then(function (cachedIndex) {
          if (cachedIndex) {
            return cachedIndex;
          }
          return cache.match('/').then(function (cachedRoot) {
            if (cachedRoot) {
              return cachedRoot;
            }
            throw error;
          });
        });
      });
  });
}

function normalizePositiveInt(value) {
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) {
    return value;
  }
  if (typeof value === 'string' && /^[1-9]\d*$/.test(value.trim())) {
    var parsed = Number(value.trim());
    if (Number.isInteger(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return null;
}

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
    title: '약이음 복약 알림',
    body: '오늘의 복약 일정을 확인해 주세요.',
    url: '/',
    tag: 'yakieum-notification',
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
    var checkedByUserName =
      typeof nestedData.checkedByUserName === 'string' && nestedData.checkedByUserName.trim()
        ? nestedData.checkedByUserName.trim()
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
        checkedByUserName: checkedByUserName,
        snoozeCount: nestedData.snoozeCount ?? null,
        medicationId: nestedData.medicationId ?? null,
        daysRemaining:
          typeof nestedData.daysRemaining === 'number' && Number.isFinite(nestedData.daysRemaining)
            ? nestedData.daysRemaining
            : null,
        unreadCount: normalizePositiveInt(nestedData.unreadCount),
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

  if (type === 'TEST_NOTIFICATION') {
    return '/settings?tab=notifications';
  }

  if (type === 'LOW_STOCK_ALERT') {
    return hasValidProfile ? '/profiles/' + profileId + '/medications' : '/medications';
  }

  if (
    type === 'INTAKE_REMINDER' ||
    type === 'INTAKE_SNOOZE_REMINDER' ||
    type === 'CAREGIVER_MISSED_ALERT' ||
    type === 'CAREGIVER_TAKEN_ALERT'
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

  if (
    data &&
    typeof data.checkedByUserName === 'string' &&
    data.checkedByUserName.trim() &&
    !targetUrl.searchParams.has('checkedByUserName')
  ) {
    targetUrl.searchParams.set('checkedByUserName', data.checkedByUserName.trim());
  }

  if (
    data &&
    (typeof data.medicationId === 'number' ||
      (typeof data.medicationId === 'string' && /^\d+$/.test(data.medicationId))) &&
    !targetUrl.searchParams.has('medicationId')
  ) {
    targetUrl.searchParams.set('medicationId', String(data.medicationId));
  }

  return targetUrl.toString();
}

self.addEventListener('install', function (event) {
  if (event && typeof event.waitUntil === 'function') {
    event.waitUntil(
      precacheAppShell().then(function () {
        return self.skipWaiting();
      }),
    );
    return;
  }
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  if (event && typeof event.waitUntil === 'function') {
    event.waitUntil(
      cleanupOldCaches().then(function () {
        return self.clients.claim();
      }),
    );
    return;
  }
  self.clients.claim();
});

self.addEventListener('message', function (event) {
  if (event && event.data && event.data.type === 'YAKIEUM_SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', function (event) {
  if (!event || !event.request || typeof self.caches === 'undefined') {
    return;
  }

  var request = event.request;
  if (request.method !== 'GET') {
    return;
  }
  if (request.cache === 'only-if-cached' && request.mode !== 'same-origin') {
    return;
  }

  var url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // 민감 정보·인증 토큰 및 버전 체크 파일 보호를 위해 타 출처, /api/*, /version.json, /sw.js는 Cache Storage 제외
  if (url.origin !== self.location.origin || isApiPath(url.pathname) || isNoCachePath(url.pathname)) {
    return;
  }

  if (isHashedBuildAsset(url.pathname)) {
    event.respondWith(handleStaticAssetFetch(request));
    return;
  }

  if (isRevalidatingStaticAsset(url.pathname)) {
    event.respondWith(handleRevalidatingAssetFetch(request, event));
    return;
  }

  if (isNavigationRequest(request, url)) {
    event.respondWith(handleNavigationFetch(request, url));
  }
});

function isSameOriginClient(client, origin) {
  if (!client || typeof client.url !== 'string' || !client.url || !origin) {
    return false;
  }
  try {
    return new URL(client.url).origin === origin;
  } catch {
    return false;
  }
}

function formatErrorMessage(error) {
  if (!error) {
    return 'OS 알림 표시에 실패했습니다.';
  }
  if (typeof error === 'string') {
    return error;
  }
  if (typeof error.name === 'string' && typeof error.message === 'string' && error.message) {
    return error.name + ': ' + error.message;
  }
  if (typeof error.message === 'string' && error.message) {
    return error.message;
  }
  return String(error);
}

function broadcastMessageToClients(message) {
  if (!self.clients || typeof self.clients.matchAll !== 'function') {
    return Promise.resolve();
  }
  var origin = self.location && self.location.origin ? self.location.origin : '';
  return self.clients
    .matchAll({ type: 'window', includeUncontrolled: true })
    .then(function (clientList) {
      for (var i = 0; i < clientList.length; i += 1) {
        var client = clientList[i];
        if (typeof client.postMessage === 'function' && isSameOriginClient(client, origin)) {
          try {
            client.postMessage(message);
          } catch {
            // 닫히는 중인 클라이언트 창 postMessage 오류 무시
          }
        }
      }
    })
    .catch(function () {
      // 열린 창 브로드캐스트 실패 시에도 OS 푸시 알림 표시는 유지
    });
}

function displayOsNotification(payload) {
  if (!self.registration || typeof self.registration.showNotification !== 'function') {
    return Promise.resolve({
      ok: false,
      error: 'showNotification API unavailable',
      activeCount: 0,
    });
  }

  var options = {
    body: payload.body,
    tag: payload.tag,
    icon: '/icons/icon-192.png',
    badge: '/icons/badge-monochrome.png',
    renotify: true,
    silent: false,
    vibrate: [200, 100, 200],
    timestamp: Date.now(),
    data: payload.data,
  };

  try {
    return Promise.resolve(self.registration.showNotification(payload.title, options))
      .then(function () {
        if (typeof self.registration.getNotifications !== 'function') {
          return { ok: true, error: null, activeCount: null };
        }
        return Promise.resolve(self.registration.getNotifications({ tag: payload.tag }))
          .then(function (list) {
            return {
              ok: true,
              error: null,
              activeCount: Array.isArray(list) ? list.length : null,
            };
          })
          .catch(function () {
            return { ok: true, error: null, activeCount: null };
          });
      })
      .catch(function (error) {
        return {
          ok: false,
          error: formatErrorMessage(error),
          activeCount: 0,
        };
      });
  } catch (error) {
    return Promise.resolve({
      ok: false,
      error: formatErrorMessage(error),
      activeCount: 0,
    });
  }
}

function updateAppBadgeFromPush(payload) {
  var type = payload && payload.data ? payload.data.type : null;
  if (type === 'TEST_NOTIFICATION') {
    return Promise.resolve();
  }
  if (!self.navigator || typeof self.navigator.setAppBadge !== 'function') {
    return Promise.resolve();
  }
  var badgeCount =
    payload &&
    payload.data &&
    typeof payload.data.unreadCount === 'number' &&
    Number.isInteger(payload.data.unreadCount) &&
    payload.data.unreadCount > 0
      ? payload.data.unreadCount
      : 1;
  try {
    return Promise.resolve(self.navigator.setAppBadge(badgeCount)).catch(function () {
      // Badging API 미지원 또는 권한 제한 환경 오류 무시
    });
  } catch {
    return Promise.resolve();
  }
}

self.addEventListener('push', function (event) {
  var payload = parseWebPushPayload(event.data);
  event.waitUntil(
    Promise.all([
      displayOsNotification(payload).then(function (osNotification) {
        return broadcastMessageToClients({
          type: 'YAKIEUM_PUSH_RECEIVED',
          payload: payload,
          meta: {
            osNotification: osNotification,
          },
        });
      }),
      updateAppBadgeFromPush(payload),
    ]),
  );
});

self.addEventListener('pushsubscriptionchange', function (event) {
  var resubscribeTask;
  if (event && event.newSubscription) {
    resubscribeTask = Promise.resolve(true);
  } else if (
    self.registration &&
    self.registration.pushManager &&
    typeof self.registration.pushManager.subscribe === 'function'
  ) {
    var oldKey =
      event &&
      event.oldSubscription &&
      event.oldSubscription.options &&
      event.oldSubscription.options.applicationServerKey
        ? event.oldSubscription.options.applicationServerKey
        : null;
    var subscribeOptions = { userVisibleOnly: true };
    if (oldKey) {
      subscribeOptions.applicationServerKey = oldKey;
    }
    try {
      resubscribeTask = Promise.resolve(self.registration.pushManager.subscribe(subscribeOptions))
        .then(function (nextSubscription) {
          return Boolean(nextSubscription);
        })
        .catch(function () {
          return false;
        });
    } catch {
      resubscribeTask = Promise.resolve(false);
    }
  } else {
    resubscribeTask = Promise.resolve(false);
  }

  var finalize = resubscribeTask.then(function (resubscribed) {
    return broadcastMessageToClients({
      type: 'YAKIEUM_PUSH_SUBSCRIPTION_CHANGED',
      payload: {
        resubscribed: resubscribed,
      },
    });
  });

  if (event && typeof event.waitUntil === 'function') {
    event.waitUntil(finalize);
  }
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();

  var targetUrl = resolveNotificationTargetUrl(event.notification.data, self.location.origin);

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
      for (var i = 0; i < clientList.length; i += 1) {
        var client = clientList[i];
        if (!isSameOriginClient(client, self.location.origin)) {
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
