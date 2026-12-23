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

  // Metadata only: the full file waits until the video is on screen. Browsers only autoplay muted video.
  function video(v) {
    return '<div class="shots-col">' + line(1, '<span class="k">"video"</span>: {') +
      '<div class="shots"><video src="' + esc(v.src) + '" poster="' + esc(v.poster) + '" aria-label="' + esc(v.alt) +
      '" width="720" height="1280" controls muted loop playsinline preload="metadata"></video></div>' + line(1, "},") + "</div>";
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
  index.innerHTML = groups.map(function (id, g) {
    return '<div><span class="k">"' + id + '"</span>: [' + data[id].map(function (app) {
      return '<button type="button" class="s">' + esc(JSON.stringify(app.name)) + "</button>";
    }).join(", ") + "]" + (g < groups.length - 1 ? "," : "") + "</div>";
  }).join("");
  var buttons = Array.from(index.querySelectorAll("button"));
  pretty.hidden = false;
  raw.hidden = true;

  var current = -1;
  function setCurrent(i) {
    if (i === current) return;
    current = i;
    buttons.forEach(function (b, n) {
      if (n === i) b.setAttribute("aria-current", "true");
      else b.removeAttribute("aria-current");
    });
    position.textContent = JSON.stringify(apps[i].name) + " " + (i + 1) + "/" + apps.length;
  }

  function go(i) {
    setCurrent((i + apps.length) % apps.length);
    slides.scrollTo({ left: current * slides.clientWidth });
  }

  // Play whichever video is at least half on screen; people who ask for less motion press play themselves.
  var calm = matchMedia("(prefers-reduced-motion: reduce)");
  var watcher = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) e.target.pause();
      else if (!calm.matches) e.target.play().catch(function () {}); // blocked, e.g. Low Power Mode: controls remain
    });
  }, { threshold: 0.5 });
  slides.querySelectorAll("video").forEach(function (v) {
    v.muted = true;
    watcher.observe(v);
  });

  // Swipes and tabbing scroll natively; update once the scroll settles so it can't fight go().
  var settle;
  slides.addEventListener("scroll", function () {
    clearTimeout(settle);
    settle = setTimeout(function () { setCurrent(Math.round(slides.scrollLeft / slides.clientWidth)); }, 120);
  });

  buttons.forEach(function (b, i) { b.addEventListener("click", function () { go(i); }); });
  document.getElementById("prev").addEventListener("click", function () { go(current - 1); });
  document.getElementById("next").addEventListener("click", function () { go(current + 1); });
  pretty.addEventListener("keydown", function (e) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.target.tagName === "VIDEO" && e.target.readyState) return; // the player uses these keys to seek
    var to = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: apps.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    go(to);
  });
  setCurrent(0);
})();
