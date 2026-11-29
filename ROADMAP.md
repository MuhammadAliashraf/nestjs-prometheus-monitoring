# Monitoring & Observability Roadmap

> **Current Stage:** Phase 1, Phase 2 (App Logs) & Phase 3 Complete — Next: **Dashboard Log Filters / Exception Filter** or **Phase 4 (Alerts & Notifications)**

---

## Phase 1: Core Metrics & Exporters (Local POC)
- [x] NestJS `/metrics` endpoint (`@willsoto/nestjs-prometheus`)
- [x] HTTP request logger & custom metrics (`http_requests_total`, `http_request_duration_seconds`)
- [x] Docker Compose setup for Prometheus + Grafana
- [x] Grafana connected to Prometheus data source with basic UP/DOWN & Requests panels
- [x] Add `node_exporter` (CPU, RAM, disk, network utilization, server uptime)
- [x] Add `blackbox_exporter` (application/service availability & SSL certificate expiration)
- [x] Add NestJS `/health` endpoint (`@nestjs/terminus` for App + DB health)
- [ ] Add Database exporter (`postgres_exporter` / `redis_exporter` / `mongodb_exporter` / `mysqld_exporter`, where supported)

---

## Phase 2: Centralized & Live Logs
- [x] Configure structured JSON logging in NestJS (`pino`)
- [x] Mask/exclude sensitive information (passwords, tokens, PII) from logs
- [x] Deploy **Grafana Loki** + **Grafana Alloy** (or Promtail) in Docker Compose
- [ ] Collect server, system, service, and application logs centrally *(App logs done; Linux system/service logs on test server)*
- [x] Enable live log viewing in Grafana (`Explore → Loki` Live Tail & Dashboard)
- [ ] Enable log filtering & searching by `server`, `application`, `service`, `severity`, and `time` *(Dashboard filter variables pending)*

---

## Phase 3: Centralized Grafana Dashboard
- [x] Basic API status (`UP`/`DOWN`) & Request count panels
- [x] CPU, RAM, disk, and network utilization panels (Node Exporter + Main Monitoring Dashboard)
- [x] Server uptime and health panels
- [x] Application and service availability panels (Blackbox `/health` probe)
- [ ] Database health and metrics panels
- [ ] Application errors, warnings, and exceptions panels (HTTP error count done; unhandled exceptions filter pending)
- [x] Embedded system & service live logs panel in centralized dashboard

---

## Phase 4: Alerts & Notifications
- [ ] Configure notification channels (Slack / Email / Discord / Teams)
- [ ] Configure alert severity (`Critical`, `Warning`), thresholds, and recovery notifications
- [ ] Alert: Server downtime
- [ ] Alert: High CPU or memory utilization
- [ ] Alert: Critical disk usage
- [ ] Alert: Application downtime
- [ ] Alert: Service failures
- [ ] Alert: Application error spikes
- [ ] Alert: Database issues (where supported)
- [ ] Alert: SSL certificate expiration
- [ ] Alert: Relevant security events

---

## Phase 5: Security & Reliability
- [ ] Secure Grafana dashboard with strong authentication & role-based access control (RBAC)
- [ ] Restrict public exposure of monitoring endpoints (`/metrics`, Prometheus `:9090`, exporters) via firewall / reverse proxy / auth
- [ ] Configure auto-restart after server reboot (`restart: unless-stopped` in Docker Compose)
- [ ] Set container resource limits (`cpus`, `memory`) so monitoring does not impact server performance
- [ ] Audit logs to ensure no sensitive data is collected or exposed

---

## Phase 6: Test Server Deployment & Validation
- [ ] Deploy full monitoring stack on the test server
- [ ] Verify metrics and logs are collected accurately
- [ ] Verify dashboard data accuracy under load (`autocannon` / `k6`)
- [ ] Verify live logs update and filter correctly
- [ ] Verify alerts trigger, deliver notifications, and resolve/recover properly
- [ ] Verify monitoring survives server and service restarts
- [ ] Verify security and access restrictions

---

## Phase 7: Deliverables & Documentation
- [ ] Fully functional monitoring stack on the test server
- [ ] Centralized monitoring dashboard
- [ ] Live log monitoring and searching
- [ ] Configured alerts and notifications
- [ ] Technical documentation (architecture, installation, configuration, usage, troubleshooting)
- [ ] Testing and validation results report
- [ ] Production rollout and migration proposal
