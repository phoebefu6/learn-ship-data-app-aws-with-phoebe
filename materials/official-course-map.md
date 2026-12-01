# Official course map - learn-ship-data-app-aws-with-phoebe ("Ship a Data App on AWS")

Internal build document. Never link it from an audience page. Written 2026-12-01, before any page.

**Re-verify the docs before delivery.** Every AWS fact below was read at source on 2026-12-01. Prices,
the WAF console ("protection pack" is the new console name for a web ACL), CloudFront VPC origins, the
ECS circuit breaker threshold settings and RDS Proxy limits all moved during 2025-2026; re-read the
appendix pages before teaching from this map.

Evidence tiers: **A** = read at source on the official page (quote below). **P** = price read from the
AWS Price List bulk API (feed publication date given), US East (N. Virginia), read 2026-12-01; say
"list price, US East (N. Virginia), read 2026-12-01". **R** = reported, not read in full. **C** =
constructed for teaching (Ironbark Freight, its traffic, task limits, pool sizes, rule values, every
bench input).

## The question across the course

For one request from a browser: which layer lets it in, where does it go next, and will the whole chain
still hold at Monday 9am peak?

## Session plan (single track, 6 x 45 min, files courses/01..06; session 6 is the bench page)

| # | File | Title (h1 accent in brackets) | Chip | Covers | Widget mode |
|---|---|---|---|---|---|
| 1 | 01-the-request-path-end-to-end.html | The request path, [end to end] | 🟢 Foundations | browser -> CloudFront -> WAF -> ALB -> web and api on Fargate -> RDS Postgres; who owns each layer; trust boundaries; static React from a web container vs from S3 behind CloudFront (contested; Ironbark picks the web container, reason below) | `zone` |
| 2 | 02-cloudfront-and-a-waf-allow-list.html | CloudFront and a WAF [allow-list] | 🟡 Core | distributions, origins, cache behaviours (path patterns, first match, default `*` last), managed cache policies (CachingOptimized vs CachingDisabled), OAC for S3, web ACL + IP set rule + default action Block, why the web ACL lives in us-east-1 | `allow` |
| 3 | 03-the-alb-listeners-rules-and-targets.html | The ALB: listeners, rules and [target groups] | 🟡 Core | HTTPS listener + ACM certificate, rules by priority, path-pattern (case-sensitive) vs default rule, target type ip for Fargate, health checks and their defaults, stopping CloudFront bypass: custom header + listener rule, managed prefix list in the ALB security group (weight 55), VPC origins as the newer option | `rules` |
| 4 | 04-services-on-fargate.html | Services on [Fargate] | 🟠 Stretch | cluster, service, task definition, valid CPU/memory pairs, container port, task role vs execution role, awslogs, Service Connect vs internal ALB (contested), target tracking auto scaling, Little's law sizing | `size` |
| 5 | 05-rds-postgres-for-platform-data.html | RDS Postgres for [platform data] | 🟠 Stretch | DB subnet group (two AZs), security-group chaining (DB SG allows only the api SG), RDS-managed master password in Secrets Manager (rotates every 7 days by default), max_connections formula, connection pools, RDS Proxy, Multi-AZ standby (no reads), automated backups + point-in-time restore | `budget` |
| 6 | 06-ship-it-and-will-it-hold.html | Ship it, and [will it hold?] | 🔴 Capstone | rolling deployment (minimumHealthyPercent / maximumPercent, defaults 100 / 200, rounding), deployment circuit breaker with rollback (threshold), health check grace period; then the bench: ladder, trap, break, scorecard | `deploy`, `full` |

Crumb EXACTLY `learn-ship-data-app-aws-with-phoebe / Session N of 6`. Eyebrow EXACTLY
`Learn Ship a Data App on AWS with Phoebe · Session N of 6`. Page title
`Session N · <title> - learn ship a data app on aws with phoebe`.

## Running case (C; print "Constructed Ironbark Freight example" every time it appears in a new section)

Ironbark Freight, the series' invented regional parcel carrier. Its data team ships the **Ironbark
Depot Board**: a React dashboard plus an API over platform data, for staff in Ironbark's offices and
depots only. Account `111122223333`, region us-east-1, VPC `10.0.0.0/16` (public-a 10.0.0.0/24,
public-b 10.0.1.0/24, private app 10.0.10.0/24 and 10.0.11.0/24, private data 10.0.20.0/24 and
10.0.21.0/24). Office egress addresses (documentation ranges): head office 192.0.2.0/24, north depot
198.51.100.0/25, south depot office 203.0.113.64/26. Images in ECR repositories `ironbark/depot-web`
and `ironbark/depot-api`. Services `depot-web` (nginx serving the React build) and `depot-api`.
Database `ironbark-platform` (RDS for PostgreSQL), proxy `ironbark-platform-proxy`, secret managed by
RDS. Custom origin header `X-Ironbark-Origin` (value shown as the placeholder `k7Q2-rotate-me`; a real
one is a secret). Never Phoebe's own platform, employers or clients. Learners have NO AWS account:
console, CLI, JSON and task definitions are read on the page, output labelled "illustrative output";
never "log in to your account".

**Ironbark's pick for static files (taught as a choice, not the answer):** the React build ships inside
the `depot-web` image behind the ALB, so the bundle and the API version roll out, and roll back, as one
deploy. The other camp (S3 + CloudFront with OAC, no task serves static files) is cheaper and has no
web tasks to size; the bench's break button shows exactly what the web-container choice costs on a day
the cache is lost.

## Bench canon ("Will it hold?", session 6). C inputs, real arithmetic; python == node by value

Engine `assets/sda-live.js`, data `assets/sda-sample.js` (built by `materials/build_sda_sample.py`),
reference `materials/sda_reference.py`, runner `materials/sda-node.js`, comparer
`materials/compare-ladder.py`. Verified 2026-12-01: MATCH; `--plant` exit 1. `selfTest()` passes clean
and FAILS on two planted faults (`nolittle`: concurrency = rate without time in system; `nodeploy`:
the connection budget ignores the deploy surge).

Inputs (C): 2,000 staff at Monday 9am, 20 requests per user per minute, 90% static. Static request 0.06
s in the web service; API request 0.6 s in the api service, of which 0.05 s holds a database connection.
5 admin connections. Monthly volume 40 million requests (25 KB static, 6 KB API); tasks above their
minimum run 88 h a month. Task limits (constructed load test): one-task layout 2 vCPU / 4 GB holds 16 in
flight; web 0.25 vCPU / 0.5 GB holds 10 (target 70%, min 2, max 2); api 1 vCPU / 2 GB holds 8 (target
70%, min 2, max 10). DB db.t4g.small. maximumPercent 200.

Derived: 666.7 req/s from browsers, 600 static and 66.7 API. API concurrency (Little's law) 66.667 x
0.6 = 40 in flight; api tasks = ceil(40 / 5.6) = 8. db.t4g.small max_connections = floor(2 x
1,073,741,824 / 9,531,392) = 225 (upper bound), room 225 - 3 superuser slots = 222.

| Rung (button label) | First layer to break | Origin req/s | Tasks | DB connections asked (room 222) | Modelled cost a month |
|---|---|---|---|---|---|
| 1 · One big task, no cache | The one app task (76 in flight, room 16, headroom -375%) | 666.7 | 1 | 55 | $267.80 |
| 2 · + Cache static at CloudFront | The one app task (40.72 in flight, headroom -154%, JS rounding of -154.5) | 78.7 | 1 | 55 | $260.74 |
| 3 · + Right-size tasks, auto scaling | Database connections (16 deploy tasks x 25 + 5 = 405; headroom -82%) | 78.7 | web 2, api 8 | 405 | $304.83 |
| 4 · + Size the connection pool | none: all hold (web 96%, api 38%, DB 69% headroom) | 78.7 | web 2, api 8 | 69 | $304.83 |
| 5 · + RDS Proxy | none: all hold (DB 96% headroom: ceil(66.7 x 0.05) = 4 busy + 5 admin = 9) | 78.7 | web 2, api 8 | 9 | $326.73 |
| Trap · pool of 30 "to be safe" (from rung 4) | Database connections (16 x 30 + 5 = 485; headroom -118%) | 78.7 | web 2, api 8 | 485 | $304.83 |
| Break · cache dropped on Monday (from rung 5) | web service tasks (36 in flight, needs 6, ceiling 2, headroom -80%) | 666.7 | web 2, api 8 | 9 | $333.78 |

Break factor printed by the widget: origin load jumps 8.5x (78.7 to 666.7 req/s; exact 8.474576).

Cost lines (P, 730 h): CloudFront 40 M requests $40.00 + 924 GB x $0.085 = $118.54 on every rung. WAF
$5 web ACL + $1 x 1 rule + 40 M x $0.60/M = $30.00. ALB $16.425 + origin GB x $0.008 (bytes dimension,
1 GB = 1 LCU-hour): 924 GB uncached = $23.82, 42 GB cached = $16.76. Fargate one task 2 vCPU 4 GB x 730
h = $72.08; split = web 2 x 730 x $0.0123425 = $18.02 + api 2 x 730 x $0.04937 = $72.08 + 6 extra x 88 h
x $0.04937 = $26.07 -> $116.17. RDS db.t4g.small Single-AZ $0.032 x 730 = $23.36. RDS Proxy 2 vCPU x
$0.015 x 730 = $21.90. Not modelled (the widget says so): storage, backups, Secrets Manager, NAT or
endpoints, logs, data between zones, CloudFront origin fetch charges.

Honest readings the pages must keep: rung 1 is the cheapest and fails 9am; caching alone does not
rescue it, because the API is the heavy part; rung 3 fixes compute and moves the failure to the
database (the deploy surge doubles tasks); rung 5 costs $21.90 more than rung 4 and both hold at the
stated traffic: what the proxy buys is surviving the trap. The break is a cost of Ironbark's
web-container choice. Headroom on CloudFront and the ALB is not modelled; the bench checks database
connections only, not database CPU or query time.

Session-exercise canon (same engine; python == node):
- `zone` (s1): 9 parts: office 1, edge 2 (CloudFront, WAF), public subnets 1 (ALB), private app 2
  (web, api tasks), private data 3 (proxy, instance, secret). (Secrets Manager is a regional service,
  not in a subnet: the page says "data zone" means "the side of the boundary only the api reaches".)
- `allow` (s2): IP set 192.0.2.0/24, 198.51.100.0/25, 203.0.113.64/26 covers 448 addresses; default
  Block. Allow: 192.0.2.17, 198.51.100.40, 203.0.113.70. Block (default action): 198.51.100.200,
  203.0.113.5, 198.51.100.129. 3 of 6 in. Typo: replace 198.51.100.0/25 with 198.0.0.0/8 -> 5 of 6 in (198.51.100.200 and 198.51.100.129 now get in), set covers 16,777,536 addresses. Default Allow with
  only Allow rules: 6 of 6 in.
- `rules` (s3): /api/board/today via CloudFront -> api-tg (rule 10); /index.html -> web-tg (rule 20);
  /api/board/today direct -> fixed-response 403 (default rule); /API/board/today -> web-tg (rule 20,
  path patterns are case-sensitive); /api -> web-tg (rule 20: `/api/*` needs the slash).
- `size` (s4): 66.667 x 0.6 = 40 in flight; 8 tasks at 8 x 0.7. Fargate pairs: 256/512 valid, 256/4096
  invalid, 1024/2048 valid, 1024/9216 invalid, 2048/4096 valid, 512/5120 invalid. api 1 vCPU 2 GB =
  $0.04937 an hour per task.
- `budget` (s5): max_connections upper bounds: micro 112, small 225, medium 450, large 901, m7g.large
  901. Default inputs (small, 8 tasks, 200%, pool 25, 5 admin): 405 asked, room 222, 183 over. Pool 4:
  69, 69% headroom.
- `deploy` (s6): 8 / 100 / 200 -> 8 to 16, start 8 first. 8 / 50 / 100 -> 4 to 8, stop 4 first. 8 /
  100 / 100 -> stuck. 2 / 50 / 200 -> 1 to 4. Breaker threshold (BOUNDED_PERCENT 50): desired 1 -> 3, 8
  -> 4, 25 -> 13, 400 -> 200.

What is modelled, and labelled on the widget: one hit ratio applied to static files only; tasks scale
instantly to the need (no scale-out lag); a fixed per-task in-flight limit; the max_connections value
is an upper bound from nominal memory; RDS Proxy is modelled as lending a connection only while a
query runs (no pinning, no idle pool); LCU is billed on processed bytes only.

## Seams (link with absolute https, never reteach)

| Sibling | They own | This course owns |
|---|---|---|
| https://phoebefu6.github.io/learn-aws-foundation-with-phoebe/ (02 VPC, 03 endpoints, 04 roles, 05 ECR, 06 CloudWatch) | VPC, subnets, route tables, endpoints, NAT, roles/trust/OIDC, ECR, CloudWatch, the reachability bench | the serving layers on top; one-line recap + link when a foundation term appears |
| https://phoebefu6.github.io/learn-docker-containers-with-phoebe/ | writing a Dockerfile, image layers | only the task definition that runs an image |
| https://phoebefu6.github.io/learn-aws-with-phoebe/courses/b5-lambda-or-a-container.html | Lambda vs container | assumes containers were chosen |
| https://phoebefu6.github.io/learn-ml-production-with-phoebe/ | shadow and canary rollouts for models | rolling deploy + circuit breaker for the app only |
| https://phoebefu6.github.io/learn-cross-account-data-sharing-with-phoebe/ , https://phoebefu6.github.io/learn-lake-formation-athena-with-phoebe/ | lake and warehouse sharing and access | RDS Postgres as the APP's own platform store |
| GitLab + Scalr deploy path; agent-ready platform (planned) | named "elsewhere in the series", no links | - |

Grep 2026-12-01: no sibling h1 equals these six titles ("The front door" is causal inference p4,
"The capacity bench" is solopreneur 04, "Ship it" exists in several: our titles avoid all three). No
`sda-` class or `SDA_` id in any sibling. Foundation's s6 bench is a path walker; this one is a capacity
calculator.

## Verified facts (A unless marked)

CloudFront
- 2.1 Cache behaviours: "the requested path is compared with path patterns in the order in which cache
  behaviors are listed in the distribution. The first match determines which cache behavior is applied";
  "the default cache behavior is always the last to be processed"; default path pattern `*`; "Path
  patterns are case-sensitive". [CF-BEHAV]
- 2.2 Managed cache policies: CachingDisabled "useful for dynamic content and for requests that are not
  cacheable", TTL 0/0/0. CachingOptimized: no query strings or cookies in the key, min TTL 1 s, default
  86,400 s, max 31,536,000 s; warning that a min TTL above 0 caches even with no-cache headers. [CF-POL]
- 2.3 OAC: AWS recommends OAC over the legacy OAI; bucket policy grants `cloudfront.amazonaws.com`
  `s3:GetObject` with Condition `AWS:SourceArn` = the distribution ARN. [CF-OAC]
- 2.4 Restricting ALB origins: add a custom HTTP header at CloudFront, forward only requests with it at
  the ALB, default rule returns fixed 403 "Access denied"; "This use case relies on keeping the custom
  header name and value secret"; use HTTPS to origin and rotate the header. Optional: the AWS-managed
  prefix list for CloudFront in the ALB security group. Newer: internal ALB in private subnets through
  CloudFront **VPC origins**. ACM certificates for CloudFront must be in us-east-1. [CF-ALB]
- 2.5 Prefix list `com.amazonaws.global.cloudfront.origin-facing`, weight 55; with the default 60 rules
  per security group "leaving room for only 5 additional rules". [VPC-PL]
- 2.6 Price (P, AmazonCloudFront feed, US): $0.085 per GB first 10 TB out; $0.0100 per 10,000 HTTPS
  requests.

AWS WAF
- 3.1 Web ACL for CloudFront: "you must use the Region US East (N. Virginia) to create your protection
  pack (web ACL) and any resources used in the protection pack (web ACL), such as rule groups, IP sets";
  "Global (CloudFront)" is identical to us-east-1. A web ACL associated with CloudFront cannot be used
  with other resource types. [WAF-RES]
- 3.2 Default action applies to "any web request that makes it through all of the protection pack (web
  ACL)'s rule evaluations without having a terminating action"; Block default + Allow rules for an
  allow-list; Block returns 403 by default. [WAF-DEF]
- 3.3 IP set match uses the request origin IP by default or a forwarded header like X-Forwarded-For;
  "AWS WAF supports all IPv4 and IPv6 CIDR ranges except for /0"; an IP set holds up to 10,000
  addresses or ranges; 1 WCU. [WAF-IP]
- 3.4 Price (P, awswaf feed pub 2026-11-23): $5.00 per web ACL a month, $1.00 per rule a month, $0.60
  per million requests.
- 3.5 Teaching point (derived from 2.4 and the ALB source-ip doc): an ALB source-ip rule sees the
  proxy's address, so behind CloudFront it would see CloudFront, not the office: the office allow-list
  belongs on the CloudFront web ACL. ALB doc: "If a client is behind a proxy, this is the IP address of
  the proxy, not the IP address of the client." [ALB-COND]

Application Load Balancer
- 4.1 Listener rules "in priority order, starting with the lowest numbered rule"; default rule
  evaluated last, cannot have conditions; actions forward, redirect or fixed-response; up to five match
  evaluations per rule. [ALB-RULES]
- 4.2 Path pattern "is case-sensitive", applies to the path not the query string; header name and match
  "are not case-sensitive"; wildcards * and ?. [ALB-COND]
- 4.3 Target type ip: "The targets are IP addresses"; cannot change target type after creation; public
  IPs cannot be registered. Fargate tasks always use awsvpc (one network interface per task). [ALB-TG],
  [ECS-FG]
- 4.4 Health check defaults (ip targets): path /, interval 30 s, timeout 5 s, healthy threshold 5,
  unhealthy threshold 2, success code 200; "After your target is registered, it must pass one health check to be considered healthy" (the healthy threshold of 5 governs a target returning from unhealthy); a target group with only unhealthy targets fails open. [ALB-HC]
- 4.5 deregistration delay default 300 s. [ALB-TG]
- 4.6 Price (P, AWSELB feed pub 2026-11-25): $0.0225 per ALB-hour, $0.008 per LCU-hour. LCU (A, pricing
  page): 25 new connections/s, 3,000 active connections/min, 1 GB/hour processed for EC2/IP targets,
  1,000 rule evaluations/s; "charged only on the dimension with the highest usage"; first 10 rules free.

ECS on Fargate
- 5.1 Valid Linux task sizes (CPU units: memory): 256: 512 MiB, 1, 2 GB; 512: 1-4 GB; 1024: 2-8 GB;
  2048: 4-16 GB in 1 GB steps; 4096: 8-30 GB in 1 GB steps; 8192: 16-60 GB in 4 GB steps; 16384: 32-120
  GB in 8 GB steps (8192 and up need platform 1.4.0). awslogs, splunk, awsfirelens log drivers. [ECS-FG]
- 5.2 Task role: "allows your application code (running in the container) to use other AWS services";
  the permissions ECS needs "to pull container images and run the task" are the task execution role.
  [ECS-ROLE]
- 5.3 Service Connect: proxy container in each task, Cloud Map namespace, short names, round-robin with
  outlier detection, standard metrics; no extra charge but the proxy uses task CPU and memory; "Service
  Connect only interconnects services" in the namespace. [ECS-SC] Contested (R + judgement, taught as a
  disagreement): internal ALB = one more hourly bill and hop but works for any caller; Service Connect =
  no extra bill, ECS-only callers.
- 5.4 Target tracking: keeps the metric at or near the target; "scales out proportionally to the metric
  as fast as it can, but scales in more gradually"; no scale in on insufficient data; scale-in is off
  during deployments. [ECS-TT]
- 5.5 Rolling deployment: minimumHealthyPercent rounded up, maximumPercent rounded down; REPLICA
  defaults 100% and 200%; health check grace period default 0, up to 2,147,483,647 s. [ECS-SD],
  [ECS-ROLL]
- 5.6 Circuit breaker: two stages (tasks reach RUNNING; health checks pass); default threshold
  BOUNDED_PERCENT 50 of desired count, minimum 3, maximum 200, rounded up; rollback to the most recent
  COMPLETED deployment; only for the ECS rolling controller. [ECS-CB]
- 5.7 Price (P, AmazonECS feed pub 2026-11-25): Fargate $0.04048 per vCPU-hour, $0.004445 per GB-hour
  (Linux x86).
- 5.8 Little's law: L = lambda W. Little, J. D. C. (1961) "A Proof for the Queuing Formula: L = λW",
  Operations Research 9(3):383-387, doi 10.1287/opre.9.3.383 (citation verified at the publisher index;
  proof not read in full: R for the proof, A for the published result).

RDS for PostgreSQL
- 6.1 Default max_connections: `LEAST({DBInstanceClassMemory/9531392}, 5000)`, allowed 6-262143;
  "DBInstanceClassMemory ... automatically subtracts the amounts reserved to the operating system and
  the RDS processes", so the nominal-GiB value is an upper bound. AWS recommends RDS Proxy when apps open
  and close connections often or keep many long-lived ones. [RDS-LIM]
- 6.2 PostgreSQL superuser_reserved_connections default 3; reserved_connections default 0. [PG-CONN]
- 6.3 DB subnet group: subnets in at least two AZs; RDS picks a subnet; publicly accessible only if all
  subnets are public; "we strongly recommend that you use the Domain Name System (DNS) name to connect".
  [RDS-VPC]
- 6.4 RDS-managed master password: generated and stored in Secrets Manager, rotated "every seven days by
  default". [RDS-SM]
- 6.5 RDS Proxy pools and shares connections, queues or throttles when the pool is full, connects to a
  standby on failover while preserving application connections; credentials from Secrets Manager or IAM;
  PostgreSQL proxies listen on 5432; same VPC, never publicly accessible. [RDS-PROXY]
- 6.6 Multi-AZ DB instance: synchronous standby in another AZ; "You can't use a standby replica to serve
  read traffic". [RDS-MAZ]
- 6.7 Backups and PITR: restore to any time within the retention period; restore creates a NEW DB
  instance; transaction logs uploaded every five minutes; LatestRestorableTime. [RDS-BAK], [RDS-PITR]
  Retention 0-35 days: R (not on the pages read).
- 6.8 Prices (P, AmazonRDS feed pub 2026-11-27, PostgreSQL, Single-AZ per hour): db.t4g.micro $0.016,
  small $0.032, medium $0.065, large $0.129, db.m7g.large $0.168 (Multi-AZ doubles: t4g.small $0.065);
  RDS Proxy $0.015 per vCPU-hour.

## Real-world stories the pages may use (A unless marked)

- The custom-header method is only as strong as the secret (CF-ALB "Important" box).
- The CloudFront prefix list fills 55 of a security group's default 60 rule slots (VPC-PL).
- The circuit breaker cannot roll back when no deployment is COMPLETED: "the deployment is stalled"
  (ECS-CB example: deployment 3 cannot roll back).
- RDS reserves memory on small classes; AWS's MySQL example: about 630 connections where nominal memory
  gives 683 (RDS-LIM) - the same mechanism makes our PostgreSQL figures upper bounds.
- ALB fail-open: when every target is unhealthy the ALB routes to all of them (ALB-HC).

## Not covered (honest list)

Blue/green, linear and canary ECS deployments (named only); Lambda@Edge and CloudFront Functions;
signed URLs and cookies; WAF managed rule groups, rate-based rules and Bot Control; Cognito or IdP login
in front of the app (an allow-list is network-level only: say so, and that staff identity is a
separate layer); Aurora; read replicas; RDS IAM database authentication in depth; database CPU and
query tuning; IPv6; CI/CD (elsewhere in the series); exact DBInstanceClassMemory values (AWS does not
publish them per class).

## Citation appendix (read 2026-12-01)

- [CF-BEHAV] https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/DownloadDistValuesCacheBehavior.html
- [CF-POL] https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/using-managed-cache-policies.html
- [CF-OAC] https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html
- [CF-ALB] https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/restrict-access-to-load-balancer.html
- [VPC-PL] https://docs.aws.amazon.com/vpc/latest/userguide/working-with-aws-managed-prefix-lists.html
- [WAF-RES] https://docs.aws.amazon.com/waf/latest/developerguide/how-aws-waf-works-resources.html
- [WAF-DEF] https://docs.aws.amazon.com/waf/latest/developerguide/web-acl-default-action.html
- [WAF-IP] https://docs.aws.amazon.com/waf/latest/developerguide/waf-rule-statement-type-ipset-match.html
- [ALB-RULES] https://docs.aws.amazon.com/elasticloadbalancing/latest/application/listener-update-rules.html
- [ALB-COND] https://docs.aws.amazon.com/elasticloadbalancing/latest/application/rule-condition-types.html
- [ALB-TG] https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-target-groups.html
- [ALB-HC] https://docs.aws.amazon.com/elasticloadbalancing/latest/application/target-group-health-checks.html
- [ALB-PRICE] https://aws.amazon.com/elasticloadbalancing/pricing/
- [ECS-FG] https://docs.aws.amazon.com/AmazonECS/latest/developerguide/fargate-tasks-services.html
- [ECS-ROLE] https://docs.aws.amazon.com/AmazonECS/latest/developerguide/task-iam-roles.html
- [ECS-SC] https://docs.aws.amazon.com/AmazonECS/latest/developerguide/service-connect.html
- [ECS-TT] https://docs.aws.amazon.com/AmazonECS/latest/developerguide/service-autoscaling-targettracking.html
- [ECS-SD] https://docs.aws.amazon.com/AmazonECS/latest/developerguide/service_definition_parameters.html
- [ECS-ROLL] https://docs.aws.amazon.com/AmazonECS/latest/developerguide/deployment-type-ecs.html
- [ECS-CB] https://docs.aws.amazon.com/AmazonECS/latest/developerguide/deployment-circuit-breaker.html
- [RDS-LIM] https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/CHAP_Limits.html
- [PG-CONN] https://www.postgresql.org/docs/current/runtime-config-connection.html
- [RDS-VPC] https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_VPC.WorkingWithRDSInstanceinaVPC.html
- [RDS-SM] https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/rds-secrets-manager.html
- [RDS-PROXY] https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/rds-proxy.html
- [RDS-MAZ] https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZSingleStandby.html
- [RDS-BAK] https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_WorkingWithAutomatedBackups.html
- [RDS-PITR] https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_PIT.html
- [PRICE] AWS Price List bulk API, https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/{AmazonECS,AWSELB,AmazonRDS,awswaf}/current/us-east-1/index.json and AmazonCloudFront/current/index.json, read 2026-12-01
- [LITTLE] Little, J. D. C. (1961). A Proof for the Queuing Formula: L = λW. Operations Research 9(3):383-387. https://doi.org/10.1287/opre.9.3.383
