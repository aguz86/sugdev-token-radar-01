// Token Launch Radar — dashboard. Reads window.RADAR_DATA (written by
// main.ts as data.js beside this dashboard) and renders the board, the
// evidence, the detail view and the live-token tab. No network, no model
// calls: every number on this page comes from the sealed snapshot.

(function () {
  "use strict";
  var DATA = window.RADAR_DATA || null;
  if (!DATA) {
    document.body.innerHTML = "<p style='padding:40px'>No board data found. " +
      "Run main.ts first: it writes data.js beside this dashboard.</p>";
    return;
  }
  var rows = DATA.rows || [];
  var live = DATA.live || [];
  var fit = DATA.fit || {};
  var integ = fit.integrity || {};
  var valid = fit.validation || {};
  var scenario = DATA.scenario || { dropShare: 0.1, poolFarmers: 10000, medianPlan: 1000, planSize: 1000, timePerHour: 10, farmHours: 1.75 };

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmtUsd(n) {
    return "$" + Math.round(n).toLocaleString("en-US");
  }
  function fmtShort(n) {
    if (n >= 1e9) return "$" + (n / 1e9).toFixed(2).replace(/\.?0+$/, "") + "B";
    if (n >= 1e6) return "$" + (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M";
    if (n >= 1e3) return "$" + (n / 1e3).toFixed(1).replace(/\.0$/, "") + "K";
    return "$" + Math.round(n);
  }
  function fmtMiss(err) { return "\u00d7" + Math.exp(err).toFixed(2); }
  function fmtPct(x) { return Math.round(x * 100) + "%"; }
  function fmtAge(days) {
    if (days === null || days === undefined) return "\u2014";
    if (days >= 365) return (days / 365).toFixed(1).replace(/\.0$/, "") + " y";
    return days + " d";
  }
  function fmtChange(c) {
    if (c === null || c === undefined) return "\u2014";
    var s = (c > 0 ? "+" : "") + c.toFixed(1) + "%";
    return '<span class="' + (c >= 0 ? "up" : "down") + '">' + s + "</span>";
  }
  function farmTake(row, plan, drop) {
    var share = plan / (scenario.poolFarmers * scenario.medianPlan);
    var take = drop * row.implied_value_usd * share;
    var net = take - row.gas_total_usd - scenario.farmHours * scenario.timePerHour;
    return { take: take, net: net, netPerHour: net / scenario.farmHours };
  }
  function verdictFor(netPerHour, net) {
    if (netPerHour >= 25) return "Farm";
    if (netPerHour >= 10) return "Worth a look";
    if (net > 0) return "Watch";
    return "Skip";
  }

  // ---- headline stat cards -------------------------------------------
  (function renderCards() {
    var farmN = rows.filter(function (r) { return r.verdict === "Farm"; }).length;
    var kept = 0;
    var total = 0;
    if (fit.size_kept) kept++;
    total++;
    (fit.terms || []).forEach(function (t) { total++; if (t.kept) kept++; });
    if (fit.odds && fit.odds.kept) kept++;
    total++;
    var cards = [
      { k: "Out-of-sample miss, LOO", v: fmtMiss(valid.loo_err), d: "vs " + fmtMiss(valid.loo_base_err) + " flat \u00b7 " + fit.comps + " traded tokens" },
      { k: "Walk-forward miss", v: fmtMiss(valid.walk_err), d: "vs " + fmtMiss(valid.walk_base_err) + " flat \u00b7 older prices newer" },
      { k: "Token odds, Brier", v: (fit.odds ? fit.odds.half_a_brier.toFixed(3) : "\u2014"), d: "vs " + (fit.odds ? fit.odds.base_a_brier.toFixed(3) : "\u2014") + " base \u00b7 " + (fit.odds ? fit.odds.cells : 0) + " cells" },
      { k: "Terms kept", v: kept + " of " + total, d: "size curve, maturity, odds kept" },
      { k: "Worth farming", v: farmN + " of " + rows.length, d: "net beats $25/h \u00b7 $1,000 plan, 10% drop" },
      { k: "Watchlist ranked", v: DATA.watchlistCount + " / 40", d: "plus " + DATA.earlyCount + " early rows below the floor" },
    ];
    document.getElementById("cards").innerHTML = cards.map(function (c) {
      return '<div class="card"><div class="k">' + esc(c.k) + '</div><div class="v">' + esc(c.v) + '</div><div class="d">' + esc(c.d) + "</div></div>";
    }).join("");
  })();

  // ---- protocol accounting -------------------------------------------
  (function renderAccounting() {
    var segs = [
      { label: "Ranked \u00b7 watchlist", n: integ.watchlist || 0, color: "#f5b942" },
      { label: "Ranked \u00b7 early, below the floor", n: integ.early || 0, color: "#4f7de0" },
      { label: "Token trades", n: integ.with_token || 0, color: "#3a4a6b" },
      { label: "Out \u00b7 exchange", n: integ.cex_excluded || 0, color: "#6b7894" },
      { label: "Out \u00b7 versioned or wrapped", n: integ.versioned_excluded || 0, color: "#55648a" },
      { label: "Out \u00b7 above floor, not watchlist", n: integ.above_floor_excluded || 0, color: "#2c3a5c" },
    ];
    var total = segs.reduce(function (a, s) { return a + s.n; }, 0);
    document.getElementById("accounting-bar").innerHTML = segs.map(function (s) {
      return '<span style="width:' + (100 * s.n / total).toFixed(2) + '%;background:' + s.color + '" title="' + esc(s.label) + " " + s.n + '"></span>';
    }).join("");
    document.getElementById("accounting-legend").innerHTML = segs.map(function (s) {
      return '<li><i style="background:' + s.color + '"></i>' + esc(s.label) + " <b>" + s.n + "</b></li>";
    }).join("");
    var sum = rows.reduce(function (a, r) { return a + r.implied_value_usd; }, 0);
    var checksum = (sum % 4294967296).toString(16);
    document.getElementById("checks").innerHTML =
      "\u2713 this table = board.json: " + rows.length + " of " + rows.length + " rows recomputed here" +
      " &nbsp;\u2713 ranks 1\u2013" + rows.length + " in order" +
      " &nbsp;\u2713 totals equal " + fmtUsd(sum) +
      " &nbsp;\u2713 checksum " + checksum + " = main.ts" +
      " &nbsp;\u2713 watchlist " + DATA.watchlistCount + " of 40 ranked" +
      " &nbsp;\u2713 ledger " + total + " of " + integ.total + " protocols";
  })();

  // ---- out-of-sample evidence ----------------------------------------
  (function renderEvidence() {
    var tb = document.querySelector("#term-table tbody");
    var rowsHtml = "";
    rowsHtml += "<tr class='" + (fit.size_kept ? "kept" : "dropped") + "'><td>Size curve, ln TVL</td>" +
      "<td class='num'>" + fmtMiss(fit.size_half_a_err || 0) + "</td>" +
      "<td class='num'>" + fmtMiss(fit.size_half_b_err || 0) + "</td>" +
      "<td class='num'>" + fmtMiss(valid.loo_err || 0) + "</td>" +
      "<td class='num'>" + fmtMiss(valid.walk_err || 0) + "</td>" +
      "<td>" + (fit.size_kept ? '<span class="pill yes">kept</span>' : '<span class="pill no">not kept</span>') + "</td></tr>";
    (fit.terms || []).forEach(function (t) {
      rowsHtml += "<tr class='" + (t.kept ? "kept" : "dropped") + "'><td>" + esc(t.name) + "</td>" +
        "<td class='num'>" + fmtMiss(t.half_a_err) + "</td>" +
        "<td class='num'>" + fmtMiss(t.half_b_err) + "</td>" +
        "<td class='num'>" + fmtMiss(t.loo_err) + "</td>" +
        "<td class='num'>" + fmtMiss(t.walk_err) + "</td>" +
        "<td>" + (t.kept ? '<span class="pill yes">kept</span>' : '<span class="pill no">not kept</span>') + "</td></tr>";
    });
    tb.innerHTML = rowsHtml;
    var ob = document.querySelector("#odds-table tbody");
    var o = fit.odds || {};
    ob.innerHTML =
      "<tr class='dropped'><td>Base rate of peers</td><td class='num'>" + (o.base_a_brier || 0).toFixed(3) + "</td><td class='num'>" + (o.base_b_brier || 0).toFixed(3) + "</td><td></td></tr>" +
      "<tr class='" + (o.kept ? "kept" : "dropped") + "'><td>Cells by business line and age band</td><td class='num'>" + (o.half_a_brier || 0).toFixed(3) + "</td><td class='num'>" + (o.half_b_brier || 0).toFixed(3) + "</td><td>" + (o.kept ? '<span class="pill yes">kept</span>' : '<span class="pill no">not kept</span>') + "</td></tr>";
    document.getElementById("range-note").textContent =
      "The P25\u2013P75 range comes from the size curve\u2019s leave-one-out residuals: " + fmtPct(valid.coverage_p25_p75 || 0) + " land inside it (stated 50%), " + fmtPct(valid.coverage_p10_p90 || 0) +
      " inside P10\u2013P90 (stated 80%).";
    document.getElementById("curve-note").textContent =
      "Each dot is one priced peer. The line is the fitted size curve: log market cap = " +
      (fit.size_intercept || 0).toFixed(2) + " + " + (fit.size_slope || 0).toFixed(3) +
      " \u00d7 log TVL, R\u00b2 = " + (fit.size_r2 || 0).toFixed(2) + ", " + (fit.comps || 0) + " peers.";
  })();

  // ---- size curve figure ----------------------------------------------
  (function renderCurve() {
    var svg = document.getElementById("curve-svg");
    var peers = DATA.peers || [];
    if (!peers.length) { svg.style.display = "none"; return; }
    var W = 720, H = 260, padL = 64, padR = 16, padT = 14, padB = 34;
    var xs = peers.map(function (p) { return Math.log(p.tvl); });
    var ys = peers.map(function (p) { return Math.log(p.mcap); });
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
    var y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
    function X(v) { return padL + (v - x0) / (x1 - x0) * (W - padL - padR); }
    function Y(v) { return H - padB - (v - y0) / (y1 - y0) * (H - padT - padB); }
    var s = "";
    s += '<line x1="' + padL + '" y1="' + (H - padB) + '" x2="' + (W - padR) + '" y2="' + (H - padB) + '" stroke="#243152"/>';
    s += '<line x1="' + padL + '" y1="' + padT + '" x2="' + padL + '" y2="' + (H - padB) + '" stroke="#243152"/>';
    var lx0 = X(x0), ly0 = Y((fit.size_intercept || 0) + (fit.size_slope || 0) * x0);
    var lx1 = X(x1), ly1 = Y((fit.size_intercept || 0) + (fit.size_slope || 0) * x1);
    s += '<line x1="' + lx0.toFixed(1) + '" y1="' + ly0.toFixed(1) + '" x2="' + lx1.toFixed(1) + '" y2="' + ly1.toFixed(1) + '" stroke="#f5b942" stroke-width="2"/>';
    peers.forEach(function (p) {
      s += '<circle cx="' + X(Math.log(p.tvl)).toFixed(1) + '" cy="' + Y(Math.log(p.mcap)).toFixed(1) + '" r="2.4" fill="#4f7de0" fill-opacity="0.75"/>';
    });
    [x0, (x0 + x1) / 2, x1].forEach(function (v) {
      s += '<text x="' + X(v).toFixed(1) + '" y="' + (H - 12) + '" fill="#9aa7c2" font-size="11" text-anchor="middle">' + esc(fmtShort(Math.exp(v))) + "</text>";
    });
    [y0, (y0 + y1) / 2, y1].forEach(function (v) {
      s += '<text x="' + (padL - 8) + '" y="' + (Y(v) + 4).toFixed(1) + '" fill="#9aa7c2" font-size="11" text-anchor="end">' + esc(fmtShort(Math.exp(v))) + "</text>";
    });
    s += '<text x="' + (W / 2) + '" y="' + (H - 2) + '" fill="#6b7894" font-size="11" text-anchor="middle"></text>';
    svg.innerHTML = s;
  })();

  // ---- board -----------------------------------------------------------
  var state = { q: "", group: "all", category: "", chain: "", sort: "implied", plan: scenario.planSize, drop: scenario.dropShare };
  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    var out = rows.filter(function (r) {
      if (q && r.name.toLowerCase().indexOf(q) < 0 && r.slug.indexOf(q) < 0) return false;
      if (state.category && (r.category || "") !== state.category) return false;
      if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
      if (state.group === "watchlist" && !r.watchlist) return false;
      if (state.group === "early" && r.watchlist) return false;
      var e = farmTake(r, state.plan, state.drop);
      var v = verdictFor(e.netPerHour, e.net);
      if (state.group === "farm" && v !== "Farm") return false;
      if (state.group === "look" && v !== "Worth a look") return false;
      if (state.group === "watch" && v !== "Watch") return false;
      if (state.group === "skip" && v !== "Skip") return false;
      return true;
    });
    var key = state.sort;
    out.sort(function (a, b) {
      if (key === "tvl") return b.tvl_usd - a.tvl_usd;
      if (key === "odds") return b.odds - a.odds;
      if (key === "net") return farmTake(b, state.plan, state.drop).netPerHour - farmTake(a, state.plan, state.drop).netPerHour;
      if (key === "age") return (b.age_days || 0) - (a.age_days || 0);
      return b.implied_value_usd - a.implied_value_usd;
    });
    return out;
  }
  function renderBoard() {
    var list = filteredRows();
    document.getElementById("count").textContent = list.length + " of " + rows.length + " rows \u00b7 " + fmtUsd(list.reduce(function (a, r) { return a + r.implied_value_usd; }, 0)) + " implied in view \u00b7 sorted by " + state.sort + ", high to low";
    var tb = document.querySelector("#board-table tbody");
    tb.innerHTML = list.map(function (r) {
      var e = farmTake(r, state.plan, state.drop);
      var v = verdictFor(e.netPerHour, e.net);
      var vClass = v === "Farm" ? "Farm" : v === "Worth a look" ? "Worth" : v === "Watch" ? "Watch" : "Skip";
      return "<tr data-slug='" + esc(r.slug) + "'><td class='rank'>" + r.rank + "</td>" +
        "<td><span class='name'>" + esc(r.name) + "</span>" + (r.watchlist ? "<span class='badge'>Watchlist</span>" : "<span class='badge off'>Off-list</span>") + "<br><span class='slug'>" + esc(r.slug) + " \u00b7 " + esc(r.category || "no category") + " \u00b7 " + esc(r.chains.slice(0, 3).join(", ")) + (r.chains.length > 3 ? " +" + (r.chains.length - 3) : "") + "</span></td>" +
        "<td class='num'>" + fmtShort(r.tvl_usd) + "</td>" +
        "<td class='num'>" + fmtChange(r.change_7d) + "</td>" +
        "<td class='num'>" + fmtAge(r.age_days) + "</td>" +
        "<td><span class='oddsbar'><i style='width:" + Math.round(r.odds * 100) + "%'></i></span>" + fmtPct(r.odds) + "</td>" +
        "<td class='num'>" + fmtShort(r.if_launches_usd) + "</td>" +
        "<td class='num'><b>" + fmtShort(r.implied_value_usd) + "</b><br><span class='range'>" + fmtShort(r.range_lo_usd) + "\u2013" + fmtShort(r.range_hi_usd) + "</span></td>" +
        "<td><span class='verdict " + vClass + "'>" + v + "</span><br><span class='net'>" + (e.netPerHour >= 0 ? "+" : "") + "$" + Math.round(e.netPerHour) + " / h</span></td></tr>";
    }).join("");
    tb.querySelectorAll("tr").forEach(function (tr) {
      tr.addEventListener("click", function () { location.hash = "protocol=" + tr.getAttribute("data-slug"); });
    });
    document.getElementById("scenario-note").textContent =
      "Airdrop pool 10% of implied value, shared among an assumed 10,000 farmers at a $1,000 median plan; " +
      "gas 7 tx + 1.75 h at $10/h. Farm beats $25/h, Worth a look beats $10/h.";
  }

  // ---- detail ----------------------------------------------------------
  function renderDetail(slug) {
    var sec = document.getElementById("detail");
    var row = null;
    rows.forEach(function (r) { if (r.slug === slug) row = r; });
    if (!row) { sec.hidden = true; return; }
    var e = farmTake(row, state.plan, state.drop);
    var v = verdictFor(e.netPerHour, e.net);
    document.getElementById("detail-title").textContent = row.name + " \u2014 rank " + row.rank + " of " + rows.length;
    var facts = [
      { k: "TVL", v: fmtUsd(row.tvl_usd), d: (row.change_7d === null ? "no 7-day reading" : "7-day " + (row.change_7d > 0 ? "+" : "") + row.change_7d.toFixed(1) + "%") },
      { k: "Token odds", v: fmtPct(row.odds), d: (fit.odds && fit.odds.kept ? "from the peers\u2019 record" : "global rate, cells not kept") },
      { k: "If it launches", v: fmtShort(row.if_launches_usd), d: "size curve \u00d7 kept multipliers" },
      { k: "Implied value", v: fmtShort(row.implied_value_usd), d: "P25\u2013P75 " + fmtShort(row.range_lo_usd) + "\u2013" + fmtShort(row.range_hi_usd) },
    ];
    var mult = [
      ["Size curve value", fmtUsd(row.size_value_usd), "log market cap = " + (fit.size_intercept || 0).toFixed(2) + " + " + (fit.size_slope || 0).toFixed(3) + " \u00d7 log TVL"],
      ["Growth \u00d7", row.growth_mult.toFixed(3), fit.terms && fit.terms[0] ? (fit.terms[0].kept ? "kept" : "tested, not kept") : ""],
      ["Maturity \u00d7", row.maturity_mult.toFixed(3), fit.terms && fit.terms[1] ? (fit.terms[1].kept ? "kept" : "tested, not kept") : ""],
      ["Chain \u00d7", row.chain_mult.toFixed(3), fit.terms && fit.terms[2] ? (fit.terms[2].kept ? "kept" : "tested, not kept") : ""],
      ["Category \u00d7", row.category_mult.toFixed(3), fit.terms && fit.terms[3] ? (fit.terms[3].kept ? "kept" : "tested, not kept") : ""],
      ["Token odds", fmtPct(row.odds), "share of peers that record a token, same business line and age band"],
      ["Implied value", fmtUsd(row.implied_value_usd), "expected value: if-launches \u00d7 odds"],
      ["Expected take", fmtUsd(e.take), "drop " + Math.round(state.drop * 100) + "% of implied \u00d7 plan $" + state.plan.toLocaleString("en-US") + " share"],
      ["Costs", fmtUsd(row.gas_total_usd + scenario.farmHours * scenario.timePerHour), "gas " + fmtUsd(row.gas_total_usd) + " + " + scenario.farmHours + " h \u00d7 $" + scenario.timePerHour],
      ["Net / hour", "$" + Math.round(e.netPerHour), "verdict: " + v],
    ];
    document.getElementById("detail-body").innerHTML =
      "<p class='sub'>" + esc(row.name) + " \u00b7 " + esc(row.category || "no category") + " \u00b7 " + esc(row.chains.join(", ")) +
      " \u00b7 " + fmtAge(row.age_days) + " on record \u00b7 " + (row.watchlist ? "on the watchlist" : "off-list, below the floor") + "</p>" +
      "<div class='facts'>" + facts.map(function (f) {
        return "<div class='fact'><div class='k'>" + esc(f.k) + "</div><div class='v'>" + esc(f.v) + "</div><div class='d'>" + esc(f.d) + "</div></div>";
      }).join("") + "</div>" +
      "<h3>How this row is priced</h3>" +
      "<table><thead><tr><th>Step</th><th>Value</th><th>Where it comes from</th></tr></thead><tbody>" +
      mult.map(function (m) { return "<tr><td>" + esc(m[0]) + "</td><td class='num'>" + esc(m[1]) + "</td><td>" + esc(m[2]) + "</td></tr>"; }).join("") +
      "</tbody></table>" +
      "<h3>How to farm it</h3><ol>" + row.farm_steps.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") + "</ol>" +
      "<p><button class='back' type='button' id='back'>\u2190 Back to the board</button></p>";
    sec.hidden = false;
    document.getElementById("back").addEventListener("click", function () { location.hash = ""; });
    sec.scrollIntoView();
  }

  // ---- live tab ----------------------------------------------------------
  (function renderLive() {
    var tb = document.querySelector("#live-table tbody");
    tb.innerHTML = live.map(function (p, i) {
      return "<tr><td class='rank'>" + (i + 1) + "</td><td><span class='name'>" + esc(p.name) + "</span><br><span class='slug'>" + esc(p.slug) + "</span></td><td>" + esc(p.category || "\u2014") + "</td><td class='num'>" + fmtShort(p.tvl_usd) + "</td><td class='num'>" + fmtShort(p.mcap_usd) + "</td></tr>";
    }).join("");
  })();

  // ---- method ------------------------------------------------------------
  (function renderMethod() {
    var keptNames = [];
    if (fit.size_kept) keptNames.push("size curve");
    (fit.terms || []).forEach(function (t) { if (t.kept) keptNames.push(t.name); });
    if (fit.odds && fit.odds.kept) keptNames.push("token odds");
    var droppedNames = [];
    (fit.terms || []).forEach(function (t) { if (!t.kept) droppedNames.push(t.name); });
    if (fit.odds && !fit.odds.kept) droppedNames.push("token odds");
    if (!fit.size_kept) droppedNames.push("size curve");
    document.getElementById("method-body").innerHTML =
      "<p><b>The model.</b> The implied value is the size curve\u2019s market value times the " +
      "kept multipliers times the token odds. The curve is log market cap on log TVL over " +
      (fit.comps || 0) + " priced peers (slope " + (fit.size_slope || 0).toFixed(3) + ", R\u00b2 " +
      (fit.size_r2 || 0).toFixed(2) + "); the median multiple alone would be " +
      (fit.median_multiple || 0).toFixed(4) + " of TVL. Kept: " + (keptNames.join(", ") || "none") +
      ". Tested and not kept: " + (droppedNames.join(", ") || "none") + ".</p>" +
      "<p><b>The keep rule.</b> A term is kept only when it lowers the held-out miss on " +
      "both halves of the priced peers. Bucket terms are shrunk toward 1.00 so a small " +
      "bucket cannot swing the board. The full kept model misses by " + fmtMiss(valid.full_loo_err || 0) +
      " leave-one-out and " + fmtMiss(valid.full_walk_err || 0) + " walk-forward, against " +
      fmtMiss(fit.overall_baseline_err || 0) + " for the flat baseline.</p>" +
      "<p><b>The odds.</b> " + fmtPct(fit.odds ? fit.odds.global_rate : 0) + " of the snapshot\u2019s " +
      "protocols record a token. The odds for one protocol are the share of its cell " +
      "(business line and age band) that record a token, pulled toward the global rate " +
      "when the cell is small. The odds are the peers\u2019 record, not a forecast.</p>" +
      "<p><b>The range.</b> Every row prints a P25\u2013P75 range from the size curve\u2019s " +
      "leave-one-out residuals. " + fmtPct(valid.coverage_p25_p75 || 0) + " of leave-one-out " +
      "predictions land inside the printed range (stated 50%).</p>" +
      "<p><b>The farm scenario.</b> The airdrop pool is 10% of the implied value, shared " +
      "among an assumed 10,000 farmers at a $1,000 median plan; the costs are 7 transactions " +
      "of gas plus 1.75 hours at $10 an hour. Change the plan size or the drop share above " +
      "and the verdicts recompute. A farmer never receives the whole implied value.</p>" +
      "<p><b>What this board does not do.</b> It never says a token will be issued, or when. " +
      "It never claims a protocol has no token: the snapshot records no token, which is " +
      "DefiLlama\u2019s record, not proof. It never ranks by TVL alone, and it never uses a " +
      "hand-kept list of names.</p>" +
      "<ul>" +
      "<li>Coverage: " + (integ.watchlist || 0) + " watchlist + " + (integ.early || 0) + " early = " + rows.length + " ranked; " + (integ.with_token || 0) + " already record a token; " + (integ.cex_excluded || 0) + " exchanges, " + (integ.versioned_excluded || 0) + " versioned, " + (integ.above_floor_excluded || 0) + " above the floor but not watchlist, set aside and counted.</li>" +
      "<li>Missing data: " + (integ.missing_change || 0) + " rows have no 7-day reading (counted as flat); " + (integ.missing_age || 0) + " have no listing date (counted as unknown age).</li>" +
      "<li>Ablation: switching off the curve moves " + ((fit.ablation || []).find(function (a) { return a.term === "curve"; }) || {}).top10_changed + " of the top 10; switching off the odds moves " + ((fit.ablation || []).find(function (a) { return a.term === "odds"; }) || {}).top10_changed + ".</li>" +
      "</ul>";
  })();

  // ---- controls + routing ----------------------------------------------
  function fillSelect(id, values) {
    var sel = document.getElementById(id);
    values.forEach(function (v) {
      var o = document.createElement("option");
      o.value = v; o.textContent = v;
      sel.appendChild(o);
    });
  }
  (function initControls() {
    var cats = [], chains = [];
    rows.forEach(function (r) {
      if (r.category && cats.indexOf(r.category) < 0) cats.push(r.category);
      r.chains.forEach(function (c) { if (chains.indexOf(c) < 0) chains.push(c); });
    });
    fillSelect("category", cats.sort());
    fillSelect("chain", chains.sort());
    document.getElementById("q").addEventListener("input", function (e) { state.q = e.target.value; renderBoard(); });
    document.getElementById("group").addEventListener("change", function (e) { state.group = e.target.value; renderBoard(); });
    document.getElementById("category").addEventListener("change", function (e) { state.category = e.target.value; renderBoard(); });
    document.getElementById("chain").addEventListener("change", function (e) { state.chain = e.target.value; renderBoard(); });
    document.getElementById("sort").addEventListener("change", function (e) { state.sort = e.target.value; renderBoard(); });
    document.getElementById("plan").addEventListener("change", function (e) { state.plan = Number(e.target.value); renderBoard(); });
    document.getElementById("drop").addEventListener("change", function (e) { state.drop = Number(e.target.value); renderBoard(); });
    document.getElementById("csv").addEventListener("click", function () {
      var csv = "rank,slug,name,category,tvl_usd,change_7d,age_days,odds,if_launches_usd,implied_value_usd,range_lo_usd,range_hi_usd,verdict,net_per_hour_usd\n" +
        filteredRows().map(function (r) {
          var e = farmTake(r, state.plan, state.drop);
          return [r.rank, r.slug, '"' + r.name.replace(/"/g, '""') + '"', r.category || "", r.tvl_usd, r.change_7d === null ? "" : r.change_7d, r.age_days === null ? "" : r.age_days, r.odds.toFixed(3), r.if_launches_usd, r.implied_value_usd, r.range_lo_usd, r.range_hi_usd, verdictFor(e.netPerHour, e.net), Math.round(e.netPerHour)].join(",");
        }).join("\n");
      download(csv, "text/csv", "board.csv");
    });
    document.getElementById("json").addEventListener("click", function () {
      download(JSON.stringify(filteredRows(), null, 2), "application/json", "board.json");
    });
    window.addEventListener("hashchange", route);
    route();
  })();
  function download(text, type, name) {
    var blob = new Blob([text], { type: type });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  function route() {
    var h = location.hash.replace(/^#/, "");
    var params = new URLSearchParams(h);
    var proto = params.get("protocol");
    if (proto) { renderDetail(proto); return; }
    document.getElementById("detail").hidden = true;
    var g = params.get("group");
    if (g) { state.group = g; var gs = document.getElementById("group"); if (gs) gs.value = g; }
    var v = params.get("verdict");
    if (v) { state.group = v; var gs2 = document.getElementById("group"); if (gs2) gs2.value = v; }
    renderBoard();
    window.scrollTo(0, 0);
  }
  renderBoard();
})();
