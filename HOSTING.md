# Hosting Project K for Judges on projectk.sbs

## Quick Answer

You need a **VPS/Cloud Server** with a public IP, then point your domain to it.

---

## Option 1: Cheap VPS (Recommended for Hackathon)

| Provider | Cost/Month | Specs | Best For |
|----------|------------|-------|----------|
| **DigitalOcean** | $6-12 | 1-2 GB RAM, 1 vCPU | Simple, reliable |
| **Linode/Akamai** | $5-10 | 1-2 GB RAM, 1 vCPU | Good performance |
| **Vultr** | $6-12 | 1-2 GB RAM, 1 vCPU | Global locations |
| **Hetzner** | €4-8 | 2-4 GB RAM, 2 vCPU | Best value (EU) |
| **AWS Lightsail** | $5-10 | 1-2 GB RAM, 1 vCPU | AWS ecosystem |

### Minimum Specs
- **RAM**: 2 GB (model + Python + Node)
- **CPU**: 1-2 vCPU
- **Disk**: 10 GB (model + DB + Docker)
- **OS**: Ubuntu 22.04/24.04 LTS

---

## Step-by-Step: DigitalOcean Example

### 1. Create Droplet
```bash
# In DigitalOcean dashboard:
# - Image: Ubuntu 24.04 LTS
# - Plan: Basic → Regular Intel → $12/mo (2 GB RAM, 1 vCPU, 50 GB SSD)
# - Datacenter: Near your judges (NYC, SFO, LON, SGP, BLR)
# - Authentication: SSH Key (add your ~/.ssh/id_ed25519.pub)
# - Hostname: projectk
```

### 2. Point DNS
```
In your domain registrar (where you bought projectk.sbs):
Add A record:  @   →  YOUR_DROPLET_IP
Add A record:  www →  YOUR_DROPLET_IP
```
Wait 1-5 minutes for propagation.

### 3. Deploy
```bash
# SSH to your droplet
ssh root@YOUR_DROPLET_IP

# Install Docker
curl -fsSL https://get.docker.com | sh
apt update && apt install -y docker-compose-plugin git

# Clone your repo
cd /opt
git clone https://github.com/YOUR_USERNAME/project-k.git
cd project-k

# Run deploy
./deploy.sh
```

### 4. Verify
```bash
# Check it works
curl https://projectk.sbs/api/health
# {"api":"ok","ollama":true,"qwen_model":"qwen2.5:3b","qwen_available":true}

# Open in browser
# https://projectk.sbs
```

---

## Option 2: Free Tier (If Budget $0)

### Oracle Cloud Free Tier (Best Free Option)
- **Always Free**: 4 ARM CPUs, 24 GB RAM, 200 GB storage
- **Location**: Multiple regions
- **Catch**: Hard to get approved, ARM architecture (model still works)

### Google Cloud Free Tier
- **e2-micro**: 1 vCPU, 1 GB RAM (too small for model)
- **Credit**: $300 for 90 days

### AWS Free Tier
- **t3.micro**: 1 vCPU, 1 GB RAM (too small)
- **Credit**: Limited

---

## Option 3: Your Own Hardware (If You Have It)

### Laptop/PC as Server (For Local Demo)
```bash
# Install ngrok for public tunnel
ngrok http 3000

# Gives you: https://abc123.ngrok-free.app
# Update DNS: CNAME projectk.sbs → abc123.ngrok-free.app
# (Not ideal for judges - ngrok has rate limits)
```

### Home Server (If Static IP)
- Port forward 80/443 on router
- Dynamic DNS (ddclient) if IP changes
- **Security risk**: Exposes home network

---

## Cost Comparison for 1-Month Hackathon

| Option | Cost | Pros | Cons |
|--------|------|------|------|
| DigitalOcean $12 | $12 | Easy, reliable, fast | Not free |
| Hetzner €8 | ~$9 | Best specs/price | EU only |
| Vultr $6 | $6 | Cheap | Less reliable |
| Oracle Free | $0 | Huge specs | Hard signup, ARM |
| Your laptop + ngrok | $0 | Free | Unreliable, slow |

---

## Security Checklist (Do This!)

```bash
# 1. Firewall (UFW on Ubuntu)
ufw allow 22/tcp    # SSH
ufw allow 80/tcp    # HTTP
ufw allow 443/tcp   # HTTPS
ufw enable

# 2. Fail2ban (block brute force)
apt install -y fail2ban
systemctl enable --now fail2ban

# 3. Non-root user
adduser deploy
usermod -aG docker deploy
# SSH as deploy, not root

# 4. SSH keys only (disable password)
# Edit /etc/ssh/sshd_config:
# PasswordAuthentication no
# PermitRootLogin no
systemctl reload sshd
```

---

## Monitoring (Optional but Good)

```bash
# Add to docker-compose.yml:
  watchtower:
    image: containrrr/watchtower
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock
    command: --interval 300 --cleanup
    restart: unless-stopped

# Auto-updates containers, cleans old images
```

---

## Troubleshooting Judges' Access

| Issue | Fix |
|-------|-----|
| "Site can't be reached" | Check DNS propagated: `dig projectk.sbs` |
| "Connection refused" | Check firewall: `ufw status` |
| "SSL error" | Check certbot logs: `docker-compose logs certbot` |
| "API not working" | Check backend: `docker-compose logs backend` |
| "Model not loading" | Check RAM: `free -h` (need 2GB+) |
| Slow for international judges | Use CDN (Cloudflare free) or pick central region |

---

## Cloudflare (Free Performance + Security)

```bash
# 1. Add domain to Cloudflare
# 2. Change nameservers at registrar to Cloudflare's
# 3. Enable:
#    - SSL/TLS: Full (strict)
#    - Speed: Auto Minify (CSS, JS, HTML)
#    - Caching: Cache Level Standard
#    - Security: Bot Fight Mode
# 4. DNS: Proxy status "Proxied" (orange cloud)
```

This gives you:
- Free DDoS protection
- Global CDN (faster for judges worldwide)
- Free SSL (backup to Let's Encrypt)
- Analytics

---

## Final Checklist Before Judges Access

- [ ] Domain resolves: `dig projectk.sbs` → your IP
- [ ] HTTPS works: `curl -I https://projectk.sbs`
- [ ] API healthy: `curl https://projectk.sbs/api/health`
- [ ] Live upload works: Test CSV upload in UI
- [ ] AI chat responds: Ask "How many tickets?"
- [ ] Mobile responsive: Test on phone
- [ ] Dark mode works: Toggle in UI
- [ ] 2+ GB RAM free: `free -h`
- [ ] SSL auto-renewal: `certbot renew --dry-run`

---

## One-Command Deploy (After Initial Setup)

```bash
# On server, for updates:
cd /opt/project-k
git pull
./deploy.sh
```

---

## Estimated Timeline

| Step | Time |
|------|------|
| Create VPS | 2 min |
| DNS propagation | 1-5 min |
| Docker install | 2 min |
| Model download | 3-5 min |
| Build + deploy | 3-5 min |
| SSL cert | 1 min |
| **Total** | **~15 min** |

---

## Support

If judges report issues:
```bash
# Quick debug
docker-compose ps                    # All running?
docker-compose logs -f backend       # Backend errors?
docker-compose logs -f frontend      # Nginx errors?
free -h                              # Memory OK?
df -h                                # Disk space?
curl localhost:8000/api/health       # Backend direct?
```