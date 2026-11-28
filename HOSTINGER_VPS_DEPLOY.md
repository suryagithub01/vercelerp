# Deploying VERALICA ERP on Hostinger KVM VPS (Ubuntu 24.04)

This guide deploys **VERALICA ERP** (Full-Stack Node.js + SQLite/Postgres + 50 GB+ SSD Logo Uploads + Real-Time SSE + Free HTTPS SSL) on a Hostinger KVM VPS.

---

## Step 1 — Buy & Set Up Hostinger KVM VPS
1. In Hostinger, purchase **KVM 1** (or KVM 2) and choose **Ubuntu 24.04 LTS** as the OS.
2. Set a strong root password and note your **VPS IP Address** (e.g., `123.45.67.89`).

## Step 2 — Point Your Domain to the VPS (Hostinger DNS Zone)
1. Go to **Hostinger → Domains → Manage → DNS / Nameservers**.
2. Add an **A Record**:
   - **Type**: `A`
   - **Name**: `erp` *(creates `erp.veralica.com`; use `@` for root domain)*
   - **Points to**: `<YOUR_VPS_IP>`
   - **TTL**: `14400` (or default)

## Step 3 — Connect to Your VPS & Install Node.js, PM2 & Nginx
Open PowerShell on Windows and SSH into your VPS:
```bash
ssh root@YOUR_VPS_IP
```

Run these commands on the VPS:
```bash
# 1. Update system & install Node.js 22 + Nginx + Certbot (Free SSL)
apt update && apt upgrade -y
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt install -y nodejs nginx certbot python3-certbot-nginx git
npm install -g pm2

# 2. Clone your GitHub repository
mkdir -p /var/www
cd /var/www
git clone https://github.com/YOUR-USERNAME/YOUR-REPO.git veralica-erp
cd /var/www/veralica-erp

# 3. Install dependencies & build the React frontend
npm install --legacy-peer-deps
npm --prefix server install --legacy-peer-deps
npm --prefix client install --legacy-peer-deps
npm --prefix client run build
```

## Step 4 — Start VERALICA ERP 24/7 with PM2
```bash
cd /var/www/veralica-erp
PORT=4000 JWT_SECRET="change-this-to-a-strong-random-secret" pm2 start server/index.js --name veralica-erp
pm2 save
pm2 startup
```
Verify it is running:
```bash
curl http://localhost:4000/api/health
```

## Step 5 — Configure Nginx Reverse Proxy (`erp.veralica.com`)
Create the Nginx site config:
```bash
cat <<'EOF' > /etc/nginx/sites-available/veralica-erp
server {
    listen 80;
    server_name erp.veralica.com;

    client_max_body_size 10M;

    location / {
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection '';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_buffering off;
        proxy_cache off;
    }
}
EOF

ln -s /etc/nginx/sites-available/veralica-erp /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx
```
*(Notice `proxy_buffering off;` — this keeps real-time SSE live sync working instantaneously!)*

## Step 6 — Enable Free HTTPS SSL Certificate
```bash
certbot --nginx -d erp.veralica.com
```
Follow the 2 prompts (enter your email, agree to terms). Certbot automatically configures HTTPS and auto-renews your SSL every 90 days!

## Step 7 — Future Updates (Anytime You Push to GitHub)
```bash
cd /var/www/veralica-erp
git pull
npm --prefix client run build
pm2 restart veralica-erp
```
