# 03 — Validation, Load Testing & Troubleshooting Guide

---

## 1. Validation & Testing Commands

### A. Verify Prometheus Targets & Metrics
```bash
curl -s http://127.0.0.1:9090/api/v1/targets | grep -o '"health":"[^"]*"'
curl -s "http://127.0.0.1:9090/api/v1/query?query=up"
```

### B. Verify Reboot Persistence
On Docker host:
```bash
docker compose ps
```
On native agent host:
```bash
sudo systemctl is-enabled prometheus-node-exporter prometheus-mysqld-exporter alloy
```

### C. Test High CPU Alert (140s Safe Load)
```bash
docker run --rm alpine sh -c 'yes > /dev/null & yes > /dev/null & sleep 140; killall yes'
```

### D. Test High RAM Alert (45s Safe Load)
```bash
docker run --rm --shm-size=10g alpine sh -c "dd if=/dev/zero of=/dev/shm/fill bs=1M count=9000; sleep 45"
```

### E. API Load Testing (`autocannon`)
```bash
npx autocannon -c 50 -d 20 http://localhost:3000/users
```

---

## 2. Common Issues & Exact Fixes

| Issue | Root Cause | Exact Fix |
|---|---|---|
| **Port `3100` already in use** | Another web app uses `127.0.0.1:3100` | Map Loki host port to `3105:3100` in `docker-compose.yml` (internal Docker URL remains `http://loki:3100`). |
| **Blackbox targets `down` in Prometheus** | `blackbox-exporter` is on `network_mode: host`, Prometheus is on bridge | Add `extra_hosts: ["host.docker.internal:host-gateway"]` to `prometheus` and set `replacement: host.docker.internal:9115`. |
| **Network traffic panel empty (`eth0`)** | Container bridge only sees container `eth0`, not host `ens5`/`enX0` | Set `network_mode: host` on `node-exporter` and query `device!~"lo\|veth.*\|docker.*\|br-.*"`. |
| **`mysqld_exporter` v0.15 fails to start** | v0.15 removed `DATA_SOURCE_NAME` env var | Use `/etc/prometheus/mysqld_exporter.cnf` + `ARGS="--config.my-cnf=/etc/prometheus/mysqld_exporter.cnf --collect.info_schema.tables"`. |
| **MySQL DB size shows `Value` instead of DB name** | `mysqld_exporter` uses label `schema`, not `table_schema` | Use `sum by (schema) (mysql_info_schema_table_size{...})` and Legend `{{datname}}{{schema}}`. |
| **Postgres auth fails despite correct password** | Wrong `POSTGRES_USER` (e.g. `pms_owner` vs DB name) or `$` in `.env` | Verify with `docker inspect <pg-container> --format '{{range .Config.Env}}{{println .}}{{end}}'`. |
| **Connection timed out on `9100` / `9104`** | Ubuntu `ufw` or AWS Security Group blocking private IP | Run `sudo ufw allow from <CENTRAL_IP> to any port 9100` + add AWS SG inbound rule. |
| **Grafana `DatasourceNoData` Discord spam** | Default No Data handling is `Alerting`/`NoData` | Set `Alert state if no data or all values are null` to **`Normal`** on CPU/RAM/Disk/SSL/Loki rules. |
| **Recovery (`[RESOLVED]`) alerts delayed** | Default Notification Policy `Group interval` is `5m` | Edit Default Policy: `Group wait = 10s`, `Group interval = 30s`. |
| **Grafana logs flooding Nginx access logs** | Grafana itself runs behind Nginx on same server | Add `!= "monitoring.yourdomain.com"` to Loki log and route queries. |
| **`$server` dropdown doesn't filter metrics** | Prometheus panel queries missing `server=~"$server"` | Add `server=~"$server"` inside `{...}` on all Prometheus & Loki queries. |
