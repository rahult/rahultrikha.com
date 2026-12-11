// rahultrikha.com — animation with Motion (vendor/motion.min.js, loaded as window.Motion).
// The page reads fine without any of this: if Motion is missing or the visitor
// prefers reduced motion, the `anim` start states are dropped and nothing moves.
(function () {
  var root = document.documentElement;
  var M = window.Motion;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Local time in the header
  var clock = document.getElementById('local-time');
  if (clock && window.Intl) {
    try {
      var fmt = new Intl.DateTimeFormat('en-AU', {
        timeZone: 'Australia/Sydney', hour: '2-digit', minute: '2-digit',
        hour12: false, timeZoneName: 'short'
      });
      var tick = function () {
        var p = {};
        fmt.formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
        clock.lastElementChild.textContent = p.timeZoneName + ' · ' + p.hour + ':' + p.minute;
        clock.setAttribute('aria-label', 'Local time for Rahul: ' + p.hour + ':' + p.minute + ' ' + p.timeZoneName);
      };
      tick();
      clock.hidden = false;
      setInterval(tick, 15000);
    } catch (e) {}
  }

  if (!M || !M.animate || reduced) {
    root.classList.remove('anim');
    return;
  }

  var animate = M.animate, inView = M.inView, scroll = M.scroll, hover = M.hover, stagger = M.stagger;
  var soft = [0.16, 1, 0.3, 1];
  var draw = [0.22, 1, 0.36, 1];
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };

  // ——— On load: header rule draws, hero lines rise from behind their baselines
  animate('.header-rule', { scaleX: [0, 1] }, { duration: 0.5, ease: draw });
  animate('.header-left, .header-time', { opacity: [0, 1] }, { duration: 0.3, ease: 'easeOut' });
  animate('.hero-line', { y: ['105%', '0%'] }, { duration: 0.6, delay: stagger(0.09), ease: soft });
  animate('.hero-intro', { opacity: [0, 1] }, { duration: 0.4, delay: 0.48, ease: 'easeOut' });

  // ——— Project cards: screenshot uncovers top-down, details follow
  var cards = $$('.project-card');
  cards.forEach(function (card) {
    var frame = $('.card-interface-wrap', card);
    var meta = $('.card-meta', card);
    var shot = $('.card-interface-inner', card);

    inView(card, function () {
      animate(frame, { clipPath: ['inset(0 0 100% 0)', 'inset(0 0 0% 0)'] }, { duration: 0.7, ease: draw });
      animate(meta, { opacity: [0, 1] }, { duration: 0.3, delay: 0.12, ease: 'easeOut' });
      animate($$('.card-name-pill, .card-domain-chip, .card-desc, .card-tag, .card-byline', card),
        { y: [10, 0] }, { duration: 0.5, delay: stagger(0.04, { startDelay: 0.12 }), ease: soft });
    }, { margin: '0px 0px -20% 0px' });

    // Hover: the screenshot tilts toward the cursor like a held card, and the
    // frame becomes a window onto the taller screenshot, scrolling through it
    var tilt = { rotateX: 0, rotateY: 0, transformPerspective: 900 };
    var tiltSpring = { type: 'spring', stiffness: 180, damping: 22 };
    var px = 0, py = 0, queued = false;
    function applyTilt() {
      queued = false;
      var r = frame.getBoundingClientRect();
      tilt.rotateY = Math.max(-1, Math.min(1, (px - r.left) / r.width * 2 - 1)) * 5;
      tilt.rotateX = Math.max(-1, Math.min(1, (py - r.top) / r.height * 2 - 1)) * -4;
      animate(frame, tilt, tiltSpring);
    }
    function onMove(e) {
      px = e.clientX; py = e.clientY;
      if (!queued) { queued = true; requestAnimationFrame(applyTilt); }
    }
    hover(card, function () {
      card.addEventListener('pointermove', onMove);
      var travel = shot.offsetHeight - frame.clientHeight;
      if (travel > 0) animate(shot, { y: -travel }, { type: 'spring', visualDuration: 1.1, bounce: 0 });
      return function () {
        card.removeEventListener('pointermove', onMove);
        tilt.rotateX = 0; tilt.rotateY = 0;
        animate(frame, tilt, { type: 'spring', visualDuration: 0.5, bounce: 0.2 });
        animate(shot, { y: 0 }, { type: 'spring', visualDuration: 0.5, bounce: 0.15 });
      };
    });
  });

  // ——— The pile: each card sticks, then sinks back as the next one slides over it
  var stack = $('.projects-stack');
  var GAP = 24;
  var linked = [];
  var jumps = [];
  function buildStack() {
    linked.forEach(function (stop) { stop(); });
    linked = [];
    var vh = window.innerHeight;
    // Where to scroll so card i sits in its stuck position (sticky cards can't be measured directly)
    var y = stack.getBoundingClientRect().top + window.scrollY;
    cards.forEach(function (card, i) {
      jumps[i] = y - Math.min(GAP, vh - card.offsetHeight - GAP);
      y += card.offsetHeight + parseFloat(getComputedStyle(card).marginBottom);
    });
    jumps.end = y;
    var tops = cards.map(function (card) {
      // A card taller than the window sticks with its bottom edge in view instead of its top
      var top = Math.min(GAP, vh - card.offsetHeight - GAP);
      card.style.top = top + 'px';
      return top;
    });
    cards.forEach(function (card, i) {
      var next = cards[i + 1];
      if (!next) return;
      var sink = animate(card, { scale: [1, 0.94], opacity: [1, 1, 0] },
        { ease: 'linear', opacity: { times: [0, 0.55, 1], ease: 'linear' } });
      linked.push(scroll(sink, { target: next, offset: ['start end', 'start ' + tops[i + 1] + 'px'] }));
    });
  }
  if (stack && cards.length > 1) {
    root.classList.add('stacking');
    buildStack();
    var timer;
    window.addEventListener('resize', function () {
      clearTimeout(timer);
      timer = setTimeout(buildStack, 150);
    });
    window.addEventListener('load', buildStack);
  }

  // ——— The deck: five cards deal out into a fan, then straighten and drop away
  // toward the stack as you scroll
  var deck = $$('.deck li');
  var mid = (deck.length - 1) / 2;
  animate('.deck-card', { opacity: [0, 1], y: [48, 0], scale: [0.9, 1] },
    { type: 'spring', visualDuration: 0.5, bounce: 0.25, delay: stagger(0.07, { startDelay: 0.55, from: 'center' }) });
  deck.forEach(function (li, i) {
    var turn = parseFloat(li.style.getPropertyValue('--turn')) || 0;
    var lift = parseFloat(li.style.getPropertyValue('--lift')) || 0;
    var deal = animate(li, { rotate: [turn, 0], y: [lift, 110], x: [0, (i - mid) * 28], opacity: [1, 1, 0] },
      { ease: 'linear', opacity: { times: [0, 0.5, 1], ease: 'linear' } });
    scroll(deal, { target: li.parentNode, offset: ['center center', 'end start'] });
    var face = li.firstElementChild;
    hover(face, function () {
      li.style.zIndex = 5;
      animate(face, { y: -18, scale: 1.05 }, { type: 'spring', visualDuration: 0.25, bounce: 0.3 });
      return function () {
        li.style.zIndex = '';
        animate(face, { y: 0, scale: 1 }, { type: 'spring', visualDuration: 0.35, bounce: 0.2 });
      };
    });
  });

  // ——— The rail: fixed index that tracks the card in view and jumps on click
  var rail = $('.rail');
  var railLinks = $$('.rail a');
  var marker = $('.rail-marker');
  var active = -1, shown = false;
  function trackRail() {
    var y = window.scrollY, half = window.innerHeight * 0.5;
    var show = y >= jumps[0] - half && y <= jumps.end - half;
    if (show !== shown) {
      shown = show;
      if (show) rail.style.visibility = 'visible';
      animate(rail, { opacity: show ? 1 : 0, x: show ? 0 : 16 }, { duration: 0.25, ease: 'easeOut' })
        .then(function () { if (!shown) rail.style.visibility = 'hidden'; });
    }
    var now = 0;
    for (var i = 0; i < jumps.length; i++) if (y >= jumps[i] - half) now = i;
    if (now !== active) {
      active = now;
      for (var j = 0; j < railLinks.length; j++) {
        if (j === now) railLinks[j].setAttribute('aria-current', 'true');
        else railLinks[j].removeAttribute('aria-current');
      }
      animate(marker, { y: now * 28 }, { type: 'spring', visualDuration: 0.3, bounce: 0.25 });
    }
  }
  if (rail && jumps.length) {
    scroll(trackRail);
    trackRail();
    $$('[data-jump]').forEach(function (link) {
      link.addEventListener('click', function (e) {
        e.preventDefault();
        window.scrollTo({ top: jumps[+link.getAttribute('data-jump')] + 1, behavior: 'smooth' });
      });
    });
  }

  // ——— Writing: rule draws across, heading rises
  inView('.writing-section', function () {
    animate('[data-draw-rule]', { scaleX: [0, 1] }, { duration: 0.6, ease: draw });
    animate('#writing-heading', { opacity: [0, 1], y: [12, 0] }, { duration: 0.5, delay: 0.2, ease: 'easeOut' });
  }, { margin: '0px 0px -15% 0px' });

  // ——— About: the dividing rule draws (down on desktop, across on mobile)
  inView('.about-section', function () {
    var mobile = window.innerWidth <= 700;
    animate('[data-draw-vrule]', mobile ? { scaleX: [0, 1], scaleY: 1 } : { scaleY: [0, 1], scaleX: 1 },
      { duration: 0.7, ease: 'linear' });
    animate('.about-paragraphs p', { opacity: [0, 1], y: [12, 0] },
      { duration: 0.5, delay: stagger(0.1), ease: 'easeOut' });
  }, { margin: '0px 0px -15% 0px' });
})();
