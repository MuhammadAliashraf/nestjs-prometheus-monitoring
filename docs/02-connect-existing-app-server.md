# 02 — Connect an Existing App Server to Central Monitoring (A–Z Guide)

> **Goal:** Connect an existing live application server (running PM2, Docker, Nginx, MySQL, or PostgreSQL) to an **already-running Central Monitoring Server** — with **zero app code changes** and minimal resource usage (`< 80 MB` disk, `< 50 MB` RAM).

---

## 1. Pre-Flight Check on the App Server
Run this on the existing app server (`<APP_SERVER_IP>`) and check connectivity to the Central Server (`<CENTRAL_IP>`):

```bash
cat /etc/os-release | grep PRETTY_NAME
free -h && df -h /
ss -tulpn | grep LISTEN
docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}" 2>/dev/null
pm2 list 2>/dev/null
nc -zv -w 3 <CENTRAL_IP> 22
```

---

## 2. Install Lightweight Native Agents (No Docker Needed)

### A. Install Node Exporter (CPU, RAM, Disk, Network, Uptime)
```bash
sudo apt update && sudo apt install -y prometheus-node-exporter
sudo systemctl enable --now prometheus-node-exporter
curl -s http://127.0.0.1:9100/metrics | head -n 5
```

### B. Install Grafana Alloy (PM2, Nginx, System Logs)
```bash
sudo apt install -y gpg wget
sudo mkdir -p /etc/apt/keyrings/
wget -q -O - https://apt.grafana.com/gpg.key | gpg --dearmor | sudo tee /etc/apt/keyrings/grafana.gpg > /dev/null
echo "deb [signed-by=/etc/apt/keyrings/grafana.gpg] https://apt.grafana.com stable main" | sudo tee /etc/apt/sources.list.d/grafana.list
sudo apt update && sudo apt install -y alloy
sudo usermod -aG adm,ubuntu alloy
```

Create `/etc/alloy/config.alloy` (replace `<SERVER_LABEL>` with e.g. `ams-server` and `<CENTRAL_IP>` with your Central Server's Private IP):
```bash
sudo nano /etc/alloy/config.alloy
```
```hcl
local.file_match "app_logs" {
  path_targets = [
    {"__path__" = "/home/ubuntu/.pm2/logs/*.log", "service" = "pm2-apps", "server" = "<SERVER_LABEL>"},
    {"__path__" = "/var/log/nginx/access.log", "service" = "nginx-access", "server" = "<SERVER_LABEL>"},
    {"__path__" = "/var/log/nginx/error.log", "service" = "nginx-error", "server" = "<SERVER_LABEL>"},
    {"__path__" = "/var/log/syslog", "service" = "system-syslog", "server" = "<SERVER_LABEL>"},
    {"__path__" = "/var/log/auth.log", "service" = "system-auth", "server" = "<SERVER_LABEL>"},
  ]
}

loki.source.file "app_logs" {
  targets    = local.file_match.app_logs.targets
  forward_to = [loki.process.detect_level.receiver]
}

loki.process "detect_level" {
  stage.static_labels {
    values = { level = "info" }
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

  forward_to = [loki.write.central_loki.receiver]
}

loki.write "central_loki" {
  endpoint {
    url = "http://<CENTRAL_IP>:3105/loki/api/v1/push"
  }
}
```
Start & enable Alloy:
```bash
sudo systemctl enable --now alloy
```

---

## 3. Database Exporter Setup (Optional — Choose Your DB)

### Option A: Native MySQL (`prometheus-mysqld-exporter` v0.15+)
1. Create read-only MySQL user:
   ```bash
   sudo mysql -e "CREATE USER IF NOT EXISTS 'mysqld_exporter'@'localhost' IDENTIFIED BY 'MonitorMySQL123'; GRANT PROCESS, REPLICATION CLIENT, SELECT ON *.* TO 'mysqld_exporter'@'localhost'; FLUSH PRIVILEGES;"
   ```
2. Configure `/etc/prometheus/mysqld_exporter.cnf` & `/etc/default/prometheus-mysqld-exporter`:
   ```bash
   sudo apt install -y prometheus-mysqld-exporter
   sudo mkdir -p /etc/prometheus

   sudo tee /etc/prometheus/mysqld_exporter.cnf > /dev/null << 'EOF'
   [client]
   user=mysqld_exporter
   password=MonitorMySQL123
   host=127.0.0.1
   port=3306
   EOF

   sudo chmod 640 /etc/prometheus/mysqld_exporter.cnf
   sudo chown root:prometheus /etc/prometheus/mysqld_exporter.cnf

   sudo tee /etc/default/prometheus-mysqld-exporter > /dev/null << 'EOF'
   ARGS="--config.my-cnf=/etc/prometheus/mysqld_exporter.cnf --collect.info_schema.tables"
   EOF

   sudo systemctl enable --now prometheus-mysqld-exporter
   sudo systemctl restart prometheus-mysqld-exporter
   curl -s http://127.0.0.1:9104/metrics | grep "^mysql_up"
   ```

### Option B: Docker PostgreSQL (`postgres-exporter` on Central/Same Host)
If Postgres is in Docker on an existing Docker network (e.g., `app_default`):
```yaml
  postgres-exporter:
    image: prometheuscommunity/postgres-exporter:latest
    container_name: mon-postgres-exporter
    restart: unless-stopped
    mem_limit: 64m
    cpus: 0.25
    environment:
      - DATA_SOURCE_URI=<postgres-container-name>:5432/<db-name>?sslmode=disable
      - DATA_SOURCE_USER=<db-user>
      - DATA_SOURCE_PASS=${PG_PASSWORD}
    networks:
      - default
      - app_default
```

---

## 4. Firewall (`ufw`) & AWS Security Groups (Private IP Only)

### On App Server (`<APP_SERVER_IP>`):
```bash
sudo ufw allow from <CENTRAL_IP> to any port 9100
sudo ufw allow from <CENTRAL_IP> to any port 9104   # Only if MySQL exporter installed
```
**AWS Security Group (App Server):**
- Inbound `Custom TCP | 9100` | Source: `<CENTRAL_IP>/32`
- Inbound `Custom TCP | 9104` | Source: `<CENTRAL_IP>/32` (if MySQL)

### On Central Server (`<CENTRAL_IP>`):
- **AWS Security Group (Central Server):**
  - Inbound `Custom TCP | 3105` (Loki) | Source: `<APP_SERVER_IP>/32`
- If `ufw` is active on Central Server:
  ```bash
  sudo ufw allow from <APP_SERVER_IP> to any port 3105
  ```

---

## 5. Register New Server in Central `prometheus.yml`
On the **Central Server** (`~/monitoring/prometheus.yml`), add the new server's targets under `node-exporter`, `blackbox-health`, and `mysql` (if applicable):

```yaml
  # Under node-exporter static_configs:
      - targets: ['<APP_SERVER_IP>:9100']
        labels:
          server: '<SERVER_LABEL>'
          category: 'infra'

  # Under blackbox-health static_configs:
      - targets:
          - https://your-app-domain.com
        labels:
          server: '<SERVER_LABEL>'
          app: 'your-app-name'
          category: 'app'

  # New job (if MySQL on App Server):
  - job_name: 'mysql'
    static_configs:
      - targets: ['<APP_SERVER_IP>:9104']
        labels:
          server: '<SERVER_LABEL>'
          app: 'your-app-name'
          category: 'db'
```

Reload Prometheus on the Central Server:
```bash
cd ~/monitoring && docker compose restart prometheus
```

---

## 6. Verify Connection
1. **From Central Server → App Server:**
   ```bash
   curl -I -m 3 http://<APP_SERVER_IP>:9100/metrics
   curl -s http://127.0.0.1:9090/api/v1/targets | grep -o '"health":"[^"]*"'
   ```
2. **From App Server → Central Loki:**
   ```bash
   curl -s -o /dev/null -w "%{http_code}\n" http://<CENTRAL_IP>:3105/ready
   ```
   *(Should return `200`.)*
3. **In Grafana:** Press **F5** to refresh the `server` dropdown — `<SERVER_LABEL>` will appear immediately across all dashboards!
