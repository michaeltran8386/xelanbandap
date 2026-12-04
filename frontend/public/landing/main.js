/* OJT Placement Portal — presentation landing interactions */
(function () {
  'use strict';
  document.documentElement.classList.remove('no-js');

  var DEMO_URL = '/';
  // Hiện đúng domain đang chạy (Vercel, Docker localhost:8080, ...)
  if (/^https?:$/.test(location.protocol)) {
    document.querySelectorAll('[data-host]').forEach(function (el) { el.textContent = location.host; });
  }
  var SECTION_IDS = ['roles', 'features', 'flows', 'demo', 'team'];
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Reveal on scroll ---------- */
  // Checked on scroll/resize (no IntersectionObserver) so content never stays hidden,
  // even when the page is jumped to via keyboard or opened in a background tab.
  var pendingReveal = Array.prototype.slice.call(document.querySelectorAll('.reveal'));
  if (reduceMotion) {
    pendingReveal.forEach(function (el) { el.classList.add('is-in'); });
    pendingReveal = [];
  } else {
    pendingReveal.forEach(function (el) {
      var idx = el.parentElement ? Array.prototype.indexOf.call(el.parentElement.children, el) : 0;
      el.style.transitionDelay = Math.min(idx, 5) * 60 + 'ms';
    });
  }
  function revealVisible() {
    if (!pendingReveal.length) return;
    var limit = window.innerHeight * 0.94;
    pendingReveal = pendingReveal.filter(function (el) {
      if (el.getBoundingClientRect().top < limit) { el.classList.add('is-in'); return false; }
      return true;
    });
  }

  /* ---------- Scroll spy + progress ---------- */
  var navLinks = {};
  document.querySelectorAll('[data-nav]').forEach(function (a) { navLinks[a.getAttribute('data-nav')] = a; });
  var sections = SECTION_IDS.map(function (id) { return document.getElementById(id); });
  var progressBar = document.getElementById('progressBar');

  function currentIndex() {
    var y = window.scrollY + window.innerHeight * 0.35;
    var idx = -1;
    sections.forEach(function (s, i) { if (s && s.offsetTop <= y) idx = i; });
    return idx;
  }

  function onScroll() {
    revealVisible();
    var idx = currentIndex();
    SECTION_IDS.forEach(function (id, i) {
      if (navLinks[id]) {
        navLinks[id].classList.toggle('is-active', i === idx);
        if (i === idx) navLinks[id].setAttribute('aria-current', 'true');
        else navLinks[id].removeAttribute('aria-current');
      }
    });
    var max = document.documentElement.scrollHeight - window.innerHeight;
    if (progressBar) progressBar.style.width = (max > 0 ? (window.scrollY / max) * 100 : 0) + '%';
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();

  // Remember the last keyboard target so fast repeated key presses don't
  // read a stale position while the smooth scroll is still running.
  var navTarget = null;
  var navTime = 0;
  function goTo(idx) {
    idx = Math.max(-1, Math.min(idx, sections.length - 1));
    navTarget = idx;
    navTime = Date.now();
    if (idx < 0) { window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }); return; }
    var s = sections[Math.min(idx, sections.length - 1)];
    if (s) s.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  }

  /* ---------- Keyboard presenter controls ---------- */
  document.addEventListener('keydown', function (e) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    var t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    // Let tablists / radiogroups handle their own arrow keys
    if (t && t.closest && t.closest('[role="tablist"],[role="radiogroup"],.swim__scroll')) {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') return;
    }
    var idx = (navTarget !== null && Date.now() - navTime < 900) ? navTarget : currentIndex();
    switch (e.key) {
      case 'ArrowRight':
      case 'PageDown':
        e.preventDefault(); goTo(idx + 1); break;
      case 'ArrowLeft':
      case 'PageUp':
        e.preventDefault(); goTo(idx - 1); break;
      case 'Home':
      case '0':
        e.preventDefault(); goTo(-1); break;
      case '1': case '2': case '3': case '4': case '5':
        e.preventDefault(); goTo(Number(e.key) - 1); break;
      case 'd':
      case 'D':
        e.preventDefault(); window.open(DEMO_URL, '_blank', 'noopener'); break;
      default:
    }
  });

  /* ---------- Generic roving tabs (role tabs + scenario segmented) ---------- */
  function roving(container, selector, attr, onSelect) {
    var items = Array.prototype.slice.call(container.querySelectorAll(selector));
    function select(item, focus) {
      items.forEach(function (it) {
        var on = it === item;
        it.setAttribute(attr, on ? 'true' : 'false');
        it.tabIndex = on ? 0 : -1;
      });
      if (focus) item.focus();
      onSelect(item);
    }
    items.forEach(function (it, i) {
      it.addEventListener('click', function () { select(it, false); });
      it.addEventListener('keydown', function (e) {
        var n = null;
        if (e.key === 'ArrowRight') n = items[(i + 1) % items.length];
        if (e.key === 'ArrowLeft') n = items[(i - 1 + items.length) % items.length];
        if (e.key === 'Home') n = items[0];
        if (e.key === 'End') n = items[items.length - 1];
        if (n) { e.preventDefault(); select(n, true); }
      });
    });
    return select;
  }

  var roleTabs = document.querySelector('.roletabs');
  if (roleTabs) {
    roving(roleTabs, '[role="tab"]', 'aria-selected', function (tab) {
      var role = tab.getAttribute('data-role');
      document.querySelectorAll('.appframe .panel').forEach(function (p) {
        p.hidden = p.id !== 'panel-' + role;
      });
    });
  }

  /* ---------- NV1 / NV2 scenarios ---------- */
  var SCENARIOS = {
    a: {
      nv1: [['SUBMITTED', 'Đã nộp'], ['INTERVIEWING', 'Phỏng vấn'], ['PASSED', 'Đạt'], ['OFFERED', 'Có lời mời'], ['ACCEPTED', 'SV nhận', 'ok']],
      nv2: [['WAITING', 'Chờ', 'wait'], ['VOIDED', 'Tự hủy · NV1 đã nhận', 'void']],
      outcome: { badge: 'PLACED', text: '<b>Đã có chỗ thực tập.</b> Hệ thống giữ chỗ ngay khi SV nhận lời mời, NV2 tự hủy, doanh nghiệp NV2 không bao giờ thấy đơn.' }
    },
    b: {
      nv1: [['SUBMITTED', 'Đã nộp'], ['INTERVIEWING', 'Phỏng vấn'], ['REJECTED', 'Không đạt', 'bad']],
      nv2: [['WAITING', 'Chờ', 'wait'], ['SUBMITTED', 'Tự kích hoạt', 'wake'], ['INTERVIEWING', 'Phỏng vấn'], ['OFFERED', 'Có lời mời'], ['ACCEPTED', 'SV nhận', 'ok']],
      outcome: { badge: 'PLACED', text: '<b>NV2 tự kích hoạt</b> khi NV1 không đạt — nếu tin NV2 còn mở, còn hạn và còn chỗ. Nếu không, NV2 bị hủy.' }
    },
    c: {
      nv1: [['SUBMITTED', 'Đã nộp'], ['REJECTED', 'Bị từ chối', 'bad']],
      nv2: [['WAITING', 'Chờ', 'wait'], ['SUBMITTED', 'Tự kích hoạt', 'wake'], ['OFFERED', 'Có lời mời'], ['UNSUCCESSFUL', 'Lời mời hết hạn', 'bad']],
      outcome: { badge: 'AWAITING_SCHOOL', school: true, text: '<b>Chờ nhà trường.</b> Admin phân bổ trực tiếp SV vào vị trí còn chỗ: cùng ngành → khác ngành → FAcademy.' }
    }
  };

  var scenBody = document.getElementById('scenBody');

  function pillHtml(step, delay) {
    var cls = step[2] ? ' pill--' + step[2] : '';
    return '<span class="pill' + cls + '" style="animation-delay:' + delay + 'ms">' + step[0] + '<small>' + step[1] + '</small></span>';
  }
  function trackHtml(label, sub, steps, baseDelay) {
    var html = '<div class="track"><p class="track__label">' + label + '<small>' + sub + '</small></p><div class="track__flow">';
    steps.forEach(function (s, i) {
      var d = baseDelay + i * 140;
      if (i > 0) html += '<span class="arrow" aria-hidden="true" style="animation-delay:' + (d - 70) + 'ms">→</span>';
      html += pillHtml(s, d);
    });
    return html + '</div></div>';
  }
  function renderScenario(key) {
    var s = SCENARIOS[key];
    if (!s || !scenBody) return;
    var nv1Delay = 0;
    var nv2Delay = key === 'a' ? s.nv1.length * 140 : s.nv1.length * 140; // NV2 reacts after NV1 ends
    var endDelay = Math.max(nv1Delay + s.nv1.length * 140, nv2Delay + s.nv2.length * 140) + 80;
    scenBody.innerHTML =
      trackHtml('NV1', 'bắt buộc', s.nv1, nv1Delay) +
      trackHtml('NV2', 'tùy chọn', s.nv2, nv2Delay) +
      '<div class="outcome' + (s.outcome.school ? ' outcome--school' : '') + '" style="animation-delay:' + endDelay + 'ms">' +
      '<span class="outcome__badge">' + s.outcome.badge + '</span><p>' + s.outcome.text + '</p></div>';
  }
  var seg = document.querySelector('.seg');
  if (seg) {
    roving(seg, '[role="radio"]', 'aria-checked', function (btn) { renderScenario(btn.getAttribute('data-scen')); });
  }
  renderScenario('a');

  /* ---------- Swimlane player ---------- */
  var swim = document.querySelector('.swim');
  var steps = swim ? Array.prototype.slice.call(swim.querySelectorAll('.step')) : [];
  var caption = document.getElementById('swimCaption');
  var playBtn = document.getElementById('swimPlay');
  var prevBtn = document.getElementById('swimPrev');
  var nextBtn = document.getElementById('swimNext');
  var scroller = swim ? swim.querySelector('.swim__scroll') : null;
  var CAPTIONS = [
    'Nhà trường mở đợt OJT và nạp danh sách sinh viên.',
    'Doanh nghiệp tạo tin tuyển (yêu cầu, số chỗ, hạn nộp) rồi gửi duyệt.',
    'Nhà trường duyệt tin → tin mở cho sinh viên. Từ chối phải có lý do.',
    'Sinh viên chọn NV1 (+ NV2) và nộp một lần; hồ sơ & CV được chốt tại lúc nộp.',
    'Doanh nghiệp xét hồ sơ, đề xuất ca phỏng vấn — hệ thống chặn ca trùng lịch SV.',
    'Sinh viên xác nhận ca, hoặc xin đổi ca (tối đa 1 lần, trước ≥ 24 giờ).',
    'Doanh nghiệp ghi kết quả và gửi lời mời kèm hạn trả lời.',
    'Sinh viên nhận lời mời → hệ thống khóa và giữ chỗ, NV2 tự hủy.',
    'Nhà trường theo dõi 4 nhóm trạng thái và phân bổ sinh viên chưa có chỗ.'
  ];
  var cur = -1;
  var timer = null;

  function show(i) {
    cur = Math.max(-1, Math.min(i, steps.length - 1));
    swim.classList.toggle('is-playing', cur >= 0);
    steps.forEach(function (st, k) {
      st.classList.toggle('is-current', k === cur);
      st.classList.toggle('is-done', k < cur);
    });
    if (caption) {
      caption.innerHTML = cur >= 0
        ? '<b>Bước ' + (cur + 1) + '/9</b>' + CAPTIONS[cur]
        : 'Bấm “Chạy luồng” để đi qua từng bước.';
    }
    if (cur >= 0 && scroller && scroller.scrollWidth > scroller.clientWidth) {
      var el = steps[cur];
      var left = el.offsetLeft - scroller.clientWidth / 2 + el.offsetWidth / 2;
      scroller.scrollTo({ left: left, behavior: reduceMotion ? 'auto' : 'smooth' });
    }
    if (prevBtn) prevBtn.disabled = cur <= 0;
    if (nextBtn) nextBtn.disabled = cur >= steps.length - 1;
  }
  function setPlaying(on) {
    if (!playBtn) return;
    playBtn.querySelector('span').textContent = on ? 'Tạm dừng' : (cur >= steps.length - 1 ? 'Chạy lại' : 'Chạy luồng');
    playBtn.querySelector('svg').innerHTML = on ? '<path d="M8 5v14M16 5v14" />' : '<path d="M8 5v14l11-7z" />';
  }
  function stop() { clearInterval(timer); timer = null; setPlaying(false); }
  function play() {
    if (cur >= steps.length - 1) show(-1);
    show(cur + 1);
    setPlaying(true);
    timer = setInterval(function () {
      if (cur >= steps.length - 1) { stop(); return; }
      show(cur + 1);
    }, 2200);
  }
  if (swim) {
    playBtn.addEventListener('click', function () { timer ? stop() : play(); });
    nextBtn.addEventListener('click', function () { stop(); show(cur + 1); });
    prevBtn.addEventListener('click', function () { stop(); show(cur - 1); });
    steps.forEach(function (st, k) {
      st.addEventListener('click', function () { stop(); show(k); });
    });
    show(-1);
    prevBtn.disabled = true;
    nextBtn.disabled = false;
  }
})();
