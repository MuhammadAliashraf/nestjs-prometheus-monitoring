# Nestjs-prometheus-monitoring

NestJS API monitoring and observability sandbox with Prometheus, Grafana, Node Exporter, Blackbox Exporter, Terminus health checks, and Pino structured logging.

## What's Implemented

### 1. NestJS Application (`monitroing-app/`)
- **Prometheus Metrics (`@willsoto/nestjs-prometheus`)** in `src/app.module.ts`:
  - Exposes `GET /metrics` with default Node.js/process metrics.
  - `http_requests_total` (`Counter`) — labels: `method`, `route`, `status_code`.
  - `http_request_duration_seconds` (`Histogram`) — labels: `method`, `route`, `status_code`, buckets: `[0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5]`.
- **Global HTTP Logger Middleware (`src/logger.middleware.ts`)**:
  - Applied to all routes (`forRoutes('*')`).
  - Logs request method, URL, status code, response time (`ms`), `User-Agent`, and client IP via NestJS `Logger`.
  - Updates Prometheus `http_requests_total` and `http_request_duration_seconds` on response `finish`.
  - Writes structured JSON logs using **Pino** (`app.logger.ts`) to `logs/app.log` (`info`, `warn` for `4xx`, `error` for `5xx`) with sensitive fields redacted (`req.headers.authorization`, `req.headers.cookie`, `password`, `token`, `secret`).
- **Health Check (`src/health.controller.ts` + `@nestjs/terminus`)**:
  - `GET /health` checks heap memory (`memory_heap` <= 150 MB).
- **Sample Endpoints (`src/app.controller.ts`)**:
  - `GET /` — default hello response.
  - `GET /users` — returns dummy users JSON.

### 2. Docker Monitoring Stack (`docker-compose.yml` & `prometheus.yml`)
- **Prometheus** (`http://localhost:9090`): Scrapes every `15s`:
  - `nest-app` (`http://host.docker.internal:3000/metrics`)
  - `node-exporter` (`node-exporter:9100`)
  - `blackbox-health` (`blackbox-exporter:9115` probing `http://host.docker.internal:3000/health` with `http_2xx`)
- **Grafana** (`http://localhost:3001`, default credentials `admin` / `admin`)
- **Node Exporter** (`http://localhost:9100`) — host/system metrics
- **Blackbox Exporter** (`http://localhost:9115`) — HTTP endpoint uptime probing

## Getting Started

1. **Start the NestJS app:**
   ```bash
   cd monitroing-app
   npm install
   npm run start:dev
   ```

2. **Start the monitoring stack (from repo root):**
   ```bash
   docker compose up -d
   ```

3. **Access endpoints & UIs:**
   - API: `http://localhost:3000` (`GET /`, `GET /users`, `GET /health`, `GET /metrics`)
   - Prometheus: `http://localhost:9090`
   - Grafana: `http://localhost:3001` (add Prometheus data source URL: `http://prometheus:9090`)

4. **Run a quick load test:**
   ```bash
   npx autocannon -c 50 -d 20 http://localhost:3000/users
   ```

## Documentation & Setup Guides

- [01 — Fresh Central Monitoring Server Setup (A–Z)](docs/01-central-monitoring-server-setup.md)
- [02 — Connect an Existing App Server to Central Monitoring (A–Z)](docs/02-connect-existing-app-server.md)
- [03 — Validation, Load Testing & Troubleshooting Guide](docs/03-troubleshooting-and-validation.md)
- [Project Roadmap & Progress](ROADMAP.md)

## Screenshots

### Prometheus
![Prometheus](screenshots/Prometheus.png)

### Core Metrics & Exporters
![Core Metrics & Exporters](screenshots/Core%20Metrics%20%26%20Exporters.png)

### Centralized & Live Logs
![Centralized & Live Logs](screenshots/Centralized%20%26%20Live%20Logs.png)

### Loki Live Logs
![Loki Live Logs](screenshots/Loki.png)

### Dashboard Filters & Live Logs
![Dashboard Filters](screenshots/DashBoard%20Filters.png)

### Alerts & Notifications
![Alerts](screenshots/Alerts.png)

### Application Status Alert
![Application Status](screenshots/Application%20Status.png)

### Application Error Spike Alert
![Application Error Spike](screenshots/Application%20Error%20Spike.png)

### Alert Firing & Resolved Status
![Down Status](screenshots/down%20status.png)
![Resolve Status](screenshots/resolve%20status.png)

### MySQL Health & Monitoring (UP / DOWN)
![MySQL UP](screenshots/mysql_up.png)
![MySQL DOWN](screenshots/mysql_down.png)

### Grafana Node Exporter Full Dashboard
![Node Exporter Full Dashboard](screenshots/screencapture-localhost-3001-d-rYdddlPWk-node-exporter-full-2026-11-29-03_53_44.png)

