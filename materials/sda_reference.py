"""Python twin of assets/sda-live.js. Reads the same assets/sda-sample.js and prints the same canon
JSON. materials/compare-ladder.py compares the two BY VALUE (and must fail on --plant).

Usage: python3 materials/sda_reference.py > py.json"""
import json, math, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, "..", "assets", "sda-sample.js")).read()
D = json.loads(src[src.index("{"):src.rindex("}") + 1])
M, PR, T = D["meta"], D["meta"]["price"], D["traffic"]


def ip2int(ip):
    p = [int(x) for x in ip.split(".")]
    return p[0] * 16777216 + p[1] * 65536 + p[2] * 256 + p[3]


def parse_cidr(c):
    a, l = c.split("/")
    l = int(l); size = 2 ** (32 - l); raw = ip2int(a)
    return raw - raw % size, size


def in_cidr(ip, c):
    base, size = parse_cidr(c); n = ip2int(ip)
    return base <= n < base + size


def waf_eval(acl, ip):
    for r in sorted(acl["rules"], key=lambda r: r["priority"]):
        for c in r["cidrs"]:
            if in_cidr(ip, c):
                return r["action"], r["name"]
    return acl["defaultAction"], "default action"


def glob(pat, s):
    p = i = 0; star = -1; mark = 0
    while i < len(s):
        if p < len(pat) and (pat[p] == "?" or pat[p] == s[i]): p += 1; i += 1
        elif p < len(pat) and pat[p] == "*": star = p; mark = i; p += 1
        elif star != -1: p = star + 1; mark += 1; i = mark
        else: return False
    while p < len(pat) and pat[p] == "*": p += 1
    return p == len(pat)


def alb_route(alb, path, has_header):
    for r in sorted(alb["rules"], key=lambda r: r["priority"]):
        if (not r["header"] or has_header) and (not r["path"] or glob(r["path"], path)):
            return r["action"], "rule %d" % r["priority"]
    return alb["default"], "default rule"


def fargate_valid(cpu, mem):
    a = M["fargateSizes"].get(str(cpu)); return bool(a) and mem in a


def task_hour(cpu, mem):
    return (cpu / 1024) * PR["fargateVcpuHour"] + (mem / 1024) * PR["fargateGbHour"]


def tasks_for(L, svc):
    return max(svc["min"], math.ceil(L / (svc["limit"] * svc["target"]) - 1e-9))


def deploy(desired, lo, hi):
    mn = math.ceil(desired * lo / 100 - 1e-9); mx = math.floor(desired * hi / 100 + 1e-9)
    return mn, mx, (not mx > desired) and (not mn < desired)


def breaker(desired, pct):
    return min(200, max(3, math.ceil(desired * pct / 100 - 1e-9)))


def max_conn(cls):
    return min(math.floor(M["dbClasses"][cls]["gib"] * 1073741824 / M["maxConnDivisor"]), M["maxConnCap"])


def evaluate(cfg):
    lam = T["users"] * T["rpm"] / 60; lamS = lam * T["staticShare"]; lamA = lam - lamS
    originS = lamS * (1 - cfg["hit"]); originRps = originS + lamA
    layers = [("edge", True, lam, None, None), ("alb", True, originRps, None, None)]
    tasks = {}
    if cfg["layout"] == "mono":
        m = cfg["mono"]; Lm = originS * T["wStatic"] + lamA * T["wApi"]; cap = m["fixed"] * m["limit"]
        tasks["mono"] = m["fixed"]; app = m["fixed"]
        layers.append(("app", Lm <= cap, Lm, cap, 1 - Lm / cap))
    else:
        w, a = cfg["web"], cfg["api"]
        Lw = originS * T["wStatic"]; needW = tasks_for(Lw, w); runW = min(needW, w["max"])
        La = lamA * T["wApi"]; needA = tasks_for(La, a); runA = min(needA, a["max"])
        tasks["web"] = runW; tasks["api"] = runA; app = runA
        layers.append(("web", needW <= w["max"], Lw, runW * w["limit"], 1 - Lw / (runW * w["limit"])))
        layers.append(("api", needA <= a["max"], La, runA * a["limit"], 1 - La / (runA * a["limit"])))
    dep = math.floor(app * cfg["maxPercent"] / 100 + 1e-9); client = dep * cfg["pool"]
    demand = math.ceil(lamA * T["tDb"] - 1e-9) + T["adminConns"] if cfg["proxy"] else client + T["adminConns"]
    avail = max_conn(cfg["db"]) - M["superuserReserved"]
    layers.append(("db", demand <= avail, demand, avail, 1 - demand / avail))
    first = next((l[0] for l in layers if not l[1]), None)
    mreq = T["monthlyRequests"]; sReq = mreq * T["staticShare"]; aReq = mreq - sReq
    gbS = sReq * T["kbStatic"] / 1e6; gbA = aReq * T["kbApi"] / 1e6; gbOut = gbS + gbA; originGb = gbS * (1 - cfg["hit"]) + gbA
    c = {}
    c["cloudfront"] = (mreq / 1e6) * PR["cfPerMillionHttps"] + gbOut * PR["cfGb"]
    c["waf"] = PR["wafAclMonth"] + len(D["waf"]["rules"]) * PR["wafRuleMonth"] + (mreq / 1e6) * PR["wafPerMillion"]
    c["alb"] = M["hours"] * PR["albHour"] + originGb * PR["lcuHour"]
    if cfg["layout"] == "mono":
        c["fargate"] = cfg["mono"]["fixed"] * M["hours"] * task_hour(cfg["mono"]["cpu"], cfg["mono"]["mem"])
    else:
        acc = 0
        for svc, n in ((cfg["web"], tasks["web"]), (cfg["api"], tasks["api"])):
            r = task_hour(svc["cpu"], svc["mem"]); acc = acc + svc["min"] * M["hours"] * r + (n - svc["min"]) * T["peakHours"] * r
        c["fargate"] = acc
    c["rds"] = M["hours"] * M["dbClasses"][cfg["db"]]["hour"]
    c["proxy"] = M["hours"] * M["dbClasses"][cfg["db"]]["vcpu"] * PR["rdsProxyVcpuHour"] if cfg["proxy"] else 0
    c["total"] = c["cloudfront"] + c["waf"] + c["alb"] + c["fargate"] + c["rds"] + c["proxy"]
    return {"first": first, "originRps": originRps, "tasks": tasks, "layers": layers,
            "db": {"demand": demand, "avail": avail, "max": max_conn(cfg["db"]), "clientConns": client, "deployTasks": dep}, "cost": c}


def r6(x):
    return math.floor(x * 1e6 + 0.5) / 1e6  # same rounding as JS Math.round


def canon():
    out = {"rungs": {}, "exercises": {}}
    runs = {}
    for rg in D["rungs"]:
        s = evaluate(rg["cfg"]); runs[rg["id"]] = s
        lay = {l[0]: {"ok": l[1], "demand": r6(l[2]), "capacity": None if l[3] is None else r6(l[3]), "headroom": None if l[4] is None else r6(l[4])} for l in s["layers"]}
        out["rungs"][rg["id"]] = {"first": s["first"], "originRps": r6(s["originRps"]), "tasks": s["tasks"], "db": s["db"], "layers": lay,
                                  "cost": {k: r6(v) for k, v in sorted(s["cost"].items())}}
    out["breakFactor"] = r6(runs["nocache"]["originRps"] / runs["proxy"]["originRps"])
    ex = out["exercises"]
    ex["waf"] = [[p[1]] + list(waf_eval(D["waf"], p[1])) for p in D["waf"]["probes"]]
    ex["wafWide"] = waf_eval({"defaultAction": "Block", "rules": [{"name": "typo", "priority": 0, "action": "Allow", "cidrs": ["198.0.0.0/8"]}]}, "198.51.100.200")[0]
    ex["ipCount"] = sum(parse_cidr(c)[1] for c in D["waf"]["rules"][0]["cidrs"])
    ex["alb"] = [[p[1], p[2]] + list(alb_route(D["alb"], p[1], p[2])) for p in D["alb"]["probes"]]
    ex["maxConn"] = {k: max_conn(k) for k in sorted(M["dbClasses"])}
    ex["fargate"] = [[c, m, fargate_valid(c, m)] for c, m in [(256, 512), (256, 4096), (1024, 2048), (1024, 9216), (2048, 4096), (512, 5120)]]
    ex["deploy"] = [[d, lo, hi] + list(deploy(d, lo, hi)) for d, lo, hi in [(8, 100, 200), (8, 50, 100), (8, 100, 100), (2, 50, 200), (1, 100, 200)]]
    ex["breaker"] = [[n, breaker(n, 50)] for n in (1, 8, 25, 400)]
    return out


if __name__ == "__main__":
    json.dump(canon(), sys.stdout, indent=1)
