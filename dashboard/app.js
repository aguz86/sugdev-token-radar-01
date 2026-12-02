// Token Launch Radar — dashboard behaviour, radar-3.
//
// Reads window.RADAR_DATA (written by main.ts as data.js beside this
// folder) and renders the board, the fit table, the integrity strip, the
// detail view, the live-token list and the model sandbox. No network:
// every byte the page needs is local.
//
// The sandbox re-implements the fitted arithmetic with the fitted
// constants from the run itself, so a figure typed here re-ranks exactly
// as the board did.

(function () {
  "use strict";

  var DATA = window.RADAR_DATA || null;
  var boardEl = document.getElementById("boardBody");
  var countEl = document.getElementById("boardCount");
  var metaEl = document.getElementById("boardMeta");

  if (!DATA || !DATA.rows) {
    var main = document.querySelector("main");
    var err = document.createElement("p");
    err.className = "error";
    err.textContent =
      "No board data found. Run main.ts first: it writes data.js beside this dashboard.";
    main.insertBefore(err, main.firstChild);
    if (metaEl) metaEl.textContent = "Board data missing.";
    return;
  }

  var FIT = DATA.fit || null;

  // --- The fitted model, same arithmetic as lib/model.ts ------------------

  var TOKEN_NATIVE = {
    Dexs: 1, Lending: 1, Yield: 1, "Yield Aggregator": 1, Derivatives: 1,
    "Liquid Staking": 1, "Liquid Restaking": 1, CDP: 1, Farm: 1,
    "Staking Pool": 1, Options: 1, Perps: 1, Synthetics: 1,
    "Algo-Stables": 1, "Dex Aggregator": 1, "Leveraged Farming": 1,
  };
  var CURATOR = {
    "Risk Curators": 1, RWA: 1, "Basis Trading": 1, Prediction: 1,
    "Prediction Market": 1, "Onchain Capital Allocator": 1,
  };
  var BRIDGE_CHAIN = {
    Bridge: 1, "Canonical Bridge": 1, Chain: 1, "Cross Chain": 1,
    "Bridge Aggregator": 1,
  };

  function categoryGroup(category) {
    if (category === null || category === undefined) return "other";
    if (TOKEN_NATIVE[category]) return "token-native";
    if (CURATOR[category]) return "curator";
    if (BRIDGE_CHAIN[category]) return "bridge-chain";
    return "other";
  }

  function ageBand(age) {
    if (age === null || age === undefined) return "unknown";
    if (age < 90) return "under-90d";
    if (age < 730) return "90d-2y";
    if (age < 1460) return "2y-4y";
    return "over-4y";
  }

  function chainBucket(n) {
    if (n <= 1) return "1";
    if (n === 2) return "2";
    if (n === 3) return "3";
    if (n === 4) return "4";
    return "5+";
  }

  function termByName(name) {
    if (!FIT || !FIT.terms) return null;
    for (var i = 0; i < FIT.terms.length; i++) {
      if (FIT.terms[i].name === name) return FIT.terms[i];
    }
    return null;
  }

  function sizeValue(tvl) {
    if (!FIT) return 0;
    if (FIT.size_kept) return Math.exp(FIT.size_intercept + FIT.size_slope * Math.log(tvl));
    return FIT.median_multiple * tvl;
  }

  function growthMult(change) {
    var t = termByName("growth");
    if (!t || !t.kept) return 1;
    var c = change === null || change === undefined ? 0 : Math.max(-50, Math.min(200, change)) / 100;
    if (c === 0) return 1;
    var slope = c >= 0 ? t.up : t.down;
    return Math.exp(slope * c);
  }

  function bucketMult(name, key) {
    var t = termByName(name);
    if (!t || !t.kept || !t.buckets) return 1;
    return t.buckets[key] || 1;
  }

  function oddsFor(category, age) {
    if (!FIT || !FIT.odds) return 0;
    if (!FIT.odds.kept) return FIT.odds.global_rate;
    var key = categoryGroup(category) + "|" + ageBand(age);
    var cells = FIT.odds.odds_cells || {};
    return cells[key] !== undefined ? cells[key] : FIT.odds.global_rate;
  }

  function implied(tvl, change, age, chains, category) {
    var value = sizeValue(tvl);
    if (value <= 0) return { implied: 0, odds: 0 };
    value *= growthMult(change);
    value *= bucketMult("maturity", ageBand(age));
    value *= bucketMult("chain", chainBucket(chains));
    value *= bucketMult("category", categoryGroup(category));
    var odds = oddsFor(category, age);
    return { implied: Math.round(value * odds), odds: odds };
  }

  // --- Formatting -----------------------------------------------------------

  function fmtUsd(v) {
    if (v >= 1e9) return "$" + (v / 1e9).toFixed(2) + "B";
    if (v >= 1e6) return "$" + (v / 1e6).toFixed(1) + "M";
    if (v >= 1e3) return "$" + (v / 1e3).toFixed(1) + "K";
    return "$" + v;
  }

  function fmtInt(v) {
    return "$" + Math.round(v).toLocaleString("en-US");
  }

  function fmtPct(change) {
    if (change === null || change === undefined) return ["—", "flat"];
    var sign = change > 0 ? "+" : change < 0 ? "−" : "";
    var cls = change > 0 ? "up" : change < 0 ? "down" : "flat";
    return [sign + Math.abs(change).toFixed(2) + "%", cls];
  }

  function fmtAge(age) {
    if (age === null || age === undefined) return "unknown";
    if (age < 365) return age + "d";
    return (age / 365).toFixed(1) + "y";
  }

  function fmtErr(e) {
    if (e === null || e === undefined) return "—";
    return "×" + Math.exp(e).toFixed(2);
  }

  function esc(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // --- Fit table and integrity strip ----------------------------------------

  var fitBody = document.getElementById("fitBody");
  var fitSummary = document.getElementById("fitSummary");
  if (FIT && fitBody) {
    var rows = [];
    rows.push(
      "<tr><td>Size curve</td><td>log mcap = " + FIT.size_intercept.toFixed(2) +
      " + " + FIT.size_slope.toFixed(2) + " x log TVL (R2 " + FIT.size_r2.toFixed(2) +
      ", median multiple " + FIT.median_multiple.toFixed(3) + ")</td>" +
      "<td class=\"num\">" + fmtErr(FIT.size_half_a_err) + "</td>" +
      "<td class=\"num\">" + fmtErr(FIT.size_base_a_err) + "</td>" +
      "<td class=\"num\">" + fmtErr(FIT.size_half_b_err) + "</td>" +
      "<td class=\"num\">" + fmtErr(FIT.size_base_b_err) + "</td>" +
      "<td>" + (FIT.size_kept ? "Kept" : "Dropped") + "</td></tr>"
    );
    (FIT.terms || []).forEach(function (t) {
      rows.push(
        "<tr><td>" + esc(t.name) + "</td><td>" + esc(t.detail) + "</td>" +
        "<td class=\"num\">" + fmtErr(t.half_a_err) + "</td>" +
        "<td class=\"num\">" + fmtErr(t.base_a_err) + "</td>" +
        "<td class=\"num\">" + fmtErr(t.half_b_err) + "</td>" +
        "<td class=\"num\">" + fmtErr(t.base_b_err) + "</td>" +
        "<td>" + (t.kept ? "Kept" : "Dropped") + "</td></tr>"
      );
    });
    var o = FIT.odds;
    if (o) {
      rows.push(
        "<tr><td>Token odds</td><td>global rate " + (o.global_rate * 100).toFixed(1) +
        "%, " + o.cells + " cells, " + o.small_cells + " small cells shrunk to the global rate</td>" +
        "<td class=\"num\">" + o.half_a_brier.toFixed(4) + "</td>" +
        "<td class=\"num\">" + o.base_a_brier.toFixed(4) + "</td>" +
        "<td class=\"num\">" + o.half_b_brier.toFixed(4) + "</td>" +
        "<td class=\"num\">" + o.base_b_brier.toFixed(4) + "</td>" +
        "<td>" + (o.kept ? "Kept" : "Dropped") + "</td></tr>"
      );
    }
    fitBody.innerHTML = rows.join("");
    fitSummary.textContent =
      "Fitted on " + FIT.comps + " priced peers. Full model held-out error " +
      fmtErr(FIT.overall_heldout_err) + " against a flat baseline of " +
      fmtErr(FIT.overall_baseline_err) + " (median error factor; in-sample " +
      fmtErr(FIT.overall_in_sample_err) + "). Errors are median absolute log errors; odds are Brier scores. Lower beats the baseline on both halves, or the term is dropped.";
  }

  var stripBody = document.getElementById("stripBody");
  if (FIT && FIT.integrity && stripBody) {
    var g = FIT.integrity;
    var items = [
      ["Protocols in the snapshot", g.total],
      ["Record a token", g.with_token],
      ["Record no token", g.no_token],
      ["On the watchlist", g.watchlist],
      ["Early finds below the floor", g.early],
      ["Exchanges, set aside", g.cex_excluded],
      ["Versioned renames, set aside", g.versioned_excluded],
      ["Above the floor, not on the watchlist", g.above_floor_excluded],
      ["Live tokens listed separately", g.live_set_aside],
      ["Priced peers the model is fitted on", g.comps],
      ["Board rows with no 7-day reading", g.missing_change],
      ["Board rows with no start date", g.missing_age],
    ];
    stripBody.innerHTML = items.map(function (it) {
      return "<div><dt>" + esc(it[0]) + "</dt><dd>" + it[1] + "</dd></div>";
    }).join("");
  }

  // --- State and filters ----------------------------------------------------

  var rows = DATA.rows;
  var bySlug = {};
  rows.forEach(function (r) { bySlug[r.slug] = r; });

  var qEl = document.getElementById("q");
  var catEl = document.getElementById("catFilter");
  var chainEl = document.getElementById("chainFilter");
  var groupEl = document.getElementById("groupFilter");
  var sortEl = document.getElementById("sortBy");
  var detailEl = document.getElementById("detail");
  var detailNameEl = document.getElementById("detailName");
  var detailBodyEl = document.getElementById("detailBody");
  var liveSection = document.getElementById("liveSection");
  var liveBody = document.getElementById("liveBody");

  var categories = [];
  var chains = [];
  rows.forEach(function (r) {
    if (r.category && categories.indexOf(r.category) < 0) categories.push(r.category);
    (r.chains || []).forEach(function (c) {
      if (chains.indexOf(c) < 0) chains.push(c);
    });
  });
  categories.sort();
  chains.sort();
  categories.forEach(function (c) {
    var o = document.createElement("option");
    o.value = c; o.textContent = c; catEl.appendChild(o);
  });
  chains.forEach(function (c) {
    var o = document.createElement("option");
    o.value = c; o.textContent = c; chainEl.appendChild(o);
  });

  metaEl.textContent =
    "Snapshot " + DATA.asOf + " · " + DATA.totalProtocols + " protocols · " +
    DATA.watchlistCount + " on the watchlist · " + DATA.earlyCount +
    " early finds · " + rows.length + " rows ranked.";

  function visibleRows() {
    var q = qEl.value.trim().toLowerCase();
    var cat = catEl.value;
    var chain = chainEl.value;
    var group = groupEl.value;
    var list = rows.filter(function (r) {
      if (group === "watchlist" && !r.watchlist) return false;
      if (group === "early" && r.watchlist) return false;
      if (cat && r.category !== cat) return false;
      if (chain && (r.chains || []).indexOf(chain) < 0) return false;
      if (q && r.name.toLowerCase().indexOf(q) < 0 && r.slug.indexOf(q) < 0) return false;
      return true;
    });
    var sort = sortEl.value;
    list.sort(function (a, b) {
      if (sort === "tvl") return b.tvl_usd - a.tvl_usd;
      if (sort === "growth") return (b.change_7d || 0) - (a.change_7d || 0);
      if (sort === "age") return (b.age_days || 0) - (a.age_days || 0);
      if (sort === "odds") return (b.odds || 0) - (a.odds || 0);
      if (sort === "net") return (b.net_per_hour_usd || 0) - (a.net_per_hour_usd || 0);
      if (sort === "name") return a.name.localeCompare(b.name);
      return a.rank - b.rank;
    });
    return list;
  }

  function renderBoard() {
    var group = groupEl.value;
    var boardSection = document.querySelector(".board");
    if (group === "live") {
      boardSection.hidden = true;
      liveSection.hidden = false;
      renderLive();
      countEl.textContent = "";
      return;
    }
    boardSection.hidden = false;
    liveSection.hidden = true;
    var list = visibleRows();
    var html = list.map(function (r) {
      var pct = fmtPct(r.change_7d);
      var odds = r.odds === undefined ? "—" : Math.round(r.odds * 100) + "%";
      return (
        '<tr data-slug="' + esc(r.slug) + '">' +
        '<td class="num">' + r.rank + "</td>" +
        '<td><span class="name">' + esc(r.name) + "</span>" +
        '<span class="slug">' + esc(r.slug) + "</span>" +
        (r.watchlist ? '<span class="tag">WATCHLIST</span>' : "") + "</td>" +
        "<td>" + esc(r.category || "—") + "</td>" +
        "<td>" + esc((r.chains || []).slice(0, 3).join(", ")) +
        ((r.chains || []).length > 3 ? " +" + ((r.chains || []).length - 3) : "") + "</td>" +
        '<td class="num">' + fmtUsd(r.tvl_usd) + "</td>" +
        '<td class="num ' + pct[1] + '">' + pct[0] + "</td>" +
        '<td class="num">' + fmtAge(r.age_days) + "</td>" +
        '<td class="num">' + odds + "</td>" +
        '<td class="num"><strong>' + fmtInt(r.implied_value_usd) + "</strong></td>" +
        '<td><span class="verdict ' + esc((r.verdict || "Watch").toLowerCase().replace(/ /g, "-")) + '">' + esc(r.verdict || "Watch") + "</span></td>" +
        "</tr>"
      );
    }).join("");
    boardEl.innerHTML = html || '<tr><td colspan="10">No protocols match these filters.</td></tr>';
    countEl.textContent =
      list.length + " of " + rows.length + " rows shown · ranks are the model's claim, not the table's order.";
  }

  function renderLive() {
    liveBody.innerHTML = (DATA.live || []).map(function (p) {
      return (
        "<tr><td><span class=\"name\">" + esc(p.name) + "</span>" +
        '<span class="slug">' + esc(p.slug) + "</span></td>" +
        "<td>" + esc(p.category || "—") + "</td>" +
        '<td class="num">' + fmtUsd(p.tvl_usd) + "</td>" +
        '<td class="num">' + fmtUsd(p.mcap_usd) + "</td></tr>"
      );
    }).join("");
  }

  // --- Detail view ----------------------------------------------------------

  function showDetail(slug) {
    var r = bySlug[slug];
    if (!r) return;
    detailNameEl.textContent = "#" + r.rank + " · " + r.name;
    var pct = fmtPct(r.change_7d);
    var steps = (r.farm_steps || []).map(function (s) {
      return "<li>" + esc(s) + "</li>";
    }).join("");
    var odds = r.odds === undefined ? "—" : (r.odds * 100).toFixed(1) + "%";
    detailBodyEl.innerHTML =
      "<p>" + esc(r.name) + " records no token yet. It runs on " +
      esc((r.chains || []).join(", ") || "its home chain") + " with " +
      fmtUsd(r.tvl_usd) + " of TVL" +
      (r.change_7d === null ? " (no 7-day reading reported)" : " (" + pct[0] + " over 7 days)") +
      ", tracked for " + fmtAge(r.age_days) + "." +
      (r.watchlist ? " It is on the snapshot's watchlist." : " It is an early find below the watchlist floor.") +
      "</p>" +
      '<dl class="breakdown">' +
      "<div><dt>Size curve value</dt><dd>" + fmtInt(r.size_value_usd || 0) + "</dd></div>" +
      "<div><dt>Growth</dt><dd>&times;" + (r.growth_mult || 1).toFixed(3) + "</dd></div>" +
      "<div><dt>Maturity</dt><dd>&times;" + (r.maturity_mult || 1).toFixed(3) + "</dd></div>" +
      "<div><dt>Chain</dt><dd>&times;" + (r.chain_mult || 1).toFixed(3) + "</dd></div>" +
      "<div><dt>Category</dt><dd>&times;" + (r.category_mult || 1).toFixed(3) + "</dd></div>" +
      "<div><dt>Token odds</dt><dd>" + odds + "</dd></div>" +
      "<div><dt>Implied value</dt><dd>" + fmtInt(r.implied_value_usd) + "</dd></div>" +
      "<div><dt>Gas for the plan</dt><dd>" + fmtInt(r.gas_total_usd || 0) + "</dd></div>" +
      "<div><dt>Net per hour</dt><dd>" + fmtInt(r.net_per_hour_usd || 0) + "</dd></div>" +
      "<div><dt>Verdict</dt><dd>" + esc(r.verdict || "Watch") + "</dd></div>" +
      "</dl>" +
      "<h3>How to farm it</h3>" +
      '<ol class="steps">' + steps + "</ol>";
    detailEl.hidden = false;
    detailEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
    boardEl.querySelectorAll("tr").forEach(function (tr) {
      tr.classList.toggle("selected", tr.getAttribute("data-slug") === slug);
    });
  }

  function hideDetail() {
    detailEl.hidden = true;
    boardEl.querySelectorAll("tr.selected").forEach(function (tr) {
      tr.classList.remove("selected");
    });
  }

  boardEl.addEventListener("click", function (ev) {
    var tr = ev.target.closest("tr[data-slug]");
    if (tr) showDetail(tr.getAttribute("data-slug"));
  });
  document.getElementById("detailClose").addEventListener("click", hideDetail);

  [qEl, catEl, chainEl, groupEl, sortEl].forEach(function (el) {
    el.addEventListener("input", renderBoard);
    el.addEventListener("change", renderBoard);
  });

  // --- Sandbox --------------------------------------------------------------

  var sbTvl = document.getElementById("sbTvl");
  var sbChange = document.getElementById("sbChange");
  var sbAge = document.getElementById("sbAge");
  var sbChains = document.getElementById("sbChains");
  var sbCategory = document.getElementById("sbCategory");
  var sbOut = document.getElementById("sbOut");
  var sbOdds = document.getElementById("sbOdds");

  function renderSandbox() {
    var tvl = Number(sbTvl.value) || 0;
    var change = sbChange.value === "" ? null : Number(sbChange.value);
    var age = sbAge.value === "" ? null : Number(sbAge.value);
    var n = Math.max(1, Number(sbChains.value) || 1);
    var cat = sbCategory.value === "Other" ? null : sbCategory.value;
    var res = implied(tvl, change, age, n, cat);
    sbOut.textContent = fmtInt(res.implied);
    sbOdds.textContent = (res.odds * 100).toFixed(1) + "%";
  }

  [sbTvl, sbChange, sbAge, sbChains, sbCategory].forEach(function (el) {
    el.addEventListener("input", renderSandbox);
    el.addEventListener("change", renderSandbox);
  });
  renderSandbox();

  // --- Deep links: ?slug= opens a detail, ?category= filters ---------------

  var params = new URLSearchParams(window.location.search);
  var slugParam = params.get("slug");
  var catParam = params.get("category");
  if (catParam) {
    var match = Array.prototype.find.call(catEl.options, function (o) {
      return o.value.toLowerCase() === catParam.toLowerCase();
    });
    if (match) { catEl.value = match.value; groupEl.value = "all"; }
  }
  renderBoard();
  if (slugParam && bySlug[slugParam]) showDetail(slugParam);
})();
