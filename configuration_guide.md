Naye server (ubuntu@ip-172-31-81-156) par monitoring lagane se pehle yeh pre-flight check command chala kar output bhej dein:

bash
cat /etc/os-release | grep PRETTY_NAME
free -h && df -h /
ss -tulpn | grep LISTEN
docker --version 2>/dev/null; docker compose version 2>/dev/null
docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}" 2>/dev/null
pm2 list 2>/dev/null
curl -s ifconfig.me; echo ""

Is se humein 10 second mein pata chal jayega:

RAM & Disk kitni available hai (resource limits ke liye)
Kaunse ports already use ho rahe hain (clash se bachne ke liye)
Kaunsi apps / DBs chal rahi hain (Docker, PM2, Postgres/MySQL/Redis)
OS & Docker version
