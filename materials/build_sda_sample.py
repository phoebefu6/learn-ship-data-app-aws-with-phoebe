"""Build assets/sda-sample.js: the CONSTRUCTED Ironbark Freight serving configuration for the
"Will it hold?" bench, plus the session exercises. Serialised with json.dumps (never string
interpolation). Prices are AWS list prices for US East (N. Virginia) read from the AWS Price List
bulk API on 2026-12-01 (publication dates in the feed: ECS 2026-11-25, ELB 2026-11-25,
RDS 2026-11-27, WAF 2026-11-23); see materials/official-course-map.md.

Usage: python3 materials/build_sda_sample.py   (writes assets/sda-sample.js)"""
import json, os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "assets", "sda-sample.js")

meta = {
    "case": "Constructed Ironbark Freight example",
    "region": "us-east-1",
    "regionName": "US East (N. Virginia)",
    "priceRead": "2026-12-01",
    "hours": 730,
    "price": {
        "fargateVcpuHour": 0.04048,      # USE1-Fargate-vCPU-Hours:perCPU
        "fargateGbHour": 0.004445,       # USE1-Fargate-GB-Hours
        "albHour": 0.0225,               # LoadBalancerUsage, Application
        "lcuHour": 0.008,                # LCUUsage, Application
        "rdsProxyVcpuHour": 0.015,       # USE1-RDS:ProxyUsage, PostgreSQL
        "cfGb": 0.085,                   # US-DataTransfer-Out-Bytes, first 10 TB
        "cfPerMillionHttps": 1.0,        # $0.0100 per 10,000 HTTPS requests
        "wafAclMonth": 5.0,              # USE1-WebACLV2
        "wafRuleMonth": 1.0,             # USE1-RuleV2
        "wafPerMillion": 0.60            # USE1-RequestV2-48KB
    },
    # RDS for PostgreSQL default max_connections = LEAST({DBInstanceClassMemory/9531392}, 5000).
    # DBInstanceClassMemory is smaller than the nominal GiB, so the engine's value is an UPPER bound.
    "maxConnDivisor": 9531392,
    "maxConnCap": 5000,
    "superuserReserved": 3,
    "dbClasses": {
        "db.t4g.micro":  {"gib": 1, "vcpu": 2, "hour": 0.016},
        "db.t4g.small":  {"gib": 2, "vcpu": 2, "hour": 0.032},
        "db.t4g.medium": {"gib": 4, "vcpu": 2, "hour": 0.065},
        "db.t4g.large":  {"gib": 8, "vcpu": 2, "hour": 0.129},
        "db.m7g.large":  {"gib": 8, "vcpu": 2, "hour": 0.168}
    },
    # Fargate Linux task sizes: CPU units -> allowed memory in MiB (read at source).
    "fargateSizes": {
        "256": [512, 1024, 2048],
        "512": [1024, 2048, 3072, 4096],
        "1024": [2048, 3072, 4096, 5120, 6144, 7168, 8192],
        "2048": list(range(4096, 16384 + 1, 1024)),
        "4096": list(range(8192, 30720 + 1, 1024)),
        "8192": list(range(16384, 61440 + 1, 4096)),
        "16384": list(range(32768, 122880 + 1, 8192))
    }
}

# Constructed Monday 9am traffic profile (Ironbark Depot Board). Capacity is sized at the PEAK;
# the monthly bill uses the stated monthly volume, not the peak.
traffic = {
    "users": 2000,            # staff with the board open at Monday 9am
    "rpm": 20,                # requests per user per minute (page chunks, images, API polls)
    "staticShare": 0.9,       # share of requests that are static files
    "wStatic": 0.06,          # seconds a static request spends in the web service
    "wApi": 0.6,              # seconds an API request spends in the api service
    "tDb": 0.05,              # seconds of each API request that holds a database connection
    "adminConns": 5,          # migrations, the on-call psql session, monitoring
    "monthlyRequests": 40000000,
    "kbStatic": 25,
    "kbApi": 6,
    "peakHours": 88           # hours a month the service runs above its minimum task count
}

mono = {"cpu": 2048, "mem": 4096, "limit": 16, "fixed": 1}
web = {"cpu": 256, "mem": 512, "limit": 10, "target": 0.7, "min": 2, "max": 2}
api = {"cpu": 1024, "mem": 2048, "limit": 8, "target": 0.7, "min": 2, "max": 10}

def rung(rid, label, layout, hit, pool, proxy, db="db.t4g.small", maxPercent=200):
    return {"id": rid, "label": label, "cfg": {
        "layout": layout, "hit": hit, "pool": pool, "proxy": proxy, "db": db,
        "maxPercent": maxPercent, "mono": mono, "web": web, "api": api}}

rungs = [
    rung("one", "1 · One big task, no cache", "mono", 0.0, 25, False),
    rung("cache", "2 · + Cache static at CloudFront", "mono", 0.98, 25, False),
    rung("split", "3 · + Right-size tasks, auto scaling", "split", 0.98, 25, False),
    rung("pool", "4 · + Size the connection pool", "split", 0.98, 4, False),
    rung("proxy", "5 · + RDS Proxy", "split", 0.98, 4, True),
    rung("safe", "Trap · pool of 30 \"to be safe\"", "split", 0.98, 30, False),
    rung("nocache", "Break · cache dropped on Monday", "split", 0.0, 4, True)
]

# Session 2: WAF IP set allow-list (documentation ranges only).
waf = {
    "defaultAction": "Block",
    "rules": [
        {"name": "ironbark-offices", "priority": 0, "action": "Allow",
         "cidrs": ["192.0.2.0/24", "198.51.100.0/25", "203.0.113.64/26"]}
    ],
    "probes": [
        ["Head office desk", "192.0.2.17"],
        ["North depot, first half of its range", "198.51.100.40"],
        ["North depot guest wifi", "198.51.100.200"],
        ["South depot office", "203.0.113.70"],
        ["South depot loading bay", "203.0.113.5"],
        ["A home broadband address", "198.51.100.129"]
    ]
}

# Session 3: ALB listener rules (HTTPS :443). Path patterns case-sensitive; header names and values not.
alb = {
    "rules": [
        {"priority": 10, "header": ["X-Ironbark-Origin", "k7Q2-rotate-me"], "path": "/api/*", "action": "forward:api-tg"},
        {"priority": 20, "header": ["X-Ironbark-Origin", "k7Q2-rotate-me"], "path": None, "action": "forward:web-tg"}
    ],
    "default": "fixed-response:403",
    "probes": [
        ["Through CloudFront, /api/board/today", "/api/board/today", True],
        ["Through CloudFront, /index.html", "/index.html", True],
        ["Straight to the ALB, /api/board/today", "/api/board/today", False],
        ["Through CloudFront, /API/board/today", "/API/board/today", True],
        ["Through CloudFront, /api", "/api", True]
    ]
}

# Session 1: place the parts of the request path in trust zones.
parts = [
    ["Staff browser in the head office", "office"],
    ["CloudFront distribution", "edge"],
    ["WAF web ACL with the office IP set", "edge"],
    ["Application Load Balancer", "public"],
    ["web service tasks (React files)", "app"],
    ["api service tasks", "app"],
    ["RDS Proxy", "data"],
    ["RDS for PostgreSQL instance", "data"],
    ["Secret holding the database password", "data"]
]

data = {"meta": meta, "traffic": traffic, "rungs": rungs, "waf": waf, "alb": alb, "parts": parts}

with open(OUT, "w") as f:
    f.write("/* sda-sample.js - generated by materials/build_sda_sample.py with json.dumps. Constructed Ironbark Freight example. */\n")
    f.write("window.SDA_DATA = " + json.dumps(data, separators=(",", ":")) + ";\n")
print("wrote", OUT, os.path.getsize(OUT), "bytes")
