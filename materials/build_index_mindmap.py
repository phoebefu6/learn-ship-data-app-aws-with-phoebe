"""Write window.MINDMAP_DATA into index.html with json.dumps (never string interpolation)."""
import json, os, re
HERE = os.path.dirname(os.path.abspath(__file__))
P = os.path.join(HERE, "..", "index.html")
F = ["01-the-request-path-end-to-end.html", "02-cloudfront-and-a-waf-allow-list.html", "03-the-alb-listeners-rules-and-targets.html",
     "04-services-on-fargate.html", "05-rds-postgres-for-platform-data.html", "06-ship-it-and-will-it-hold.html"]
S = [
    ("The request path,\nend to end", "#34D399", ["Six layers, one request", "Trust boundaries", "Where React files live"]),
    ("CloudFront and a\nWAF allow-list", "#FBBF24", ["Cache behaviours", "Origin access control", "IP set, default Block"]),
    ("The ALB: rules and\ntarget groups", "#FBBF24", ["Listener rules", "Targets and health", "No way around CloudFront"]),
    ("Services on\nFargate", "#FB923C", ["Task definition", "Service to service", "Little's law sizing"]),
    ("RDS Postgres for\nplatform data", "#FB923C", ["Private and chained", "max_connections", "RDS Proxy, Multi-AZ"]),
    ("Ship it, and\nwill it hold?", "#F87171", ["Rolling deploys", "Circuit breaker", "The capacity bench"]),
]
data = {"title": "Ship a Data App\non AWS", "centerColor": "#3E3A20", "sessions": [
    {"label": l, "href": "courses/" + f, "color": c, "concepts": [{"label": x, "href": "courses/" + f} for x in cs]}
    for f, (l, c, cs) in zip(F, S)]}
html = open(P).read()
block = "<script>\nwindow.MINDMAP_DATA = " + json.dumps(data, indent=1) + ";\n</script>"
html, n = re.subn(r"<script>\nwindow\.MINDMAP_DATA = .*?;\n</script>", lambda m: block, html, flags=re.S)
assert n == 1
open(P, "w").write(html)
print("ok")
