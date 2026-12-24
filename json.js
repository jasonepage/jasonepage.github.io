// Renders the portfolio JSON in <pre id="raw"> as syntax-highlighted JSON cards.
// Without JS the raw JSON stays visible, so the page still works.
(function () {
  var raw = document.getElementById("raw");
  var data = JSON.parse(raw.textContent);

  function esc(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function scalar(v) {
    var text = esc(JSON.stringify(v));
    if (typeof v !== "string") return '<span class="n">' + text + "</span>";
    if (/^https:\/\//.test(v)) {
      return '<a class="s" href="' + esc(v) + '" target="_blank" rel="noopener">' + text + "</a>";
    }
    return '<span class="s">' + text + "</span>";
  }

  function line(depth, html) {
    return '<div class="ln" style="--d:' + depth + '">' + html + "</div>";
  }

  // One "key": value entry; objects open onto their own lines, arrays of scalars stay inline.
  function entry(key, v, depth, comma) {
    var k = '<span class="k">' + esc(JSON.stringify(key)) + "</span>: ";
    var end = comma ? "," : "";
    if (Array.isArray(v)) return line(depth, k + "[" + v.map(scalar).join(", ") + "]" + end);
    if (v && typeof v === "object") {
      var keys = Object.keys(v);
      return line(depth, k + "{") +
        keys.map(function (kk, i) { return entry(kk, v[kk], depth + 1, i < keys.length - 1); }).join("") +
        line(depth, "}" + end);
    }
    return line(depth, k + scalar(v) + end);
  }

  // The images are the array's elements, shown between its brackets.
  function shots(list) {
    return '<div class="shots-col">' + line(1, '<span class="k">"screenshots"</span>: [') +
      '<div class="shots">' + list.map(function (s) {
        return '<img src="' + esc(s.src) + '" alt="' + esc(s.alt) + '" width="600" height="1304" decoding="async">';
      }).join("") + "</div>" + line(1, "]") + "</div>";
  }

  // Metadata only: the full file waits until the video is on screen.
  function video(v) {
    return '<div class="shots-col">' + line(1, '<span class="k">"video"</span>: {') +
      '<div class="shots"><video src="' + esc(v.src) + '" poster="' + esc(v.poster) + '" aria-label="' + esc(v.alt) +
      '" width="720" height="1280" controls loop playsinline preload="metadata"></video></div>' + line(1, "},") + "</div>";
  }

  function card(app) {
    var keys = Object.keys(app).filter(function (k) { return k !== "screenshots" && k !== "video"; });
    return '<article class="app-card json-card" aria-label="' + esc(app.name) + '"><div>' + line(0, "{") +
      keys.map(function (k) { return entry(k, app[k], 1, true); }).join("") + "</div>" +
      '<div class="media">' + (app.video ? video(app.video) : "") + shots(app.screenshots) + "</div>" + line(0, "}") + "</article>";
  }

  var groups = ["apps", "in_beta"];
  var apps = data.apps.concat(data.in_beta);
  var slides = document.getElementById("slides");
  var index = document.getElementById("project-index");
  var position = document.getElementById("position");
  var pretty = document.getElementById("pretty");

  slides.innerHTML = apps.map(card).join("");
  index.innerHTML = groups.map(function (id) {
    return '<div><span class="k">"' + id + '"</span>: [' + data[id].map(function (app) {
      return '<button type="button" class="s">' + esc(JSON.stringify(app.name)) + "</button>";
    }).join(", ") + "],</div>";
  }).join("") + '<div><span class="k">"auto_rotate"</span>: <button type="button" class="n" id="rotate" role="switch" aria-label="Auto rotate projects"></button></div>';
  var buttons = Array.from(index.querySelectorAll("button.s"));
  var toggle = document.getElementById("rotate");
  pretty.hidden = false;
  raw.hidden = true;

  var current = -1;
  var elapsed = 0; // seconds the current project has been showing
  var rotating;
  function setRotating(on) {
    rotating = on;
    elapsed = 0;
    toggle.textContent = String(on);
    toggle.setAttribute("aria-checked", String(on));
    position.setAttribute("aria-live", on ? "off" : "polite"); // don't announce every automatic move
  }

  // Projects with a video stay for its full length.
  function dwell() {
    var v = slides.children[current].querySelector("video");
    return v ? Math.ceil(v.duration || 25) : 7;
  }

  function setCurrent(i) {
    if (i === current) return;
    current = i;
    elapsed = 0;
    buttons.forEach(function (b, n) {
      if (n === i) b.setAttribute("aria-current", "true");
      else b.removeAttribute("aria-current");
    });
    position.textContent = JSON.stringify(apps[i].name) + " " + (i + 1) + "/" + apps.length;
  }

  var moving = false; // go() is scrolling; a touch or wheel takes over
  ["touchstart", "wheel"].forEach(function (type) {
    slides.addEventListener(type, function () { moving = false; }, { passive: true });
  });
  function go(i) {
    setCurrent((i + apps.length) % apps.length);
    var left = current * slides.clientWidth;
    moving = Math.abs(slides.scrollLeft - left) > 1;
    slides.scrollTo({ left: left });
  }

  // Play whichever video is at least half on screen; people who ask for less motion press play themselves.
  var calm = matchMedia("(prefers-reduced-motion: reduce)");
  var videos = Array.from(slides.querySelectorAll("video"));
  var sound = true; // until the visitor mutes a video
  function setMuted(v, m) {
    v.autoMuted = m;
    v.muted = m;
  }
  // Browsers block sound until the visitor clicks or presses a key: play muted until then.
  function play(v) {
    setMuted(v, !sound);
    v.play().catch(function (err) {
      if (err.name !== "NotAllowedError" || v.muted) return; // scrolled away, or blocked even muted, e.g. Low Power Mode: controls remain
      setMuted(v, true);
      v.play().catch(function () {});
    });
  }
  ["click", "keydown"].forEach(function (type) {
    document.addEventListener(type, function (e) {
      if (!sound || e.target.tagName === "VIDEO") return; // the player's own mute button decides
      videos.forEach(function (v) { if (!v.paused && v.muted) play(v); });
    });
  });
  // No music from a tab nobody is looking at.
  var resume = [];
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      resume = videos.filter(function (v) { return !v.paused; });
      resume.forEach(function (v) { v.pause(); });
    } else resume.forEach(play);
  });
  var watcher = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) e.target.pause();
      else if (!calm.matches) play(e.target);
    });
  }, { threshold: 0.5 });
  videos.forEach(function (v) {
    setMuted(v, false);
    v.addEventListener("volumechange", function () {
      if (v.muted === v.autoMuted) return; // our change, not theirs
      v.autoMuted = v.muted;
      sound = !v.muted;
    });
    watcher.observe(v);
  });

  var onScreen = false;
  new IntersectionObserver(function (entries) {
    onScreen = entries[entries.length - 1].isIntersecting;
  }, { threshold: 0.5 }).observe(slides);
  setInterval(function () {
    if (!rotating || !onScreen || document.hidden || slides.matches(":focus-within")) return;
    if (++elapsed >= dwell()) go(current + 1);
  }, 1000);
  // A moving mouse means someone is reading or about to click: give them a few more seconds.
  slides.addEventListener("mousemove", function () { elapsed = Math.min(elapsed, dwell() - 5); });
  slides.addEventListener("click", function () { setRotating(false); });
  toggle.addEventListener("click", function () { setRotating(!rotating); });

  // Any deliberate move hands control to the visitor.
  function take(i) {
    setRotating(false);
    go(i);
  }

  // Swipes and tabbing scroll natively; update once the scroll settles so it can't fight go().
  var settle;
  slides.addEventListener("scroll", function () {
    clearTimeout(settle);
    settle = setTimeout(function () {
      var i = Math.round(slides.scrollLeft / slides.clientWidth);
      if (i === current) moving = false;
      if (moving) return; // a pause partway through a long scroll, not a swipe
      if (i !== current) setRotating(false);
      setCurrent(i);
    }, 120);
  });

  buttons.forEach(function (b, i) { b.addEventListener("click", function () { take(i); }); });
  document.getElementById("prev").addEventListener("click", function () { take(current - 1); });
  document.getElementById("next").addEventListener("click", function () { take(current + 1); });
  pretty.addEventListener("keydown", function (e) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.target.tagName === "VIDEO" && e.target.readyState) return; // the player uses these keys to seek
    var to = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: apps.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    take(to);
  });
  setCurrent(0);
  setRotating(!calm.matches);
})();
