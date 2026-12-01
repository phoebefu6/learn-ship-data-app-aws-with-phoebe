/* sda-live.js - the "Will it hold?" capacity bench for learn-ship-data-app-aws-with-phoebe.
   The engine is real arithmetic over stated inputs (sda-sample.js): requests per second after the
   CloudFront cache, Little's law (concurrency = arrival rate x time in system) for each Fargate
   service, tasks needed at a target utilisation, database connections demanded against the RDS for
   PostgreSQL default max_connections formula, and a monthly cost line at AWS list price. The traffic,
   task limits and pool sizes are the CONSTRUCTED Ironbark Freight example. materials/sda_reference.py
   reproduces every number in canon() and materials/compare-ladder.py checks the two by value. */
(function () {
  "use strict";
  var D = window.SDA_DATA, M = D.meta, PR = M.price, T = D.traffic;

  /* ---------- addresses (session 2) ---------- */
  function ip2int(ip) { var p = String(ip).split("."); return (+p[0]) * 16777216 + (+p[1]) * 65536 + (+p[2]) * 256 + (+p[3]); }
  function validIp(ip) { var p = String(ip).trim().split("."); return p.length === 4 && p.every(function (x) { return /^\d{1,3}$/.test(x) && +x <= 255; }); }
  function parseCidr(c) {
    var s = String(c).trim().split("/");
    if (s.length !== 2 || !validIp(s[0]) || !/^\d{1,2}$/.test(s[1]) || +s[1] > 32) return null;
    var len = +s[1], size = Math.pow(2, 32 - len), raw = ip2int(s[0]);
    return { base: raw - (raw % size), len: len, size: size, aligned: raw % size === 0 };
  }
  function inCidr(ip, c) { var k = parseCidr(c); if (!k) return false; var n = ip2int(ip); return n >= k.base && n < k.base + k.size; }

  /* AWS WAF web ACL: rules in priority order, first terminating match wins, else the default action.
     An IP set accepts any IPv4 CIDR except /0. */
  function wafEval(acl, ip) {
    var rules = acl.rules.slice().sort(function (a, b) { return a.priority - b.priority; });
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      for (var j = 0; j < r.cidrs.length; j++) if (inCidr(ip, r.cidrs[j])) return { action: r.action, by: r.name, cidr: r.cidrs[j] };
    }
    return { action: acl.defaultAction, by: "default action", cidr: "" };
  }
  function ipSetProblems(cidrs) {
    var out = [];
    cidrs.forEach(function (c) {
      var k = parseCidr(c);
      if (!k) out.push(c + ": not a CIDR block");
      else if (k.len === 0) out.push(c + ": AWS WAF accepts every range except /0");
      else if (!k.aligned) out.push(c + ": host bits are set; it covers the /" + k.len + " block that contains it");
    });
    return out;
  }
  function ipCount(cidrs) { return cidrs.reduce(function (a, c) { var k = parseCidr(c); return a + (k ? k.size : 0); }, 0); }

  /* ---------- ALB listener rules (session 3) ---------- */
  function glob(pat, s) { /* * any run, ? one char; case-sensitive */
    var p = 0, i = 0, star = -1, mark = 0;
    while (i < s.length) {
      if (p < pat.length && (pat.charAt(p) === "?" || pat.charAt(p) === s.charAt(i))) { p++; i++; }
      else if (p < pat.length && pat.charAt(p) === "*") { star = p; mark = i; p++; }
      else if (star !== -1) { p = star + 1; mark++; i = mark; }
      else return false;
    }
    while (p < pat.length && pat.charAt(p) === "*") p++;
    return p === pat.length;
  }
  function albRoute(alb, path, hasHeader) {
    var rules = alb.rules.slice().sort(function (a, b) { return a.priority - b.priority; });
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      var hOk = !r.header || hasHeader, pOk = !r.path || glob(r.path, path);
      if (hOk && pOk) return { action: r.action, by: "rule " + r.priority };
    }
    return { action: alb["default"], by: "default rule" };
  }

  /* ---------- Fargate sizes, Little's law, deployments (sessions 4 and 6) ---------- */
  function fargateValid(cpu, mem) { var a = M.fargateSizes[String(cpu)]; return !!a && a.indexOf(+mem) !== -1; }
  function taskHour(cpu, mem) { return (cpu / 1024) * PR.fargateVcpuHour + (mem / 1024) * PR.fargateGbHour; }
  function tasksFor(L, svc) { return Math.max(svc.min, Math.ceil(L / (svc.limit * svc.target) - 1e-9)); }
  function deploy(desired, minPct, maxPct) {
    var lo = Math.ceil(desired * minPct / 100 - 1e-9), hi = Math.floor(desired * maxPct / 100 + 1e-9);
    var canStart = hi > desired, canStop = lo < desired;
    return { minHealthy: lo, maxTasks: hi, startFirst: canStart ? hi - desired : 0, stopFirst: canStop ? desired - lo : 0, stuck: !canStart && !canStop };
  }
  function breaker(desired, pct) { return Math.min(200, Math.max(3, Math.ceil(desired * pct / 100 - 1e-9))); }

  /* ---------- RDS for PostgreSQL default max_connections (session 5) ---------- */
  function maxConn(cls) { var c = M.dbClasses[cls]; return Math.min(Math.floor(c.gib * 1073741824 / M.maxConnDivisor), M.maxConnCap); }

  /* ---------- the bench ---------- */
  function rung(id) { for (var i = 0; i < D.rungs.length; i++) if (D.rungs[i].id === id) return D.rungs[i]; return null; }

  function evaluate(cfg, fault) {
    var lam = T.users * T.rpm / 60, lamS = lam * T.staticShare, lamA = lam - lamS;
    var originS = lamS * (1 - cfg.hit), originRps = originS + lamA;
    var layers = [], tasks = {}, appTasks;
    function L(rate, w) { return fault === "nolittle" ? rate : rate * w; }
    layers.push({ id: "edge", name: "CloudFront and WAF", ok: true, demand: lam, note: "scales on its own; billed per request" });
    layers.push({ id: "alb", name: "Application Load Balancer", ok: true, demand: originRps, note: "scales on its own; billed per LCU" });
    if (cfg.layout === "mono") {
      var m = cfg.mono, Lm = L(originS, T.wStatic) + L(lamA, T.wApi), capM = m.fixed * m.limit;
      tasks.mono = m.fixed; appTasks = m.fixed;
      layers.push({ id: "app", name: "One app task", ok: Lm <= capM, demand: Lm, capacity: capM, headroom: 1 - Lm / capM, limit: m.limit, need: Math.ceil(Lm / m.limit - 1e-9), ceiling: m.fixed });
    } else {
      var w = cfg.web, a = cfg.api;
      var Lw = L(originS, T.wStatic), needW = tasksFor(Lw, w), runW = Math.min(needW, w.max);
      var La = L(lamA, T.wApi), needA = tasksFor(La, a), runA = Math.min(needA, a.max);
      tasks.web = runW; tasks.api = runA; appTasks = runA;
      layers.push({ id: "web", name: "web service tasks", ok: needW <= w.max, demand: Lw, capacity: runW * w.limit, headroom: 1 - Lw / (runW * w.limit), limit: w.limit, need: needW, ceiling: w.max });
      layers.push({ id: "api", name: "api service tasks", ok: needA <= a.max, demand: La, capacity: runA * a.limit, headroom: 1 - La / (runA * a.limit), limit: a.limit, need: needA, ceiling: a.max });
    }
    var deployTasks = fault === "nodeploy" ? appTasks : Math.floor(appTasks * cfg.maxPercent / 100 + 1e-9);
    var clientConns = deployTasks * cfg.pool;
    var dbDemand = cfg.proxy ? Math.ceil(lamA * T.tDb - 1e-9) + T.adminConns : clientConns + T.adminConns;
    var dbAvail = maxConn(cfg.db) - M.superuserReserved;
    layers.push({ id: "db", name: "Database connections", ok: dbDemand <= dbAvail, demand: dbDemand, capacity: dbAvail, headroom: 1 - dbDemand / dbAvail, clientConns: clientConns, deployTasks: deployTasks });
    var first = null;
    for (var i = 0; i < layers.length; i++) if (!layers[i].ok) { first = layers[i]; break; }

    /* monthly cost at list price */
    var mreq = T.monthlyRequests, sReq = mreq * T.staticShare, aReq = mreq - sReq;
    var gbS = sReq * T.kbStatic / 1e6, gbA = aReq * T.kbApi / 1e6, gbOut = gbS + gbA, originGb = gbS * (1 - cfg.hit) + gbA;
    var c = {};
    c.cloudfront = (mreq / 1e6) * PR.cfPerMillionHttps + gbOut * PR.cfGb;
    c.waf = PR.wafAclMonth + D.waf.rules.length * PR.wafRuleMonth + (mreq / 1e6) * PR.wafPerMillion;
    c.alb = M.hours * PR.albHour + originGb * PR.lcuHour;
    if (cfg.layout === "mono") c.fargate = cfg.mono.fixed * M.hours * taskHour(cfg.mono.cpu, cfg.mono.mem);
    else c.fargate = [[cfg.web, tasks.web], [cfg.api, tasks.api]].reduce(function (acc, p) {
      var r = taskHour(p[0].cpu, p[0].mem); return acc + p[0].min * M.hours * r + (p[1] - p[0].min) * T.peakHours * r;
    }, 0);
    c.rds = M.hours * M.dbClasses[cfg.db].hour;
    c.proxy = cfg.proxy ? M.hours * M.dbClasses[cfg.db].vcpu * PR.rdsProxyVcpuHour : 0;
    c.total = c.cloudfront + c.waf + c.alb + c.fargate + c.rds + c.proxy;
    return { lam: lam, lamStatic: lamS, lamApi: lamA, originRps: originRps, layers: layers, first: first ? first.id : null, firstName: first ? first.name : null, tasks: tasks, db: { demand: dbDemand, avail: dbAvail, max: maxConn(cfg.db), clientConns: clientConns, deployTasks: deployTasks }, gb: { out: gbOut, origin: originGb }, cost: c };
  }
  function run(id, fault) { return evaluate(rung(id).cfg, fault); }

  function r6(x) { return Math.round(x * 1e6) / 1e6; }
  function canon() {
    var c = { rungs: {}, exercises: {} };
    D.rungs.forEach(function (rg) {
      var s = run(rg.id), lay = {};
      s.layers.forEach(function (l) { lay[l.id] = { ok: l.ok, demand: r6(l.demand), capacity: l.capacity === undefined ? null : r6(l.capacity), headroom: l.headroom === undefined ? null : r6(l.headroom) }; });
      var cost = {}; Object.keys(s.cost).sort().forEach(function (k) { cost[k] = r6(s.cost[k]); });
      c.rungs[rg.id] = { first: s.first, originRps: r6(s.originRps), tasks: s.tasks, db: s.db, layers: lay, cost: cost };
    });
    c.breakFactor = r6(run("nocache").originRps / run("proxy").originRps);
    c.exercises.waf = D.waf.probes.map(function (p) { var r = wafEval(D.waf, p[1]); return [p[1], r.action, r.by]; });
    c.exercises.wafWide = wafEval({ defaultAction: "Block", rules: [{ name: "typo", priority: 0, action: "Allow", cidrs: ["198.0.0.0/8"] }] }, "198.51.100.200").action;
    c.exercises.ipCount = ipCount(D.waf.rules[0].cidrs);
    c.exercises.alb = D.alb.probes.map(function (p) { var r = albRoute(D.alb, p[1], p[2]); return [p[1], p[2], r.action, r.by]; });
    c.exercises.maxConn = {}; Object.keys(M.dbClasses).sort().forEach(function (k) { c.exercises.maxConn[k] = maxConn(k); });
    c.exercises.fargate = [[256, 512], [256, 4096], [1024, 2048], [1024, 9216], [2048, 4096], [512, 5120]].map(function (p) { return [p[0], p[1], fargateValid(p[0], p[1])]; });
    c.exercises.deploy = [[8, 100, 200], [8, 50, 100], [8, 100, 100], [2, 50, 200], [1, 100, 200]].map(function (p) { var d = deploy(p[0], p[1], p[2]); return [p[0], p[1], p[2], d.minHealthy, d.maxTasks, d.stuck]; });
    c.exercises.breaker = [1, 8, 25, 400].map(function (n) { return [n, breaker(n, 50)]; });
    return c;
  }

  /* selfTest checks PROPERTIES (not stored numbers): it must fail on a planted fault. */
  function selfTest(fault) {
    var fails = [];
    D.rungs.forEach(function (rg) {
      var s = run(rg.id, fault);
      s.layers.forEach(function (l) {
        if (l.id === "api" && Math.abs(l.demand - s.lamApi * T.wApi) > 1e-9) fails.push(rg.id + ": api concurrency is not rate x time in system");
        if (l.id === "db" && !rg.cfg.proxy && l.deployTasks < Math.ceil((s.tasks.api || s.tasks.mono) * rg.cfg.maxPercent / 100 - 1e-9)) fails.push(rg.id + ": connection budget ignores the deploy surge");
      });
    });
    if (run("one", fault).first !== "app") fails.push("one: the single task should break first");
    if (run("split", fault).first !== "db") fails.push("split: database connections should break first");
    if (run("pool", fault).first !== null) fails.push("pool: every layer should hold");
    if (run("safe", fault).first !== "db") fails.push("safe: the anti-lever should break the database first");
    if (run("nocache", fault).first !== "web") fails.push("nocache: web tasks should break first");
    return { pass: fails.length === 0, fails: fails };
  }

  var ENGINE = { ip2int: ip2int, parseCidr: parseCidr, inCidr: inCidr, wafEval: wafEval, ipSetProblems: ipSetProblems, ipCount: ipCount, glob: glob, albRoute: albRoute, fargateValid: fargateValid, taskHour: taskHour, deploy: deploy, breaker: breaker, maxConn: maxConn, evaluate: evaluate, run: run, rung: rung, canon: canon, selfTest: selfTest };
  window.SDA_ENGINE = ENGINE;

  /* ---------- widgets ---------- */
  if (typeof document === "undefined" || !document.createElement) return;
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function usd(x) { return "$" + (Math.round(x * 100) / 100).toFixed(2); }
  function num(n, d) { return Number(n).toLocaleString("en-GB", { maximumFractionDigits: d === undefined ? 1 : d }); }
  function pct(x) { return Math.round(x * 100) + "%"; }
  var CASE = M.case;
  function rail(root, extra) { root.appendChild(el("p", "sda-rail", CASE + ". The traffic, task limits and pool sizes are invented; the arithmetic is computed live in your browser. " + extra)); }

  var WHY = {
    one: "Where Ironbark started: one task of 2 vCPU and 4 GB serves the React files and the API, behind CloudFront with caching turned off. At Monday 9am every request reaches that task. Little's law says how many are inside it at once, and it is far more than the task can hold.",
    cache: "One change: CloudFront caches the static files (a 98 percent hit ratio on them). The origin now sees a fraction of the static traffic, and the single task still falls over, because the API calls were never cacheable and they are the heavy part.",
    split: "The app splits into a small web service and an api service of 1 vCPU tasks, with target tracking at 70 percent and a floor of two tasks across two zones. Compute now holds. The database does not: each api task opens a pool of 25 connections, and during a rolling deploy at maximumPercent 200 the task count doubles.",
    pool: "The pool shrinks to 4 connections per task, because each API request holds a connection for only 50 of its 600 milliseconds. Every layer holds at the Monday peak, with headroom left on each.",
    proxy: "RDS Proxy sits between the tasks and the database and lends a database connection only while a query runs. Tasks can open as many client connections as they like; the database sees about as many as are busy at once. It costs a line on the bill, and it is the rung that survives the trap below.",
    safe: "The obvious fix that backfires: a nervous engineer raises the pool to 30 per task \"to be safe\". Nothing else changes. During the next deploy the database is asked for more connections than its default allows, and it is the first layer to break.",
    nocache: "Starting from rung 5, a cache policy change leaves the static files uncached on a Monday morning (hit ratio 0). Every static request now travels to the web service, which was capped at two tasks because it only ever saw cached traffic."
  };

  function layerRows(s) {
    var t = el("table", "clean sda-table"), hr = el("tr");
    ["Layer, in request order", "In flight or asked for", "Room for", "Headroom", "Verdict"].forEach(function (h) { hr.appendChild(el("th", null, h)); });
    t.appendChild(hr);
    s.layers.forEach(function (l) {
      var tr = el("tr");
      tr.appendChild(el("td", "sda-q", l.name));
      if (l.id === "edge" || l.id === "alb") {
        tr.appendChild(el("td", "sda-num", num(l.demand) + " req/s"));
        tr.appendChild(el("td", "sda-id", "not a fixed limit"));
        tr.appendChild(el("td", "sda-id", "not modelled"));
        tr.appendChild(el("td", "sda-verdict sda-good", "holds"));
      } else if (l.id === "db") {
        tr.appendChild(el("td", "sda-num", num(l.demand, 0) + " connections"));
        tr.appendChild(el("td", "sda-num", num(l.capacity, 0)));
        tr.appendChild(el("td", "sda-num" + (l.ok ? "" : " sda-bad"), pct(l.headroom)));
        tr.appendChild(el("td", "sda-verdict " + (l.ok ? "sda-good" : "sda-bad"), l.ok ? "holds" : "breaks"));
      } else {
        tr.appendChild(el("td", "sda-num", num(l.demand) + " requests"));
        var nt = Math.round(l.capacity / l.limit); tr.appendChild(el("td", "sda-num", num(l.capacity, 0) + " in " + nt + " task" + (nt === 1 ? "" : "s")));
        tr.appendChild(el("td", "sda-num" + (l.headroom < 0 ? " sda-bad" : ""), pct(l.headroom)));
        tr.appendChild(el("td", "sda-verdict " + (l.ok ? "sda-good" : "sda-bad"), l.ok ? "holds" : "breaks: needs " + l.need + ", ceiling " + l.ceiling));
      }
      t.appendChild(tr);
    });
    return t;
  }
  function costLine(c) {
    return "CloudFront " + usd(c.cloudfront) + " · WAF " + usd(c.waf) + " · ALB " + usd(c.alb) + " · Fargate " + usd(c.fargate) + " · RDS instance " + usd(c.rds) + (c.proxy ? " · RDS Proxy " + usd(c.proxy) : "");
  }

  function mountFull(root) {
    var state = { rung: root.getAttribute("data-rung") || "one" };
    root.innerHTML = "";
    root.appendChild(el("h4", "sda-head", "Will it hold? · Ironbark Depot Board at Monday 9am (constructed)"));
    rail(root, "Peak: " + num(T.users, 0) + " staff, " + T.rpm + " requests each a minute, " + pct(T.staticShare) + " of them static files. Costs are modelled from list price: " + M.regionName + ", read " + M.priceRead + ", " + M.hours + " hours a month, " + num(T.monthlyRequests / 1e6, 0) + " million requests a month.");
    var presets = el("div", "sda-presets");
    D.rungs.forEach(function (rg) {
      var trap = rg.id === "safe" || rg.id === "nocache";
      var b = el("button", "sda-preset" + (trap ? " sda-trap" : ""), rg.label);
      b.type = "button"; b.setAttribute("data-rung", rg.id);
      b.addEventListener("click", function () { api.setRung(rg.id); });
      presets.appendChild(b);
    });
    var sb = el("button", "sda-preset", "Monday-peak scorecard"); sb.type = "button"; sb.setAttribute("data-rung", "scorecard");
    sb.addEventListener("click", function () { api.setRung("scorecard"); });
    presets.appendChild(sb);
    root.appendChild(presets);
    root.appendChild(el("p", "sda-note", "Rungs 1 to 5 climb the ladder. The dashed buttons are the trap (from rung 4) and the break (from rung 5). The table walks the layers in the order a request meets them and names the first one that breaks."));
    var headline = el("div", "sda-headline"), why = el("p", "sda-why"), tw = el("div", "sda-tablewrap"), foot = el("p", "sda-foot");
    root.appendChild(headline); root.appendChild(why); root.appendChild(tw); root.appendChild(foot);

    function scorecard() {
      headline.innerHTML = "";
      headline.appendChild(el("div", "sda-big", "Every rung at the Monday peak, side by side"));
      why.textContent = "No single column picks the design. Rung 1 is the cheapest and does not survive 9am. Rung 5 survives the trap that breaks rung 4, and costs more for it. The cost column is modelled from list price; your traffic will move it.";
      tw.innerHTML = "";
      var t = el("table", "clean sda-table"), hr = el("tr");
      ["Design", "First layer to break", "Origin req/s", "api headroom", "DB connections (of room)", "Modelled cost a month"].forEach(function (h) { hr.appendChild(el("th", null, h)); });
      t.appendChild(hr);
      D.rungs.forEach(function (rg) {
        var s = run(rg.id), tr = el("tr"), apiL = s.layers.filter(function (l) { return l.id === "api" || l.id === "app"; })[0], dbL = s.layers[s.layers.length - 1];
        tr.appendChild(el("td", "sda-q", rg.label));
        tr.appendChild(el("td", s.first ? "sda-bad" : "sda-good", s.first ? s.firstName : "none: all hold"));
        tr.appendChild(el("td", "sda-num", num(s.originRps)));
        tr.appendChild(el("td", "sda-num" + (apiL.headroom < 0 ? " sda-bad" : ""), pct(apiL.headroom)));
        tr.appendChild(el("td", "sda-num" + (dbL.ok ? "" : " sda-bad"), dbL.demand + " of " + dbL.capacity));
        tr.appendChild(el("td", "sda-num", usd(s.cost.total)));
        t.appendChild(tr);
      });
      tw.appendChild(t);
    }
    function render() {
      [].forEach.call(presets.children, function (b) { b.classList.toggle("is-on", b.getAttribute("data-rung") === state.rung); });
      if (state.rung === "scorecard") { scorecard(); footer(); return; }
      var s = run(state.rung), cfg = rung(state.rung).cfg;
      headline.innerHTML = "";
      var big = el("div", "sda-big");
      big.appendChild(el("b", null, s.first ? "Breaks first: " + s.firstName : "Holds at every layer"));
      big.appendChild(el("span", null, " · modelled cost " + usd(s.cost.total) + " a month"));
      headline.appendChild(big);
      var two = el("div", "sda-two");
      function stat(txt, bad) { two.appendChild(el("span", "sda-stat" + (bad ? " is-bad" : ""), txt)); }
      stat(num(s.lam) + " req/s from browsers", false);
      stat(num(s.originRps) + " req/s reach the origin", cfg.hit === 0);
      if (s.tasks.mono) stat("1 task, fixed", s.first === "app");
      else { stat("web " + s.tasks.web + " tasks", s.first === "web"); stat("api " + s.tasks.api + " tasks", s.first === "api"); }
      stat("pool " + cfg.pool + " per task" + (cfg.proxy ? ", through RDS Proxy" : ""), s.first === "db");
      stat(cfg.db + ": max_connections " + s.db.max, false);
      headline.appendChild(two);
      var dbl = s.layers[s.layers.length - 1];
      headline.appendChild(el("p", "sda-cost", "Database budget: " + (cfg.proxy ? "RDS Proxy keeps about " + (dbl.demand - T.adminConns) + " connections busy (" + num(s.lamApi) + " API req/s x " + T.tDb + " s each, rounded up) + " + T.adminConns + " for admin; the tasks hold " + dbl.clientConns + " client connections to the proxy." : dbl.deployTasks + " api tasks during a rolling deploy (" + cfg.maxPercent + "% of " + (s.tasks.api || s.tasks.mono) + ") x pool " + cfg.pool + " + " + T.adminConns + " for admin = " + dbl.demand + ".") + " Room: " + s.db.max + " (the formula's upper bound for " + cfg.db + ") minus " + M.superuserReserved + " superuser slots = " + dbl.capacity + "."));
      headline.appendChild(el("p", "sda-cost", "Cost line (modelled from list price): " + costLine(s.cost) + ". Not modelled: storage, backups, Secrets Manager, NAT or endpoints, logs, data between zones."));
      if (state.rung === "nocache") headline.appendChild(el("p", "sda-alert", "Origin load jumped " + num(s.originRps / run("proxy").originRps, 1) + "x (" + num(run("proxy").originRps) + " to " + num(s.originRps) + " req/s). The web service needs " + s.layers[2].need + " tasks and its ceiling is " + s.layers[2].ceiling + "."));
      if (state.rung === "safe") headline.appendChild(el("p", "sda-alert", "The database is asked for " + dbl.demand + " connections and has room for " + dbl.capacity + ". Same traffic, same tasks: only the pool changed. Rung 5's proxy would hold the same pool."));
      why.textContent = WHY[state.rung];
      tw.innerHTML = "";
      tw.appendChild(layerRows(s));
      footer();
    }
    function footer() {
      var st = selfTest(null), planted = selfTest("nolittle");
      foot.textContent = "Prices used: Fargate $" + PR.fargateVcpuHour + " per vCPU-hour and $" + PR.fargateGbHour + " per GB-hour; ALB $" + PR.albHour + " an hour and $" + PR.lcuHour + " per LCU-hour; RDS Proxy $" + PR.rdsProxyVcpuHour + " per vCPU-hour; CloudFront $" + PR.cfGb + " a GB and $0.01 per 10,000 HTTPS requests; WAF $" + PR.wafAclMonth + " a web ACL, $" + PR.wafRuleMonth + " a rule, $" + PR.wafPerMillion + " a million requests. Engine self-test: " + (st.pass ? "pass" : "FAIL") + "; planted fault (Little's law removed) detected: " + (planted.pass ? "no" : "yes") + ".";
    }
    var api = { setRung: function (id) { state.rung = id; render(); }, run: run, canon: canon };
    render();
    return api;
  }

  function mountAllow(root) {
    root.innerHTML = "";
    root.appendChild(el("h4", "sda-head", "Which office addresses does the allow-list let in? (constructed)"));
    rail(root, "The CIDR arithmetic and the rule order are computed for real. Addresses are documentation ranges. A real web ACL for CloudFront lives in us-east-1 and AWS WAF evaluates it; this is a teaching evaluator.");
    var ta = el("textarea", "sda-input sda-code"); ta.rows = 4; ta.spellcheck = false; ta.setAttribute("aria-label", "IP set: one CIDR block per line");
    ta.value = (root.getAttribute("data-cidrs") || D.waf.rules[0].cidrs.join("\n")).split("|").join("\n");
    var sel = el("select", "sda-select"); sel.setAttribute("aria-label", "Default action");
    ["Block", "Allow"].forEach(function (o) { var e = el("option", null, "Default action: " + o); e.value = o; sel.appendChild(e); });
    root.appendChild(ta); root.appendChild(sel);
    var out = el("div", "sda-tryout"); root.appendChild(out);
    function render() {
      var cidrs = ta.value.split(/\n|,/).map(function (x) { return x.trim(); }).filter(Boolean);
      var acl = { defaultAction: sel.value, rules: [{ name: "ironbark-offices", priority: 0, action: "Allow", cidrs: cidrs }] };
      out.innerHTML = "";
      var probs = ipSetProblems(cidrs);
      var n = 0, ul = el("ul", "sda-list");
      D.waf.probes.forEach(function (p) { var r = wafEval(acl, p[1]); if (r.action === "Allow") n++; ul.appendChild(el("li", r.action === "Allow" ? "sda-in" : "", r.action + ": " + p[0] + " · " + p[1] + " · decided by " + (r.cidr ? r.by + " (" + r.cidr + ")" : r.by))); });
      out.appendChild(el("p", "sda-fired", n + " of " + D.waf.probes.length + " test addresses get in · the IP set covers " + num(ipCount(cidrs), 0) + " addresses"));
      out.appendChild(ul);
      probs.forEach(function (p) { out.appendChild(el("p", "sda-note", p)); });
      if (sel.value === "Allow") out.appendChild(el("p", "sda-note", "With Allow as the default and only Allow rules, the IP set changes nothing: every address gets in. An allow-list needs Block as the default."));
    }
    ta.addEventListener("input", render); sel.addEventListener("change", render); render();
    return { set: function (text, def) { ta.value = text; if (def) sel.value = def; render(); } };
  }

  function mountRules(root) {
    root.innerHTML = "";
    root.appendChild(el("h4", "sda-head", "Route five requests through Ironbark's HTTPS listener (constructed)"));
    rail(root, "Rules are evaluated lowest priority number first; the default rule is last. Path patterns are case-sensitive; header names and values are not. The header value here is a placeholder: a real one is a secret.");
    var t = el("table", "clean sda-table"), hr = el("tr");
    ["Priority", "Conditions", "Action"].forEach(function (h) { hr.appendChild(el("th", null, h)); });
    t.appendChild(hr);
    D.alb.rules.forEach(function (r) { var tr = el("tr"); tr.appendChild(el("td", "sda-num", String(r.priority))); tr.appendChild(el("td", "sda-id", "header " + r.header[0] + " = " + r.header[1] + (r.path ? " AND path " + r.path : ""))); tr.appendChild(el("td", "sda-id", r.action)); t.appendChild(tr); });
    var dr = el("tr"); dr.appendChild(el("td", "sda-num", "default")); dr.appendChild(el("td", "sda-id", "none")); dr.appendChild(el("td", "sda-id", D.alb["default"] + " (Access denied)")); t.appendChild(dr);
    var wrap = el("div", "sda-tablewrap"); wrap.appendChild(t); root.appendChild(wrap);
    var inp = el("input", "sda-input"); inp.type = "text"; inp.value = root.getAttribute("data-path") || "/api/board/today"; inp.setAttribute("aria-label", "Request path");
    var sel = el("select", "sda-select"); sel.setAttribute("aria-label", "Where the request comes from");
    [["cf", "Through CloudFront (header added)"], ["direct", "Straight to the ALB (no header)"]].forEach(function (o) { var e = el("option", null, o[1]); e.value = o[0]; sel.appendChild(e); });
    root.appendChild(inp); root.appendChild(sel);
    var out = el("div", "sda-tryout"); root.appendChild(out);
    function render() {
      out.innerHTML = "";
      var r = albRoute(D.alb, inp.value, sel.value === "cf");
      out.appendChild(el("p", "sda-fired", inp.value + " → " + r.action + " (" + r.by + ")"));
      var ul = el("ul", "sda-list");
      D.alb.probes.forEach(function (p) { var q = albRoute(D.alb, p[1], p[2]); ul.appendChild(el("li", null, p[0] + " → " + q.action + " (" + q.by + ")")); });
      out.appendChild(ul);
    }
    inp.addEventListener("input", render); sel.addEventListener("change", render); render();
    return { set: function (path, via) { inp.value = path; sel.value = via; render(); } };
  }

  function mountSize(root) {
    root.innerHTML = "";
    root.appendChild(el("h4", "sda-head", "Size Ironbark's api service with Little's law (constructed)"));
    rail(root, "The CPU and memory pairs are the documented Fargate Linux sizes. The per-task limit is a constructed load-test number: how many requests one task holds in flight before its latency climbs.");
    var f = el("div", "sda-grid");
    function field(label, val, step) { var w = el("label", "sda-field"); w.appendChild(el("span", null, label)); var i = el("input", "sda-input"); i.type = "number"; i.step = step || "any"; i.value = val; w.appendChild(i); f.appendChild(w); return i; }
    var rps = field("API requests per second", root.getAttribute("data-rps") || "66.667"), w = field("Time in system (seconds)", "0.6"), lim = field("Per-task limit (in flight)", "8", "1"), tgt = field("Target utilisation (0 to 1)", "0.7"), cpu = field("Task CPU units", "1024", "256"), mem = field("Task memory (MiB)", "2048", "512");
    root.appendChild(f);
    var out = el("div", "sda-tryout"); root.appendChild(out);
    function render() {
      out.innerHTML = "";
      var L = (+rps.value) * (+w.value), per = (+lim.value) * (+tgt.value), n = per > 0 ? Math.max(2, Math.ceil(L / per - 1e-9)) : 0, ok = fargateValid(+cpu.value, +mem.value);
      out.appendChild(el("p", "sda-fired", "In flight at once: " + num(L, 2) + " · tasks needed: " + n + (ok ? "" : " · this CPU and memory pair is not a valid Fargate size")));
      var ul = el("ul", "sda-list");
      ul.appendChild(el("li", null, "Little's law: " + num(+rps.value, 3) + " req/s x " + w.value + " s = " + num(L, 2) + " requests inside the service on average"));
      ul.appendChild(el("li", null, "Each task should carry at most " + lim.value + " x " + tgt.value + " = " + num(per, 2) + " (the target leaves room for a spike); floor of 2 tasks, one per zone"));
      ul.appendChild(el("li", null, ok ? "Fargate size " + cpu.value + " CPU units with " + mem.value + " MiB is valid: " + num(n * taskHour(+cpu.value, +mem.value), 4) + " dollars an hour for " + n + " tasks at list price" : "Valid memory for " + cpu.value + " CPU units: " + ((M.fargateSizes[String(+cpu.value)] || []).join(", ") || "none: CPU must be 256, 512, 1024, 2048, 4096, 8192 or 16384")));
      out.appendChild(ul);
    }
    [rps, w, lim, tgt, cpu, mem].forEach(function (i) { i.addEventListener("input", render); }); render();
    return { set: function (o) { if (o.rps !== undefined) rps.value = o.rps; if (o.cpu !== undefined) cpu.value = o.cpu; if (o.mem !== undefined) mem.value = o.mem; if (o.lim !== undefined) lim.value = o.lim; render(); } };
  }

  function mountBudget(root) {
    root.innerHTML = "";
    root.appendChild(el("h4", "sda-head", "Ironbark's connection budget (constructed)"));
    rail(root, "max_connections uses the documented default LEAST({DBInstanceClassMemory/9531392}, 5000) with the class's nominal memory, so it is an upper bound: the real DBInstanceClassMemory is smaller. Check the real value with SHOW max_connections.");
    var f = el("div", "sda-grid");
    var cls = el("select", "sda-select"); cls.setAttribute("aria-label", "DB instance class");
    Object.keys(M.dbClasses).forEach(function (k) { var o = el("option", null, k + " (" + M.dbClasses[k].gib + " GiB)"); o.value = k; if (k === "db.t4g.small") o.selected = true; cls.appendChild(o); });
    f.appendChild(cls);
    function field(label, val) { var w = el("label", "sda-field"); w.appendChild(el("span", null, label)); var i = el("input", "sda-input"); i.type = "number"; i.step = "1"; i.value = val; w.appendChild(i); f.appendChild(w); return i; }
    var tasks = field("api tasks at peak", "8"), maxp = field("maximumPercent during a deploy", "200"), pool = field("Pool size per task", root.getAttribute("data-pool") || "25"), admin = field("Admin and monitoring connections", "5");
    root.appendChild(f);
    var out = el("div", "sda-tryout"); root.appendChild(out);
    function render() {
      out.innerHTML = "";
      var mc = maxConn(cls.value), room = mc - M.superuserReserved, dt = Math.floor((+tasks.value) * (+maxp.value) / 100 + 1e-9), want = dt * (+pool.value) + (+admin.value), ok = want <= room;
      out.appendChild(el("p", "sda-fired", want + " connections asked for, room for " + room + ": " + (ok ? "holds, " + pct(1 - want / room) + " headroom" : "breaks, " + (want - room) + " over")));
      var ul = el("ul", "sda-list");
      ul.appendChild(el("li", null, cls.value + ": " + M.dbClasses[cls.value].gib + " GiB x 1,073,741,824 / 9,531,392 = " + mc + " (at most), minus " + M.superuserReserved + " superuser slots = " + room));
      ul.appendChild(el("li", null, "During a rolling deploy at " + maxp.value + "%: " + tasks.value + " tasks become " + dt + "; " + dt + " x pool " + pool.value + " + " + admin.value + " admin = " + want));
      out.appendChild(ul);
    }
    [cls, tasks, maxp, pool, admin].forEach(function (i) { i.addEventListener("input", render); i.addEventListener("change", render); }); render();
    return { set: function (o) { if (o.cls) cls.value = o.cls; if (o.pool !== undefined) pool.value = o.pool; if (o.tasks !== undefined) tasks.value = o.tasks; render(); } };
  }

  function mountDeploy(root) {
    root.innerHTML = "";
    root.appendChild(el("h4", "sda-head", "What a rolling deploy is allowed to do (constructed)"));
    rail(root, "The bounds follow the documented rounding: minimumHealthyPercent rounds up, maximumPercent rounds down. The circuit breaker threshold is the default BOUNDED_PERCENT 50: half the desired count, at least 3, at most 200.");
    var f = el("div", "sda-grid");
    function field(label, val) { var w = el("label", "sda-field"); w.appendChild(el("span", null, label)); var i = el("input", "sda-input"); i.type = "number"; i.step = "1"; i.value = val; w.appendChild(i); f.appendChild(w); return i; }
    var des = field("desiredCount", "8"), lo = field("minimumHealthyPercent", "100"), hi = field("maximumPercent", "200");
    root.appendChild(f);
    var out = el("div", "sda-tryout"); root.appendChild(out);
    function render() {
      out.innerHTML = "";
      var d = deploy(+des.value, +lo.value, +hi.value);
      out.appendChild(el("p", "sda-fired", d.stuck ? "Stuck: the scheduler can neither start nor stop a task" : "Between " + d.minHealthy + " and " + d.maxTasks + " tasks during the deploy"));
      var ul = el("ul", "sda-list");
      ul.appendChild(el("li", null, "At least " + d.minHealthy + " healthy tasks (" + des.value + " x " + lo.value + "%, rounded up)"));
      ul.appendChild(el("li", null, "At most " + d.maxTasks + " tasks running, starting or stopping (" + des.value + " x " + hi.value + "%, rounded down)"));
      ul.appendChild(el("li", null, d.startFirst ? "It can start " + d.startFirst + " new tasks before stopping any old ones" : d.stopFirst ? "It must stop " + d.stopFirst + " old tasks before starting new ones" : "No room either way"));
      ul.appendChild(el("li", null, "Circuit breaker: after " + breaker(+des.value, 50) + " failed task launches in a row, the deploy is marked FAILED and, with rollback on, returns to the last COMPLETED deployment"));
      out.appendChild(ul);
    }
    [des, lo, hi].forEach(function (i) { i.addEventListener("input", render); }); render();
    return { set: function (a, b, c) { des.value = a; lo.value = b; hi.value = c; render(); return deploy(a, b, c); } };
  }

  function mountZone(root) {
    var Z = [["office", "Office"], ["edge", "Edge"], ["public", "Public subnets"], ["app", "Private app subnets"], ["data", "Private data subnets"]], picks = {};
    root.innerHTML = "";
    root.appendChild(el("h4", "sda-head", "Put each part of the request path in its zone (constructed)"));
    rail(root, "For each part of the Depot Board's path, choose where it lives. A wrong pick tells you the right zone.");
    var list = el("div", "sda-place"), score = el("p", "sda-fired");
    D.parts.forEach(function (p, i) {
      var row = el("div", "sda-prow");
      row.appendChild(el("span", "sda-pname", (i + 1) + " · " + p[0]));
      var btns = el("span", "sda-pbtns");
      Z.forEach(function (z) { var b = el("button", "sda-preset", z[1]); b.type = "button"; b.addEventListener("click", function () { picks[i] = z[0]; render(); }); btns.appendChild(b); });
      row.appendChild(btns); row.appendChild(el("span", "sda-pres"));
      list.appendChild(row);
    });
    root.appendChild(list); root.appendChild(score);
    function name(id) { for (var k = 0; k < Z.length; k++) if (Z[k][0] === id) return Z[k][1].toLowerCase(); return id; }
    function render() {
      var right = 0, done = 0;
      [].forEach.call(list.children, function (row, i) {
        var want = D.parts[i][1], got = picks[i];
        [].forEach.call(row.children[1].children, function (b, k) { b.classList.toggle("is-on", Z[k][0] === got); });
        if (got) { done++; if (got === want) right++; }
        row.children[2].textContent = !got ? "" : got === want ? "yes, " + name(want) : "not quite: " + name(want);
        row.children[2].className = "sda-pres " + (!got ? "" : got === want ? "sda-good" : "sda-bad");
      });
      score.textContent = right + " of " + D.parts.length + " placed correctly" + (done < D.parts.length ? " (" + (D.parts.length - done) + " still to place)" : "");
    }
    render();
    return { pick: function (i, z) { picks[i] = z; render(); } };
  }

  var MODES = { full: mountFull, allow: mountAllow, rules: mountRules, size: mountSize, budget: mountBudget, deploy: mountDeploy, zone: mountZone };
  window.SDA_BENCH = null;
  [].forEach.call(document.querySelectorAll(".sda-bench"), function (root) {
    var mode = root.getAttribute("data-mode") || "full";
    var api = (MODES[mode] || mountFull)(root);
    root.sda = api;
    if (mode === "full") window.SDA_BENCH = api;
  });
})();
