// Token Launch Radar — dashboard behaviour.
//
// Reads window.RADAR_DATA (written by main.ts as data.js beside this
// folder) and renders the board, the detail view, the live-token list and
// the model sandbox. No network: every byte the page needs is local.
//
// The sandbox re-implements the radar-2 arithmetic with the same constants
// as lib/model.ts, so a figure typed here re-ranks exactly as the board did.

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

  // --- The model, same arithmetic as lib/model.ts -------------------------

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

  function growthMult(change) {
    var c = change === null || change === undefined ? 0 : Math.max(-50, Math.min(200, change));
    return c >= 0 ? 1 + (c / 100) * 0.8 : 1 + (c / 100) * 0.4;
  }

  function maturityMult(age) {
    if (age === null || age === undefined) return 0.95;
    if (age < 90) return 0.75 + (age / 90) * 0.15;
    if (age < 730) return 0.9 + ((age - 90) / 640) * 0.2;
    if (age < 1460) return 1.1 - ((age - 730) / 730) * 0.25;
    return 0.85;
  }

  function chainMult(n) {
    return 1 + Math.min(Math.max(n - 1, 0), 5) * 0.03;
  }

  function categoryMult(category) {
    if (category === null || category === undefined) return 1.0;
    if (TOKEN_NATIVE[category]) return 1.1;
    if (CURATOR[category]) return 1.05;
    if (BRIDGE_CHAIN[category]) return 0.9;
    return 1.0;
  }

  function implied(tvl, change, age, chains, category) {
    return Math.round(
      tvl * 0.22 * growthMult(change) * maturityMult(age) *
      chainMult(chains) * categoryMult(category),
    );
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

  function esc(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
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
        '<td class="num"><strong>' + fmtInt(r.implied_value_usd) + "</strong></td>" +
        "</tr>"
      );
    }).join("");
    boardEl.innerHTML = html || '<tr><td colspan="8">No protocols match these filters.</td></tr>';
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
    detailBodyEl.innerHTML =
      "<p>" + esc(r.name) + " records no token yet. It runs on " +
      esc((r.chains || []).join(", ") || "its home chain") + " with " +
      fmtUsd(r.tvl_usd) + " of TVL" +
      (r.change_7d === null ? " (no 7-day reading reported)" : " (" + pct[0] + " over 7 days)") +
      ", tracked for " + fmtAge(r.age_days) + "." +
      (r.watchlist ? " It is on the snapshot's watchlist." : " It is an early find below the watchlist floor.") +
      "</p>" +
      '<dl class="breakdown">' +
      "<div><dt>TVL &times; 0.22</dt><dd>" + fmtInt(r.tvl_usd * 0.22) + "</dd></div>" +
      "<div><dt>Growth</dt><dd>&times;" + r.growth_mult.toFixed(3) + "</dd></div>" +
      "<div><dt>Maturity</dt><dd>&times;" + r.maturity_mult.toFixed(3) + "</dd></div>" +
      "<div><dt>Chain</dt><dd>&times;" + r.chain_mult.toFixed(3) + "</dd></div>" +
      "<div><dt>Category</dt><dd>&times;" + r.category_mult.toFixed(2) + "</dd></div>" +
      "<div><dt>Implied value</dt><dd>" + fmtInt(r.implied_value_usd) + "</dd></div>" +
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

  function renderSandbox() {
    var tvl = Number(sbTvl.value) || 0;
    var change = sbChange.value === "" ? null : Number(sbChange.value);
    var age = sbAge.value === "" ? null : Number(sbAge.value);
    var n = Math.max(1, Number(sbChains.value) || 1);
    var cat = sbCategory.value === "Other" ? null : sbCategory.value;
    sbOut.textContent = fmtInt(implied(tvl, change, age, n, cat));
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
