# 01 — Fresh Central Monitoring Server Setup (A–Z Guide)

> **Goal:** Deploy a complete, production-ready Monitoring Stack (**Prometheus + Grafana + Loki + Grafana Alloy + Node Exporter + Blackbox Exporter**) on a fresh Ubuntu 24.04 server.

---

## 1. Pre-Flight Checks (Run First on the Server)
Before creating any config, check available RAM, disk, already-used ports, running apps, and Docker status:

```bash
cat /etc/os-release | grep PRETTY_NAME
free -h && df -h /
ss -tulpn | grep LISTEN
docker --version 2>/dev/null; docker compose version 2>/dev/null
docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}" 2>/dev/null
pm2 list 2>/dev/null
curl -s ifconfig.me; echo ""
```

### What to Check from Output:
- **RAM:** Minimum `2 GB` free recommended (`mem_limit` keeps total stack under `~1 GB`).
- **Disk:** At least `5–10 GB` free.
- **Port Conflicts:** Check if `3000`, `3001`, `3100`, `9090`, `9100`, `9115`, or `12345` are already in use!
  - Example: If `3100` is used by another app, map Loki on host to `3105:3100`.
  - If `3000` is used, map Grafana on host to `3001:3000`.

---

## 2. Install Docker & Docker Compose (If Not Installed)
```bash
sudo apt update && sudo apt install -y ca-certificates curl
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
newgrp docker
docker --version && docker compose version
```

---

## 3. Create Monitoring Directory & `.env`
```bash
mkdir -p ~/monitoring && cd ~/monitoring
nano .env
```
Paste into `.env` (use strong passwords and single quotes if passwords have special characters; escape `$` as `$$`):
```env
GRAFANA_ADMIN_USER=admin
GRAFANA_ADMIN_PASSWORD=ChangeMe_StrongPass123!
PG_PASSWORD=postgres
```

---

## 4. Create `prometheus.yml`
```bash
nano ~/monitoring/prometheus.yml
```
```yaml
global:
  scrape_interval: 15s
  evaluation_interval: 15s

scrape_configs:
  # 1. Server Infrastructure (CPU, RAM, Disk, Network, Uptime)
  - job_name: 'node-exporter'
    static_configs:
      - targets: ['host.docker.internal:9100']
        labels:
          server: 'central-server'
          category: 'infra'

  # 2. Website / API Availability & SSL Expiry (Blackbox)
  - job_name: 'blackbox-health'
    metrics_path: /probe
    params:
      module: [http_2xx]
    static_configs:
      - targets:
          - https://your-app-domain.com/health
        labels:
          server: 'central-server'
          app: 'main-app'
          category: 'app'
    relabel_configs:
      - source_labels: [__address__]
        target_label: __param_target
      - source_labels: [__param_target]
        target_label: instance
      - target_label: __address__
        replacement: host.docker.internal:9115
```

---

## 5. Create `alloy-config.alloy`
Collects Docker container logs, Nginx logs, and Linux system logs, and automatically tags `level` (`info`, `warn`, `error`):

```bash
nano ~/monitoring/alloy-config.alloy
```
```hcl
discovery.docker "containers" {
  host = "unix:///var/run/docker.sock"
}

discovery.relabel "docker_labels" {
  targets = discovery.docker.containers.targets

  rule {
    source_labels = ["__meta_docker_container_name"]
    regex         = "/(.*)"
    target_label  = "service"
  }

  rule {
    target_label = "server"
    replacement  = "central-server"
  }
}

loki.source.docker "containers" {
  host       = "unix:///var/run/docker.sock"
  targets    = discovery.relabel.docker_labels.output
  forward_to = [loki.process.detect_level.receiver]
}

local.file_match "system_logs" {
  path_targets = [
    {"__path__" = "/var/log/syslog", "service" = "system-syslog", "server" = "central-server"},
    {"__path__" = "/var/log/auth.log", "service" = "system-auth", "server" = "central-server"},
    {"__path__" = "/var/log/nginx/access.log", "service" = "nginx-access", "server" = "central-server"},
    {"__path__" = "/var/log/nginx/error.log", "service" = "nginx-error", "server" = "central-server"},
  ]
}

loki.source.file "system_logs" {
  targets    = local.file_match.system_logs.targets
  forward_to = [loki.process.detect_level.receiver]
}

loki.process "detect_level" {
  stage.static_labels {
    values = {
      level = "info",
    }
  }

  stage.match {
    selector = "{service=\"nginx-access\"} |~ \"\\\" (4[0-9]{2}) \""
    stage.static_labels { values = { level = "warn" } }
  }

  stage.match {
    selector = "{service=\"nginx-access\"} |~ \"\\\" (5[0-9]{2}) \""
    stage.static_labels { values = { level = "error" } }
  }

  stage.match {
    selector = "{service!=\"nginx-access\"} |~ \"(?i)(warn|warning)\""
    stage.static_labels { values = { level = "warn" } }
  }

  stage.match {
    selector = "{service!=\"nginx-access\"} |~ \"(?i)(error|exception|fatal|failed)\""
    stage.static_labels { values = { level = "error" } }
  }

  forward_to = [loki.write.local_loki.receiver]
}

loki.write "local_loki" {
  endpoint {
    url = "http://loki:3100/loki/api/v1/push"
  }
}
```

---

## 6. Create `docker-compose.yml`
Includes `restart: unless-stopped`, strict `mem_limit` / `cpus`, persistent volumes, and `127.0.0.1:` port bindings for security:

```bash
nano ~/monitoring/docker-compose.yml
```
```yaml
services:
  prometheus:
    image: prom/prometheus:latest
    container_name: mon-prometheus
    restart: unless-stopped
    mem_limit: 256m
    cpus: 0.5
    command:
      - '--config.file=/etc/prometheus/prometheus.yml'
      - '--storage.tsdb.path=/prometheus'
      - '--storage.tsdb.retention.time=15d'
    volumes:
      - ./prometheus.yml:/etc/prometheus/prometheus.yml:ro
      - prometheus-data:/prometheus
    ports:
      - "127.0.0.1:9090:9090"
    extra_hosts:
      - "host.docker.internal:host-gateway"

  grafana:
    image: grafana/grafana:latest
    container_name: mon-grafana
    restart: unless-stopped
    mem_limit: 256m
    cpus: 0.5
    ports:
      - "127.0.0.1:3001:3000"
    environment:
      - GF_SECURITY_ADMIN_USER=${GRAFANA_ADMIN_USER}
      - GF_SECURITY_ADMIN_PASSWORD=${GRAFANA_ADMIN_PASSWORD}
      - GF_USERS_ALLOW_SIGN_UP=false
      - GF_SERVER_ROOT_URL=https://monitoring.yourdomain.com
    volumes:
      - grafana-data:/var/lib/grafana
    depends_on:
      - prometheus
      - loki

  node-exporter:
    image: prom/node-exporter:latest
    container_name: mon-node-exporter
    restart: unless-stopped
    mem_limit: 64m
    cpus: 0.25
    pid: host
    network_mode: host
    command:
      - '--path.rootfs=/host'
    volumes:
      - /:/host:ro,rslave

  blackbox-exporter:
    image: prom/blackbox-exporter:latest
    container_name: mon-blackbox
    restart: unless-stopped
    mem_limit: 64m
    cpus: 0.25
    network_mode: host

  loki:
    image: grafana/loki:latest
    container_name: mon-loki
    restart: unless-stopped
    mem_limit: 256m
    cpus: 0.5
    # Use 3105:3100 if 3100 is already used; bind to 0.0.0.0 if remote Alloy servers push logs (protect via UFW/AWS SG)
    ports:
      - "3105:3100"
    volumes:
      - loki-data:/loki
    command: -config.file=/etc/loki/local-config.yaml

  alloy:
    image: grafana/alloy:latest
    container_name: mon-alloy
    restart: unless-stopped
    mem_limit: 128m
    cpus: 0.25
    ports:
      - "127.0.0.1:12345:12345"
    volumes:
      - ./alloy-config.alloy:/etc/alloy/config.alloy:ro
      - /var/run/docker.sock:/var/run/docker.sock:ro
      - /var/log:/var/log:ro
    command: run --server.http.listen-addr=0.0.0.0:12345 /etc/alloy/config.alloy
    depends_on:
      - loki

volumes:
  prometheus-data:
  grafana-data:
  loki-data:
```

---

## 7. Start & Verify Stack
```bash
cd ~/monitoring
docker compose up -d
docker compose ps
sleep 15
curl -s http://127.0.0.1:9090/api/v1/targets | grep -o '"health":"[^"]*"'
```
All targets should report `"health":"up"`.

---

## 8. Expose Grafana (Choose One)

### Option A: Domain + Nginx + Free SSL (Recommended)
Ensure DNS `A` record for `monitoring.yourdomain.com` points to your server's Public IP:
```bash
sudo nano /etc/nginx/sites-available/monitoring.yourdomain.com
```
```nginx
server {
    listen 80;
    server_name monitoring.yourdomain.com;

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```
```bash
sudo ln -s /etc/nginx/sites-available/monitoring.yourdomain.com /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d monitoring.yourdomain.com
```

### Option B: SSH Tunnel (Zero Public Exposure)
Run on your local PC:
```bash
ssh -i "your-key.pem" -L 4000:127.0.0.1:3001 -L 9091:127.0.0.1:9090 ubuntu@<SERVER_PUBLIC_IP>
```
Open `http://localhost:4000` in your browser.

---

## 9. Configure Grafana (Datasources, Variables, Panels & Alerts)
1. **Add Data Sources (`Connections → Data sources`):**
   - **Prometheus:** `http://prometheus:9090` → **Save & test**
   - **Loki:** `http://loki:3100` → **Save & test**
2. **Dashboard Variables (`Settings ⚙️ → Variables`):**
   - `server` (`Query`, `loki`, `Label values`: `server`, Multi-value + Include All)
   - `service` (`Query`, `loki`, `Label values`: `service`, Multi-value + Include All)
   - `level` (`Query`, `loki`, `Label values`: `level`, Multi-value + Include All)
   - `search` (`Text box`, default empty)
3. **Core Panels (all filterable by `$server`):**
   - **API Health (`Stat`):** `probe_success{job="blackbox-health", server=~"$server"}` (`1`=UP Green, `0`=DOWN Red)
   - **CPU Usage % (`Gauge`):** `100 - (avg by(server) (rate(node_cpu_seconds_total{mode="idle", server=~"$server"}[1m])) * 100)`
   - **RAM Used % (`Gauge`):** `(1 - (node_memory_MemAvailable_bytes{server=~"$server"} / node_memory_MemTotal_bytes{server=~"$server"})) * 100`
   - **Disk Used % (`Gauge`):** `(1 - (node_filesystem_avail_bytes{mountpoint="/", server=~"$server"} / node_filesystem_size_bytes{mountpoint="/", server=~"$server"})) * 100`
   - **Server Uptime (`Stat`):** `time() - node_boot_time_seconds{server=~"$server"}` (Unit: `duration (s)`)
   - **Network Traffic (`Time series`):**
     - `sum by(server) (rate(node_network_receive_bytes_total{device!~"lo|veth.*|docker.*|br-.*", server=~"$server"}[1m]))`
     - `sum by(server) (rate(node_network_transmit_bytes_total{device!~"lo|veth.*|docker.*|br-.*", server=~"$server"}[1m]))`
   - **Live Logs (`Logs`, Order: `Newest first`):**
     `{server=~"$server", service=~"$service", level=~"$level", service!~"mon-.*"} != "monitoring.yourdomain.com" |= "$search"`
4. **Alerts & Channel Routing (`Alerting`):**
   - **Contact Points:** Create one per Slack/Discord channel (`alerts-infra`, `alerts-app`, `alerts-db`), keep `Disable resolved message` unchecked.
   - **Notification Policies:** Set Default policy `Group wait = 10s`, `Group interval = 30s`, `Repeat interval = 1h`. Add child policies matching `server` + `category` / `app`.
   - **Alert Rules:** Set `No data = Normal` on CPU/RAM/Disk/SSL/Loki Spike rules (keep `Alerting` on Server/App/DB Down).
