// ============================================================
// MHBC App — app.js
// Maxwell Hill Baptist Church — Beckley, WV
//
// Static PWA. C.A.R.E. Group chat happens in private Facebook Groups (see ROOM_FB_LINKS below).
// This file just handles page navigation, the 'Killen'ator, the Bible reader, the install
// QR code, the live-service badge, and opening the right external links.
// ============================================================

// ---- LIVE SERVICE SWITCHES ----
// Set from the hidden admin panel (tap the header cross 5 times), stored by the mhbc-live Worker.
// Each phone remembers the last answer, so the app never waits for the network.
var LIVE_STATUS_URL = 'https://mhbc-live.maxwellhill.workers.dev/live-status';
// skip = date of the one canceled service; unscheduledUntil = when an unscheduled "live" shuts itself off.
var liveState = { skip: '', unscheduledUntil: 0 };
// Regular services, Eastern time, in minutes after midnight. Sunday 9:25–11:00, Wednesday 6:55–8:00.
var SERVICES = [
  { day: 0, start: 565, end: 660 },
  { day: 3, start: 1135, end: 1200 }
];
var liveVersion = 0; // goes up on each save, so an older reply still in flight is ignored
try {
  var savedLive = JSON.parse(localStorage.getItem('mhbcLive'));
  if (savedLive) applyLiveState(savedLive);
} catch (e) {}

function applyLiveState(s) {
  if (!s || typeof s.skip !== 'string' || typeof s.unscheduledUntil !== 'number') return false;
  liveState = { skip: s.skip, unscheduledUntil: s.unscheduledUntil };
  try {
    localStorage.setItem('mhbcLive', JSON.stringify(liveState));
  } catch (e) {}
  return true;
}

// Resolves to true only when the current setting really came from the server.
function refreshLiveStatus() {
  var version = liveVersion;
  var abort = new AbortController();
  var timer = setTimeout(function () {
    abort.abort();
  }, 3000);
  return fetch(LIVE_STATUS_URL, { cache: 'no-store', signal: abort.signal })
    .then(function (r) {
      if (!r.ok) throw new Error('status ' + r.status);
      return r.json();
    })
    .then(function (s) {
      if (version !== liveVersion || !applyLiveState(s)) return false;
      checkLiveBadge();
      return true;
    })
    .catch(function () {
      return false;
    })
    .finally(function () {
      clearTimeout(timer);
    });
}

// ---- C.A.R.E. GROUP LINKS ----
// Facebook group link + prayer/praise request sheet for each room.
var ROOM_FB_LINKS = {
  c101: 'https://www.facebook.com/share/g/1ETLR3hZyK/?mibextid=wwXIfr',
  narthex: 'https://www.facebook.com/share/g/19Au7VGq6W/?mibextid=wwXIfr',
  fellowship1: 'https://www.facebook.com/share/g/1DkToTXiyq/?mibextid=wwXIfr',
  fellowship2: 'https://www.facebook.com/share/g/1Hq4o6F4hE/?mibextid=wwXIfr',
  musicroom: 'https://www.facebook.com/share/g/185NBEvPWX/?mibextid=wwXIfr'
};

var PRAYER_LINKS = {
  c101: 'https://docs.google.com/spreadsheets/d/1-7kNm-5l8F1okka9bU4mpvQDXd2OusWYNQeC9PuJnZQ/edit?usp=drivesdk',
  narthex: 'https://docs.google.com/spreadsheets/d/1GZUm483lFgxLGM5o6NJBH3z5Fri2FCekFzuKNXF1TgM/edit?usp=drivesdk',
  fellowship1: 'https://docs.google.com/spreadsheets/d/1Dw8g6q_dE-3ObNr5jbddJ5CIqnzo1NtbU3ZGjoTn1Ws/edit?usp=drivesdk',
  fellowship2: 'https://docs.google.com/spreadsheets/d/1dVE3TlLK3svbtA2Qp-wxnQJE_ztXLwBzvCW32F0pDI8/edit?usp=drivesdk',
  musicroom: 'https://docs.google.com/spreadsheets/d/1UlIxBJS2ZZlX5QnsjGIckcULLsZ6r7U6mNtaDVe3udQ/edit?usp=drivesdk'
};

var currentRoomId = null;

// ---- PODCAST LINKS ----
// All 10 podcast links live here. YouTube Music and Apple Podcasts each have
// one combined link (a single "url") that already covers both shows, so those
// two buttons open straight through. Spotify, Amazon Music, TuneIn, and iHeartRadio
// don't have a single page listing both shows, so their buttons open the small
// picker below instead, which routes to that platform's "sunday" or
// "wednesday" link.
var PODCAST_LINKS = {
  ytmusic: {
    name: 'YouTube Music',
    url: 'https://music.youtube.com/@MaxwellHillBC'
  },
  apple: {
    name: 'Apple Podcasts',
    url: 'https://podcasts.apple.com/us/channel/mhbc/id6816742927'
  },
  spotify: {
    name: 'Spotify',
    sunday: 'https://open.spotify.com/show/3hqUDzIMGDVmtNzqiwK9Zz',
    wednesday: 'https://open.spotify.com/show/6nb6CJ1uyN7hlgxZzGWCxi'
  },
  amazon: {
    name: 'Amazon Music',
    sunday:
      'https://music.amazon.com/podcasts/57c2f48f-0ea5-43a3-b90b-7bd6eda5addd/mhbc-sunday-sermons?ref=dm_sh_KUnyZHGLlonGGafzzjO8Rhs5m',
    wednesday:
      'https://music.amazon.com/podcasts/973b319c-775c-4518-ae45-33b6f54204e9/mhbc-wednesday-evening-services?ref=dm_sh_h84OoodNobw1KS9ycWv3cje1X'
  },
  iheart: {
    name: 'iHeartRadio',
    sunday: 'https://iheart.com/podcast/346343655/',
    wednesday: 'https://iheart.com/podcast/346343661/'
  },
  tunein: {
    name: 'TuneIn',
    sunday: 'https://tunein.com/radio/Maxwell-Hill-Baptist-Church---Sunday-Sermons-p4884740/',
    wednesday: 'https://tunein.com/radio/Maxwell-Hill-Baptist-Church---Wednesday-Evening-Services-p4884741/'
  }
};

var currentPodcastPlatform = null;

function showToast(msg) {
  var toast = document.getElementById('app-toast');
  if (!toast) return;
  toast.textContent = msg;
  toast.classList.add('show');
  setTimeout(function () {
    toast.classList.remove('show');
  }, 2500);
}

// ---- CHURCH DIRECTORY (my UCD app) ----
function openChurchDirectory() {
  var ua = navigator.userAgent || navigator.vendor || window.opera;
  var isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var isMac = /Macintosh|Mac OS X/.test(ua) && !isIOS;
  var isAndroid = /Android/i.test(ua);

  var appScheme = 'com.ucdir.mobileapp://';
  var appStore = 'https://apps.apple.com/app/universal-church-directory/id1005590097';
  var playStore = 'https://play.google.com/store/apps/details?id=com.pivotcreates.universalchurchdirectory';
  var webDirectory = 'https://directory.ucdir.com/';

  // How long to wait for the app to open before giving up and sending the
  // user to the store. 1000ms works well on iOS/Android, where the OS
  // resolves the scheme (success or failure) almost instantly. Mac gets its
  // own, longer delay below — a native app's cold-launch there can take a
  // bit longer than mobile's OS-level handoff, and 1000ms was occasionally
  // outrunning a slow myUCD launch and sending people to the App Store even
  // though the app was about to open fine.
  var STORE_FALLBACK_DELAY_MS = 1000;
  var MAC_STORE_FALLBACK_DELAY_MS = 1500;

  // Shared helper: try the custom scheme, then fall back to a store URL if
  // we're still on this page after delayMs. 'visibilitychange' and
  // 'pagehide' are always the cancel signals. 'blur' is a THIRD, optional
  // signal — pass useBlurSignal=true on platforms where losing window focus
  // reliably means "the app opened" (e.g. Mac, where switching to the
  // native app blurs Safari with no false positives). Leave it false on
  // platforms like iOS, where the native "Safari cannot open the page
  // because the address is invalid" alert (shown when myUCD isn't
  // installed) ALSO fires blur — which would wrongly cancel the fallback
  // for the exact case it's supposed to catch.
  function tryAppThenStore(storeUrl, useBlurSignal, delayMs) {
    var timer = setTimeout(function () {
      if (!document.hidden) {
        window.location.href = storeUrl;
      }
    }, delayMs);

    function cancel() {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', cancel);
      if (useBlurSignal) window.removeEventListener('blur', cancel);
    }

    function onVis() {
      if (document.hidden) cancel();
    }

    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', cancel, { once: true });
    if (useBlurSignal) window.addEventListener('blur', cancel, { once: true });

    window.location.href = appScheme;
  }

  // iPhone / iPad → try app, then fall back to App Store.
  // No blur signal — see note above.
  if (isIOS) {
    tryAppThenStore(appStore, false, STORE_FALLBACK_DELAY_MS);
    return;
  }

  // Mac → try app, fall back to App Store.
  // Blur signal on — this is what correctly detected "already installed"
  // here before. Longer delay — see note above.
  if (isMac) {
    tryAppThenStore(appStore, true, MAC_STORE_FALLBACK_DELAY_MS);
    return;
  }

  // Android → try app, fall back to Play Store.
  // Untested — defaulting to the same blur signal as Mac. If Android shows
  // its own "can't open app" prompt the way iOS does, this branch would
  // need the blur signal turned off too, same fix as iOS.
  if (isAndroid) {
    tryAppThenStore(playStore, true, STORE_FALLBACK_DELAY_MS);
    return;
  }

  // Windows (and everything else) → web directory
  window.open(webDirectory, '_blank');
}

// ---- PAGE NAVIGATION ----
function showPage(id) {
  document.querySelectorAll('.page').forEach(function (p) {
    p.classList.remove('active');
  });
  document.querySelectorAll('.nav-btn').forEach(function (b) {
    b.classList.remove('active');
  });
  var target = document.getElementById('page-' + id);
  if (target) {
    target.classList.add('active');
    window.scrollTo(0, 0);
  }
  var activeBtn = document.querySelector('.nav-btn[data-page="' + id + '"]');
  if (activeBtn) activeBtn.classList.add('active');
  if (id === 'care') {
    showCGScreen('select');
  }
}

function showCGScreen(screen) {
  ['select', 'room'].forEach(function (s) {
    var el = document.getElementById('cg-' + s + '-screen');
    if (el) el.style.display = 'none';
  });
  var show = document.getElementById('cg-' + screen + '-screen');
  if (show) show.style.display = 'block';
}

function openRoom(groupId, groupName) {
  currentRoomId = groupId;

  var roomTitle = document.getElementById('cg-room-title');
  if (roomTitle) roomTitle.textContent = groupName;

  var fbTitle = document.getElementById('cg-room-fb-title');
  if (fbTitle) fbTitle.textContent = groupName;

  var fbSub = document.getElementById('cg-room-fb-sub');
  if (fbSub) fbSub.textContent = 'Tap to open the Private Facebook Group for ' + groupName;

  showCGScreen('room');
}

// ---- PODCAST PICKER (Spotify / Amazon Music / iHeartRadio / TuneIn) ----
function openPodcastPicker(platformKey) {
  var platform = PODCAST_LINKS[platformKey];
  if (!platform) return;
  currentPodcastPlatform = platformKey;

  var title = document.getElementById('podcast-picker-title');
  if (title) title.textContent = platform.name;

  var overlay = document.getElementById('podcast-picker-overlay');
  if (overlay) overlay.classList.add('show');
}

function closePodcastPicker() {
  currentPodcastPlatform = null;
  var overlay = document.getElementById('podcast-picker-overlay');
  if (overlay) overlay.classList.remove('show');
}

// ---- BIBLE PICKER ----
var chaptersMap = {
  GEN: 50,
  EXO: 40,
  LEV: 27,
  NUM: 36,
  DEU: 34,
  JOS: 24,
  JDG: 21,
  RUT: 4,
  '1SA': 31,
  '2SA': 24,
  '1KI': 22,
  '2KI': 25,
  '1CH': 29,
  '2CH': 36,
  EZR: 10,
  NEH: 13,
  EST: 10,
  JOB: 42,
  PSA: 150,
  PRO: 31,
  ECC: 12,
  SNG: 8,
  ISA: 66,
  JER: 52,
  LAM: 5,
  EZK: 48,
  DAN: 12,
  HOS: 14,
  JOL: 3,
  AMO: 9,
  OBA: 1,
  JON: 4,
  MIC: 7,
  NAM: 3,
  HAB: 3,
  ZEP: 3,
  HAG: 2,
  ZEC: 14,
  MAL: 4,
  MAT: 28,
  MRK: 16,
  LUK: 24,
  JHN: 21,
  ACT: 28,
  ROM: 16,
  '1CO': 16,
  '2CO': 13,
  GAL: 6,
  EPH: 6,
  PHP: 4,
  COL: 4,
  '1TH': 5,
  '2TH': 3,
  '1TI': 6,
  '2TI': 4,
  TIT: 3,
  PHM: 1,
  HEB: 13,
  JAS: 5,
  '1PE': 5,
  '2PE': 3,
  '1JN': 5,
  '2JN': 1,
  '3JN': 1,
  JUD: 1,
  REV: 22
};
var currentTrans = '59';
var currentCode = 'ESV';

function populateChapters(book, selected) {
  var sel = document.getElementById('bibleChapter');
  if (!sel) return;
  var count = chaptersMap[book] || 1;
  sel.innerHTML = '';
  for (var i = 1; i <= count; i++) {
    var opt = document.createElement('option');
    opt.value = i;
    opt.textContent = 'Chapter ' + i;
    if (i === (selected || 1)) opt.selected = true;
    sel.appendChild(opt);
  }
}

function openBible() {
  var book = document.getElementById('bibleBook').value;
  var chapter = document.getElementById('bibleChapter').value;
  window.open('https://www.bible.com/bible/' + currentTrans + '/' + book + '.' + chapter + '.' + currentCode, '_blank');
}

// ---- INSTALL QR CODE ----
// The QR library loads on its own (async) so it can't slow down the app, which means it may not be ready the
// instant this runs. Check again every half second, up to 60 times (30 seconds), then give up quietly. The install
// link printed next to the QR code still works either way.
function tryGenerateQR(attempt) {
  attempt = attempt || 0;
  var qrEl = document.getElementById('appQR');
  if (!qrEl) return;
  if (typeof QRCode !== 'undefined') {
    new QRCode(qrEl, {
      text: 'https://app.maxwellhillbaptistchurch.com/',
      width: 90,
      height: 90,
      colorDark: '#0a1628',
      colorLight: '#ffffff',
      correctLevel: QRCode.CorrectLevel.H
    });
  } else if (attempt < 60) {
    setTimeout(function () {
      tryGenerateQR(attempt + 1);
    }, 500);
  }
}

// ---- CLEAR STALE HOME SCREEN BADGE ----
// The old database system set (and cleared) the home screen icon
// badge server-side. That backend is gone, so any
// unread count a member had showing on their icon before the cutover
// will never get zeroed out on its own. Proactively clear it every time
// the app opens. Safe to call even where the Badging API isn't supported
// (iOS 16.4+ and Chromium browsers support it for installed PWAs).
function clearStaleAppBadge() {
  if ('clearAppBadge' in navigator) {
    navigator.clearAppBadge().catch(function () {});
  } else if ('setAppBadge' in navigator) {
    navigator.setAppBadge(0).catch(function () {});
  }
}

// ---- LIVE SERVICE BADGE ----
function easternNow() {
  var p = {};
  new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  })
    .formatToParts(new Date())
    .forEach(function (x) {
      p[x.type] = x.value;
    });
  var date = p.year + '-' + p.month + '-' + p.day;
  return { date: date, day: new Date(date + 'T12:00:00Z').getUTCDay(), mins: Number(p.hour) * 60 + Number(p.minute) };
}

// The date of the service happening now, or else the next one coming.
function nextServiceDate() {
  var t = easternNow();
  for (var i = 0; i <= 7; i++) {
    var d = new Date(t.date + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + i);
    var found = SERVICES.some(function (s) {
      return s.day === d.getUTCDay() && (i > 0 || t.mins <= s.end);
    });
    if (found) return d.toISOString().slice(0, 10);
  }
}

function checkLiveBadge() {
  var t = easternNow();
  var isServiceLive =
    Date.now() < liveState.unscheduledUntil ||
    (liveState.skip !== t.date &&
      SERVICES.some(function (s) {
        return s.day === t.day && t.mins >= s.start && t.mins <= s.end;
      }));

  var badge = document.getElementById('liveBadge');
  if (badge) badge.style.display = isServiceLive ? 'flex' : 'none';

  var watchBtn = document.querySelector('.quick-btn[data-action="watch"]');
  var ytLaunchBtn = document.getElementById('yt-launch');
  var fbLaunchBtn = document.getElementById('fb-launch');

  [watchBtn, ytLaunchBtn, fbLaunchBtn].forEach(function (el) {
    if (el) el.classList.toggle('is-live', isServiceLive);
  });
}

// ---- HIDDEN ADMIN PANEL ----
// The 5 taps only show the panel. The Worker checks the PIN, so finding the panel gets nobody in.
function setupAdmin() {
  var overlay = document.getElementById('admin-overlay');
  var logo = document.querySelector('.header-logo');
  if (!overlay || !logo) return;
  var form = document.getElementById('admin-form');
  var cancel = document.getElementById('admin-cancel');
  var target = ''; // the service date the cancel switch applies to
  var unscheduled = document.getElementById('admin-unscheduled');
  var pin = document.getElementById('admin-pin');
  var save = document.getElementById('admin-save');
  var msg = document.getElementById('admin-msg');
  var taps = [];

  function say(text, ok) {
    msg.textContent = text;
    msg.classList.toggle('ok', !!ok);
  }

  function show() {
    target = nextServiceDate();
    var day = new Date(target + 'T12:00:00Z').toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC'
    });
    document.getElementById('admin-cancel-label').textContent = 'Cancel ' + day;
    cancel.checked = liveState.skip === target;
    var on = Date.now() < liveState.unscheduledUntil;
    unscheduled.checked = on;
    document.getElementById('admin-until').textContent = on
      ? 'On until ' + new Date(liveState.unscheduledUntil).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
      : 'Turns off by itself after 3 hours';
  }

  function open() {
    overlay.classList.add('show');
    save.disabled = true;
    try {
      pin.value = localStorage.getItem('mhbcAdminPin') || '';
    } catch (e) {}
    say('Loading the current setting…');
    refreshLiveStatus().then(function (fresh) {
      if (!fresh) return say('Couldn’t load the current setting. Close this and try again.');
      show();
      save.disabled = false;
      say('');
    });
  }

  logo.addEventListener('click', function () {
    var now = Date.now();
    taps = taps.filter(function (t) {
      return now - t < 3000;
    });
    taps.push(now);
    if (taps.length >= 5) {
      taps = [];
      open();
    }
  });

  document.getElementById('admin-close').addEventListener('click', function () {
    overlay.classList.remove('show');
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var key = pin.value.trim();
    if (!key) return say('Enter your PIN.');
    save.disabled = true;
    say('Saving…');
    fetch(LIVE_STATUS_URL, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ skip: cancel.checked ? target : '', unscheduled: unscheduled.checked })
    })
      .then(function (r) {
        return r.json().then(function (data) {
          if (!r.ok) {
            if (r.status === 401) localStorage.removeItem('mhbcAdminPin');
            return say(data.error || 'Not saved.');
          }
          liveVersion++;
          applyLiveState(data);
          checkLiveBadge();
          show();
          localStorage.setItem('mhbcAdminPin', key);
          say('Updated for all users', true);
        });
      })
      .catch(function () {
        say('Couldn’t confirm the save. Check your connection, then reopen this panel.');
      })
      .then(function () {
        save.disabled = false;
      });
  });

  if (/[?&]admin=1/.test(location.search)) open();
}

// ---- SERVICE WORKER ----
// Registered after the page has fully loaded (see the bottom of the INIT section), so it never competes with the
// page's own images and fonts for bandwidth.
function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    // Auto-apply SW updates: when a new service worker skips waiting and
    // takes control (sw.js already does self.skipWaiting() + clients.claim()
    // on every update), the page it's controlling is still running the OLD
    // rendered DOM/JS. `controllerchange` fires the moment that handoff
    // happens, so we use it to silently reload — the user gets the new
    // version on their very next interaction instead of having to close
    // and reopen the app a second time.
    //
    // Two guards keep this safe:
    // 1. `hadController` — on a brand-new install there's no previous
    //    controller, so the *first* controllerchange just means "the SW is
    //    now in charge for the first time," not "an update happened." We
    //    skip reloading in that case and only start reacting to
    //    controllerchange events after that baseline is set.
    // 2. A sessionStorage timestamp cooldown — protects against a genuine
    //    infinite loop (e.g. a bug that makes the browser think sw.js
    //    changed on every load) by refusing to auto-reload more than once
    //    every 10 seconds, no matter how many controllerchange events fire.
    var hadController = !!navigator.serviceWorker.controller;
    var reloading = false;

    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (!hadController) {
        hadController = true;
        return;
      }
      if (reloading) return;

      var last = Number(sessionStorage.getItem('mhbcSwReloadAt') || 0);
      if (Date.now() - last < 10000) {
        console.warn('MHBC: skipping SW auto-reload — one already happened in the last 10s.');
        return;
      }
      sessionStorage.setItem('mhbcSwReloadAt', String(Date.now()));

      reloading = true;
      window.location.reload();
    });

    navigator.serviceWorker
      .register('./sw.js')
      .then(function (reg) {
        // Look for updates every time the user brings the app back to the
        // foreground (home screen reopen, app switcher, tab focus). Without
        // this, the browser may sit on its own cached copy of sw.js for up
        // to 24h before checking again — this makes "next open" reliable.
        document.addEventListener('visibilitychange', function () {
          if (document.visibilityState === 'visible') {
            reg.update().catch(function () {});
          }
        });
      })
      .catch(function (err) {
        console.error('Service worker registration failed:', err);
      });
  }
}

// ---- INIT ----
// Wires up every button as soon as the page's HTML is ready, instead of waiting for every image and font to finish
// downloading (window.onload). On a slow connection that means taps work right away.
function initApp() {
  populateChapters('JHN', 1);
  var bookSel = document.getElementById('bibleBook');
  if (bookSel) {
    bookSel.addEventListener('change', function () {
      populateChapters(this.value, 1);
    });
  }

  document.querySelectorAll('.pill').forEach(function (pill) {
    pill.addEventListener('click', function () {
      document.querySelectorAll('.pill').forEach(function (p) {
        p.classList.remove('active');
      });
      this.classList.add('active');
      currentTrans = this.getAttribute('data-trans');
      currentCode = this.getAttribute('data-code');
    });
  });

  var bibleBtn = document.getElementById('openBibleBtn');
  if (bibleBtn) bibleBtn.addEventListener('click', openBible);

  document.querySelectorAll('.nav-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var page = this.getAttribute('data-page');
      if (page) showPage(page);
    });
  });

  document.querySelectorAll('.quick-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var action = this.getAttribute('data-action');
      var url = this.getAttribute('data-url');

      if (action === 'directory') {
        openChurchDirectory();
      } else if (action) {
        showPage(action);
      } else if (url) {
        window.open(url, '_blank');
      }
    });
  });

  document.querySelectorAll('.cg-group-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var groupId = this.getAttribute('data-group');
      var groupName = this.getAttribute('data-name');
      if (groupId && groupName) openRoom(groupId, groupName);
    });
  });

  var backToSelect = document.getElementById('cg-back-to-select');
  if (backToSelect) {
    backToSelect.addEventListener('click', function () {
      currentRoomId = null;
      showCGScreen('select');
    });
  }

  var roomFbLaunch = document.getElementById('cg-room-fb-launch');
  if (roomFbLaunch) {
    roomFbLaunch.addEventListener('click', function () {
      var link = ROOM_FB_LINKS[currentRoomId];
      if (link) window.open(link, '_blank');
    });
  }

  var roomPrayerLaunch = document.getElementById('cg-room-prayer-launch');
  if (roomPrayerLaunch) {
    roomPrayerLaunch.addEventListener('click', function () {
      var link = PRAYER_LINKS[currentRoomId];
      if (link) window.open(link, '_blank');
    });
  }

  document.querySelectorAll('.podcast-direct-card[data-podcast]').forEach(function (card) {
    card.addEventListener('click', function () {
      var platform = PODCAST_LINKS[this.getAttribute('data-podcast')];
      if (platform && platform.url) window.open(platform.url, '_blank');
    });
  });

  document.querySelectorAll('.podcast-launch-card[data-podcast]').forEach(function (card) {
    card.addEventListener('click', function () {
      openPodcastPicker(this.getAttribute('data-podcast'));
    });
  });

  var podcastPickerOverlay = document.getElementById('podcast-picker-overlay');
  if (podcastPickerOverlay) {
    podcastPickerOverlay.addEventListener('click', function (e) {
      if (e.target === podcastPickerOverlay) closePodcastPicker();
    });
  }

  var podcastPickerClose = document.getElementById('podcast-picker-close');
  if (podcastPickerClose) {
    podcastPickerClose.addEventListener('click', closePodcastPicker);
  }

  document.querySelectorAll('.picker-option[data-show]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var show = this.getAttribute('data-show');
      var platform = PODCAST_LINKS[currentPodcastPlatform];
      if (platform && platform[show]) window.open(platform[show], '_blank');
      closePodcastPicker();
    });
  });

  var locationCard = document.getElementById('location-card');
  if (locationCard) {
    locationCard.addEventListener('click', function (e) {
      // Tapping the phone number dials; everything else on the card opens the map.
      if (e.target.closest && e.target.closest('a')) return;
      window.open('https://www.google.com/maps/search/?api=1&query=301+Teel+Road+Beckley+WV+25801', '_blank');
    });
  }

  var ytLaunch = document.getElementById('yt-launch');
  if (ytLaunch) {
    ytLaunch.addEventListener('click', function () {
      window.open('https://www.youtube.com/@maxwellhillbaptistchurch9695/streams', '_blank');
    });
  }

  var liveBadge = document.getElementById('liveBadge');
  if (liveBadge) {
    liveBadge.addEventListener('click', function () {
      showPage('watch');
    });
  }

  clearStaleAppBadge();
  checkLiveBadge();
  refreshLiveStatus();
  setInterval(function () {
    checkLiveBadge();
    if (document.visibilityState === 'visible') refreshLiveStatus();
  }, 60000);
  // Phones pause timers in the background, so also check the moment the app is reopened.
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') {
      checkLiveBadge();
      refreshLiveStatus();
    }
  });
  setupAdmin();
  tryGenerateQR();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}

if (document.readyState === 'complete') {
  registerServiceWorker();
} else {
  window.addEventListener('load', registerServiceWorker);
}

// ============================================================
// iOS Safari / WebKit UI Fix: phantom thickness/floating of the bottom
// nav bar during pinch-zoom.
// ============================================================
(function applyWebKitFixes() {
  if (!window.visualViewport) return;

  function syncViewport() {
    var bottomNav = document.querySelector('.bottom-nav');
    if (!bottomNav) return;

    if (window.visualViewport.scale > 1) {
      var offset = window.innerHeight - window.visualViewport.height - window.visualViewport.offsetTop;
      bottomNav.style.transform = 'translateY(' + Math.max(0, offset) + 'px)';
    } else {
      bottomNav.style.transform = '';
    }
  }

  window.visualViewport.addEventListener('resize', syncViewport);
  window.visualViewport.addEventListener('scroll', syncViewport);
})();

// ============================================================
// ASK "KEN" — Pastor Ken 'Killen'ator (AI chat)
// The question goes to our small Cloudflare helper (the "Worker"), which searches the sermon
// archive, asks the AI, and adds the real Bible text. Nothing big is downloaded by the phone.
// ============================================================
// Paste the address wrangler printed when you deployed the Worker (it ends in .workers.dev).
var ASK_KEN_URL = 'https://killenator.maxwellhill.workers.dev';

// One chat can ask this many questions before it asks you to start a new one (keeps a forgotten, ever-growing
// chat from using up the free daily allowance).
var ASK_KEN_MAX_QUESTIONS = 20;

// Tap-to-ask examples shown before the first question. Change these any time.
var ASK_KEN_SUGGESTIONS = [
  'What has Pastor Ken taught about worry?',
  'How should I pray?',
  'What does the Bible say about forgiveness?',
  'What were the services about last week?'
];

// The link that travels along when a member shares an answer.
var ASK_KEN_SHARE_URL = 'https://app.maxwellhillbaptistchurch.com/';

(function setupAskKen() {
  var log = document.getElementById('askken-log');
  var input = document.getElementById('askken-input');
  var sendBtn = document.getElementById('askken-send');
  var chips = document.getElementById('askken-chips');
  var clearBtn = document.getElementById('askken-clear');
  if (!log || !input || !sendBtn) return;

  // The chat lives only in this phone's memory. Each entry in `turns` is one question and its answer.
  // The last 3 answered exchanges ride along with each question so follow-ups like "tell me more" make sense.
  // Nothing is saved, and other people's chats never mix with yours.
  var turns = [];
  var asked = 0; // every trip to the Worker counts, including retries and edits (they use the daily allowance too)
  var busy = false;
  var editing = null; // { turn, box } while a question is being edited

  // Fixed, built-in icon drawings (never member or AI text), so innerHTML is safe here.
  var ICONS = {
    retry:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>',
    edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>',
    // "Share" = open box with an up arrow. Drawn from the Feather icon set (feathericons.com, MIT license,
    // free for any use, no attribution required in the app). Not Apple's own symbol.
    share:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>'
  };

  function addMessage(role, text) {
    var div = document.createElement('div');
    div.className = 'askken-msg askken-' + role;
    div.textContent = text; // textContent (not innerHTML) so nothing in an answer can run as code
    log.appendChild(div);
    div.scrollIntoView({ behavior: 'smooth', block: 'end' });
    return div;
  }

  function addBox(bubble, headText) {
    var box = document.createElement('div');
    box.className = 'askken-box';
    var head = document.createElement('div');
    head.className = 'askken-box-head';
    head.textContent = headText;
    box.appendChild(head);
    bubble.appendChild(box);
    return box;
  }

  function line(cls, text) {
    var d = document.createElement('div');
    d.className = cls;
    d.textContent = text;
    return d;
  }

  // "Listen for yourself": service, date, and the minute mark. These come from the sermon database, not the AI.
  function addSources(bubble, sources) {
    var box = addBox(bubble, 'Listen for yourself in our podcasts');
    // Feather Icons (feathericons.com, MIT license: free for any use, same as ICONS.share above).
    var copyBadgeHtml =
      '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg><span>Copy</span>';
    var copiedBadgeHtml =
      '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg><span>Copied</span>';

    sources.forEach(function (x) {
      var item = document.createElement('div');
      item.className = 'askken-src';
      item.appendChild(
        line('askken-src-main', x.serviceLabel + ', ' + x.dateText + (x.time ? ', around the ' + x.time + ' mark' : ''))
      );

      // Only the title (not the "Episode: " label) is tappable, and it is exactly what gets copied.
      var epTitle = x.date + ' - ' + x.title;
      var epWrap = document.createElement('div');
      epWrap.className = 'askken-src-sub askken-ep-wrap';

      var epLabel = document.createElement('span');
      epLabel.textContent = 'Episode: ';

      var copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'askken-copy-pill';
      copyBtn.setAttribute('aria-label', 'Copy episode title: ' + epTitle);
      copyBtn.title = 'Tap to copy episode title';

      var epText = document.createElement('span');
      epText.className = 'askken-copy-text';
      epText.textContent = epTitle;

      var badge = document.createElement('span');
      badge.className = 'askken-copy-badge';
      badge.innerHTML = copyBadgeHtml;

      copyBtn.appendChild(epText);
      copyBtn.appendChild(badge);

      var resetTimer = null;
      copyBtn.addEventListener('click', function () {
        copyText(epTitle).then(function (ok) {
          if (!ok) {
            showToast('Couldn\u2019t copy. Try again.');
            return;
          }
          badge.innerHTML = copiedBadgeHtml;
          copyBtn.classList.add('copied');
          showToast('Episode title copied!');
          clearTimeout(resetTimer);
          resetTimer = setTimeout(function () {
            badge.innerHTML = copyBadgeHtml;
            copyBtn.classList.remove('copied');
          }, 2000);
        });
      });

      epWrap.appendChild(epLabel);
      epWrap.appendChild(copyBtn);
      item.appendChild(epWrap);
      if (x.guest)
        item.appendChild(line('askken-src-sub', x.guest === 'guest' ? 'Guest speaker' : 'Guest speaker: ' + x.guest));
      box.appendChild(item);
    });
    var note = document.createElement('div');
    note.className = 'askken-note';
    note.appendChild(
      document.createTextNode(
        'Find it in our Sunday or Wednesday podcasts (Spotify, Amazon Music, Apple Podcasts, and more\u2014available under '
      )
    );
    var link = document.createElement('span');
    link.className = 'askken-link';
    link.textContent = 'Watch & Listen';
    link.addEventListener('click', function () {
      showPage('watch');
    });
    note.appendChild(link);
    note.appendChild(
      document.createTextNode(
        '). Tap an episode title above to copy it, and then paste it into your preferred podcast app\u2019s search bar\u2014or simply scroll to that date (all episode titles start with the date) and fast-forward to the suggested timestamp. Note: Our archive includes occasional guest speakers, and the \u2018Killen\u2019ator may sometimes attribute their words to Pastor Ken.'
      )
    );
    box.appendChild(note);
  }

  // Real Bible text, fetched from the Bible API by the Worker (the AI only names the passages).
  function addScripture(bubble, verses) {
    var box = addBox(bubble, 'Scripture (' + (verses[0].translation || 'BSB') + ')');
    verses.forEach(function (v) {
      var item = document.createElement('div');
      item.className = 'askken-verse';
      item.appendChild(line('askken-verse-ref', v.ref));
      if (v.text) item.appendChild(line('askken-verse-text', v.text));
      box.appendChild(item);
    });
  }

  // ---- Small helpers for the Retry / Edit / Share buttons ----
  function makeButton(label, aria, icon, extraClass, onClick) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'askken-act' + (extraClass ? ' ' + extraClass : '');
    b.setAttribute('aria-label', aria);
    if (icon) b.innerHTML = icon;
    b.appendChild(document.createTextNode(label));
    b.addEventListener('click', onClick);
    return b;
  }

  function makeRow(side) {
    var d = document.createElement('div');
    d.className = 'askken-actions askken-actions-' + side;
    return d;
  }

  function lastTurn() {
    return turns[turns.length - 1];
  }

  function overCap() {
    return asked >= ASK_KEN_MAX_QUESTIONS;
  }

  var CAP_TOAST = 'Chat is full. Start a new chat.';

  function setBusy(v) {
    busy = v;
    sendBtn.disabled = v;
    log.classList.toggle('askken-busy', v);
  }

  // Decides which buttons show right now:
  //  - Edit and Retry: only on the most recent question (so an old answer can't be changed out from under the chat)
  //  - Share: one button, on the most recent turn, once at least one answer exists. It shares the WHOLE chat,
  //    so it would be confusing to repeat it under every answer.
  function refreshActions() {
    var canShare = turns.some(function (t) {
      return !!t.a;
    });
    turns.forEach(function (t, i) {
      var isLast = i === turns.length - 1;
      var isEditing = !!(editing && editing.turn === t);
      t.userActs.style.display = isLast && !isEditing ? '' : 'none';
      t.retryBtn.style.display = isLast ? '' : 'none';
      t.shareBtn.style.display = isLast && canShare ? '' : 'none';
      t.botActs.style.display = isLast ? '' : 'none';
    });
  }

  // The chat history that goes with a question: the (up to) 3 answered exchanges that came BEFORE it.
  function historyBefore(turn) {
    var idx = turns.indexOf(turn);
    return turns
      .slice(0, idx < 0 ? turns.length : idx)
      .filter(function (t) {
        return t.a;
      })
      .slice(-3)
      .map(function (t) {
        return { q: t.q, a: t.a.slice(0, 700) };
      });
  }

  // ---- Share ----
  // Shares the WHOLE conversation as plain text: every question, answer, podcast reference and Bible passage.
  // Plain text is the one format that reads the same in iMessage, SMS, WhatsApp, email, Facebook Messenger, and
  // Notes on iPhone, Mac, Android and PC. (A screenshot would cut off long chats, can't be searched or copied
  // from, and many browsers can't share images.)
  //
  // Uses the phone/computer's own share sheet where there is one (iPhone, iPad, Mac Safari, Android, and Chrome/Edge
  // on Windows and Mac). Where there isn't (for example desktop Firefox), it copies the text so it can be pasted.
  //
  // IMPORTANT: everything goes in `text`, including the app link. If a separate `url` is also passed, iPhone's
  // Messages and some Android apps keep ONLY the link and silently drop the text.

  // Tidy up text so a stray extra blank line or Windows line break can't mess up the layout.
  function cleanText(s) {
    return String(s == null ? '' : s)
      .replace(/\r\n?/g, '\n')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function buildShareText() {
    var done = turns.filter(function (t) {
      return t.a;
    });
    if (!done.length) return '';

    var RULE = '\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500';
    var out = ['THE \u2018KILLEN\u2019ATOR', 'Maxwell Hill Baptist Church', ''];
    var anySources = false;

    done.forEach(function (t, i) {
      out.push(RULE, '');
      out.push(done.length > 1 ? 'QUESTION ' + (i + 1) : 'QUESTION');
      out.push(cleanText(t.q), '');
      out.push('ANSWER');
      out.push(cleanText(t.a), '');

      var sources = t.sources || [];
      if (sources.length) {
        anySources = true;
        out.push('LISTEN FOR YOURSELF');
        out.push('Find it in our Sunday or Wednesday podcasts (search "Maxwell Hill Baptist Church" on Spotify, Amazon Music, Apple Podcasts, and more):', '');
        sources.forEach(function (x, xi) {
          if (xi > 0) out.push('');
          out.push('\u2022 ' + x.serviceLabel + ', ' + x.dateText + (x.time ? ', around the ' + x.time + ' mark' : ''));
          out.push('   Podcast episode: ' + x.date + ' - ' + x.title);
          if (x.guest) out.push('   ' + (x.guest === 'guest' ? 'Guest speaker' : 'Guest speaker: ' + x.guest));
        });
        out.push('');
      }

      var verses = (t.scripture || []).filter(function (v) {
        return v && v.ref;
      });
      if (verses.length) {
        out.push('SCRIPTURE');
        out.push('Berean Standard Bible (BSB):', '');
        verses.forEach(function (v, vi) {
          if (vi > 0) out.push('');
          out.push(v.ref);
          if (v.text) out.push(cleanText(v.text));
        });
        out.push('');
      }
    });

    out.push(RULE, '');
    if (anySources) {
      out.push(
        'Note: Our archive includes occasional guest speakers, and the \u2018Killen\u2019ator may sometimes attribute their words to Pastor Ken.',
        ''
      );
    }
        out.push(
      'Answered by the \u2018Killen\u2019ator, the AI helper in the Maxwell Hill Baptist Church app (not Pastor Ken himself). AI makes mistakes, so double-check important information.',
      '',
      'Try it for yourself! Already have the app? Open it from your Home Screen. Don\u2019t have it yet? Tap the link below, then add it to your Home Screen.',
      '',
      'Once inside, tap:',
      '\uD83E\uDD16 Ask \u201cKen\u201d',
      '',
      ASK_KEN_SHARE_URL
    );
    return out.join('\n');
  }

  function legacyCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    var ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (e) {}
    document.body.removeChild(ta);
    return ok;
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard
        .writeText(text)
        .then(function () {
          return true;
        })
        .catch(function () {
          return legacyCopy(text);
        });
    }
    return Promise.resolve(legacyCopy(text));
  }

  function copyInstead(text) {
    copyText(text).then(function (ok) {
      showToast(ok ? 'Copied! Paste it to share.' : 'Couldn\u2019t copy. Try again.');
    });
  }

  function shareChat() {
    var text = buildShareText();
    if (!text) return;
    var data = { title: 'The \u2018Killen\u2019ator \u2014 Maxwell Hill Baptist Church', text: text };
    var canNative = typeof navigator.share === 'function' && (!navigator.canShare || navigator.canShare(data));
    if (canNative) {
      navigator.share(data).catch(function (err) {
        if (err && err.name === 'AbortError') return; // they just closed the share sheet
        copyInstead(text);
      });
    } else {
      copyInstead(text);
    }
  }

  // ---- Edit ----
  function cancelEdit() {
    if (!editing) return;
    if (editing.box.parentNode) editing.box.parentNode.removeChild(editing.box);
    editing.turn.userEl.style.display = '';
    editing = null;
    refreshActions();
  }

  function startEdit(turn) {
    if (busy || turn !== lastTurn()) return;
    cancelEdit();

    var box = document.createElement('div');
    box.className = 'askken-editbox';
    var ta = document.createElement('textarea');
    ta.className = 'askken-edit-input';
    ta.maxLength = 500;
    ta.rows = 3;
    ta.value = turn.q;
    ta.setAttribute('aria-label', 'Edit your question');
    box.appendChild(ta);

    function submit() {
      var text = ta.value.trim();
      if (!text) return;
      if (overCap()) {
        showToast(CAP_TOAST);
        return;
      }
      cancelEdit();
      turn.q = text;
      turn.userEl.textContent = text;
      runTurn(turn);
    }

    var row = makeRow('user');
    row.appendChild(makeButton('Cancel', 'Cancel editing', '', '', cancelEdit));
    row.appendChild(makeButton('Send', 'Send the edited question', '', 'askken-act-primary', submit));
    box.appendChild(row);

    ta.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') cancelEdit();
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        submit();
      }
    });

    turn.userEl.style.display = 'none';
    log.insertBefore(box, turn.userEl.nextSibling);
    editing = { turn: turn, box: box };
    refreshActions();
    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  // ---- Retry ----
  function retryTurn(turn) {
    if (busy || turn !== lastTurn()) return;
    if (overCap()) {
      showToast(CAP_TOAST);
      return;
    }
    runTurn(turn);
  }

  // One question and its answer: a "turn". Creates the member's bubble, the AI's bubble, and their buttons.
  function createTurn(q) {
    var turn = { q: q, a: null, scripture: [], sources: [] };

    turn.userEl = addMessage('user', q);
    turn.userActs = makeRow('user');
    turn.editBtn = makeButton('Edit', 'Edit your question', ICONS.edit, '', function () {
      startEdit(turn);
    });
    turn.userActs.appendChild(turn.editBtn);
    log.appendChild(turn.userActs);

    turn.botEl = addMessage('bot', '');
    turn.botActs = makeRow('bot');
    turn.retryBtn = makeButton('Retry', 'Ask this question again', ICONS.retry, '', function () {
      retryTurn(turn);
    });
    turn.shareBtn = makeButton('Share', 'Share this whole conversation', ICONS.share, '', function () {
      shareChat();
    });
    turn.botActs.appendChild(turn.retryBtn);
    turn.botActs.appendChild(turn.shareBtn);
    log.appendChild(turn.botActs);

    turns.push(turn);
    return turn;
  }

  // Sends a turn's question to the Worker and fills in its answer. Used for new questions, Retry, and Edit.
  function runTurn(turn) {
    if (busy) return;
    cancelEdit();
    asked++;
    setBusy(true);

    turn.a = null;
    turn.scripture = [];
    turn.sources = [];
    var q = turn.q;
    var history = historyBefore(turn);
    var bubble = turn.botEl;
    bubble.textContent = 'Searching the sermon archive\u2026';
    bubble.classList.add('askken-thinking');
    refreshActions();

    var controller = new AbortController();
    var timer = setTimeout(function () {
      controller.abort();
    }, 45000);

    var startedAt = Date.now();

    // One trip to the Worker. Hands back the HTTP status along with the reply so we can tell kinds of errors apart.
    function askWorker() {
      return fetch(ASK_KEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q, history: history }),
        signal: controller.signal
      }).then(function (r) {
        return r
          .json()
          .catch(function () {
            return {};
          })
          .then(function (data) {
            return { status: r.status, data: data };
          });
      });
    }

    askWorker()
      .then(function (res) {
        // Silent retry, ONCE. Only for the Worker's "I hit a snag reaching the AI" error (HTTP 502), which means
        // Google's AI had a brief hiccup. Never for the daily-limit / too-busy message (429), never for a lost
        // connection, and not if the first try already took 20+ seconds (so the whole thing stays inside the
        // 45-second timeout above). The member just keeps seeing "Searching the sermon archive...".
        if (res.status === 502 && res.data && res.data.error && Date.now() - startedAt < 20000) {
          return new Promise(function (resolve) {
            setTimeout(resolve, 1500);
          }).then(askWorker);
        }
        return res;
      })
      .then(function (res) {
        var data = res.data;
        bubble.classList.remove('askken-thinking');
        bubble.textContent = data.answer || data.error || 'Something went wrong. Try again in a bit.';
        if (data.answer) turn.a = data.answer;
        turn.scripture = data.scripture || [];
        turn.sources = data.sources || [];
        if (data.sources && data.sources.length) addSources(bubble, data.sources);
        if (data.scripture && data.scripture.length) addScripture(bubble, data.scripture);
      })
      .catch(function () {
        bubble.classList.remove('askken-thinking');
        bubble.textContent = "Couldn't connect. Check your signal and try again.";
      })
      .then(function () {
        clearTimeout(timer);
        setBusy(false);
        refreshActions();
        turn.botActs.scrollIntoView({ behavior: 'smooth', block: 'end' });
      });
  }

  function send(question) {
    var q = (question || input.value).trim();
    if (!q || busy) return;
    if (overCap()) {
      addMessage('bot', 'This chat has gotten long. Tap \u201cStart a new chat\u201d below to keep going.');
      return;
    }
    cancelEdit();
    if (chips) chips.style.display = 'none';
    if (clearBtn) clearBtn.style.display = 'block';

    var turn = createTurn(q);
    input.value = '';
    runTurn(turn);
  }

  if (chips) {
    ASK_KEN_SUGGESTIONS.forEach(function (text) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'askken-chip';
      b.textContent = text;
      b.addEventListener('click', function () {
        send(text);
      });
      chips.appendChild(b);
    });
  }
  sendBtn.addEventListener('click', function () {
    send();
  });
  if (clearBtn) {
    clearBtn.addEventListener('click', function () {
      cancelEdit();
      log.innerHTML = '';
      turns = [];
      asked = 0;
      input.value = '';
      if (chips) chips.style.display = '';
      clearBtn.style.display = 'none';
    });
  }
})();
