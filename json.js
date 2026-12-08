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
    if (key === "screenshots" && v.length) {
      var imgs = v.map(function (s) {
        return '<img src="' + esc(s.src) + '" alt="' + esc(s.alt) + '" width="600" height="1304" loading="lazy" decoding="async">';
      }).join("");
      return '<details class="shots-toggle ln" style="--d:' + depth + '"><summary>' + k +
        '<span class="p">[' + v.length + "]</span>" + end + '</summary><div class="shots">' + imgs + "</div></details>";
    }
    if (Array.isArray(v)) return line(depth, k + "[" + v.map(scalar).join(", ") + "]" + end);
    if (v && typeof v === "object") {
      var keys = Object.keys(v);
      return line(depth, k + "{") +
        keys.map(function (kk, i) { return entry(kk, v[kk], depth + 1, i < keys.length - 1); }).join("") +
        line(depth, "}" + end);
    }
    return line(depth, k + scalar(v) + end);
  }

  function card(app, comma) {
    var keys = Object.keys(app);
    return '<article class="app-card json-card">' + line(0, "{") +
      keys.map(function (k, i) { return entry(k, app[k], 1, i < keys.length - 1); }).join("") +
      line(0, "}" + (comma ? "," : "")) + "</article>";
  }

  ["apps", "in_beta"].forEach(function (id) {
    var list = data[id];
    document.getElementById(id).innerHTML = list.map(function (app, i) { return card(app, i < list.length - 1); }).join("");
  });

  var pretty = document.getElementById("pretty");
  var toggle = document.getElementById("toggle-raw");
  var copy = document.getElementById("copy-json");
  pretty.hidden = false;
  raw.hidden = true;
  document.getElementById("json-tools").hidden = false;

  toggle.addEventListener("click", function () {
    var showRaw = raw.hidden;
    raw.hidden = !showRaw;
    pretty.hidden = showRaw;
    toggle.setAttribute("aria-pressed", String(showRaw));
    toggle.lastChild.textContent = showRaw ? " view pretty" : " view raw";
  });

  copy.addEventListener("click", function () {
    var label = copy.lastChild;
    navigator.clipboard.writeText(raw.textContent).then(
      function () { label.textContent = " copied!"; },
      function () { label.textContent = " copy failed"; }
    ).then(function () {
      setTimeout(function () { label.textContent = " copy as JSON"; }, 1500);
    });
  });
})();
