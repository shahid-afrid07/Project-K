# Project K Deployment Guide

## Architecture Overview

```
┌─────────────────┐     ┌─────────────────┐
│   Frontend      │     │   Backend       │
│   (React/Vite)  │────▶│   (FastAPI)     │
│   Port 5177     │     │   Port 8000     │
└─────────────────┘     └────────┬────────┘
                                 │
                    ┌────────────┴────────────┐
                    ▼                         ▼
            ┌─────────────┐           ┌─────────────┐
            │  SQLite DB  │           │ Local LLM   │
            │ (tickets.db)│           │ qwen2.5:3b  │
            └─────────────┘           └─────────────┘
```

---

## Option 1: Docker Compose (Recommended)

### 1. Create `docker-compose.yml`

```yaml
version: '3.8'

services:
  backend:
    build: ./backend
    ports:
      - "8000:8000"
    volumes:
      - ./backend:/app
      - ./backend/models:/app/models  # For GGUF model
      - ./data:/app/data              # Persistent SQLite
    environment:
      - DATABASE_URL=sqlite:///./data/tickets.db
      - MODEL_PATH=/app/models/qwen2.5-3b-instruct-q4_k_m.gguf
      - PYTHONUNBUFFERED=1
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:8000/api/health"]
      interval: 30s
      timeout: 10s
      retries: 3

  frontend:
    build: ./frontend
    ports:
      - "3000:80"
    depends_on:
      - backend
    environment:
      - VITE_API_URL=http://localhost:8000
    restart: unless-stopped

volumes:
  data:
```

### 2. Create `backend/Dockerfile`

```dockerfile
FROM python:3.13-slim

WORKDIR /app

# System deps for llama-cpp-python
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    cmake \
    libopenblas-dev \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Create data directory
RUN mkdir -p /app/data /app/models

EXPOSE 8000

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
```

### 3. Create `frontend/Dockerfile`

```dockerfile
FROM node:22-alpine AS builder

WORKDIR /app
COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM nginx:alpine
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
```

### 4. Create `frontend/nginx.conf`

```nginx
server {
    listen 80;
    server_name localhost;
    root /usr/share/nginx/html;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location /api/ {
        proxy_pass http://backend:8000/;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_read_timeout 300s;
        proxy_send_timeout 300s;
    }

    location /api/emails/upload/progress/ {
        proxy_pass http://backend:8000/;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_cache off;
        proxy_buffering off;
        proxy_read_timeout 3600s;
    }
}
```

### 5. Deploy

```bash
# Place your GGUF model in backend/models/
cp /path/to/qwen2.5-3b-instruct-q4_k_m.gguf backend/models/

# Build and start
docker-compose up -d --build

# Check logs
docker-compose logs -f

# Access
# Frontend: http://localhost:3000
# Backend API: http://localhost:8000
```

---

## Option 2: Manual Production Deploy

### Backend (Systemd Service)

```bash
# 1. Create virtual environment
cd /opt/project-k/backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

# 2. Download model
mkdir -p models
wget -O models/qwen2.5-3b-instruct-q4_k_m.gguf \
  "https://huggingface.co/bartowski/Qwen2.5-3B-Instruct-GGUF/resolve/main/Qwen2.5-3B-Instruct-Q4_K_M.gguf"

# 3. Create systemd service
sudo tee /etc/systemd/system/project-k-backend.service << 'EOF'
[Unit]
Description=Project K Backend
After=network.target

[Service]
Type=exec
User=www-data
WorkingDirectory=/opt/project-k/backend
Environment=PATH=/opt/project-k/backend/venv/bin
Environment=MODEL_PATH=/opt/project-k/backend/models/qwen2.5-3b-instruct-q4_k_m.gguf
Environment=DATABASE_URL=sqlite:///./data/tickets.db
ExecStart=/opt/project-k/backend/venv/bin/uvicorn main:app --host 0.0.0.0 --port 8000 --workers 4
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF

# 4. Enable and start
sudo systemctl daemon-reload
sudo systemctl enable --now project-k-backend
sudo systemctl status project-k-backend
```

### Frontend (Nginx Static)

```bash
# 1. Build
cd /opt/project-k/frontend
npm ci
npm run build

# 2. Configure nginx
sudo tee /etc/nginx/sites-available/project-k << 'EOF'
server {
    listen 80;
    server_name your-domain.com;
    root /opt/project-k/frontend/dist;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location /api/ {
        proxy_pass http://localhost:8000/;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;

        # SSE support
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
        proxy_buffering off;
        proxy_cache off;
    }
}
EOF

sudo ln -s /etc/nginx/sites-available/project-k /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

---

## Option 3: Cloud Deployments

### Railway / Render / Fly.io

**Backend** (Dockerfile as above):
```bash
# railway.toml or render.yaml
# Set env vars:
# - MODEL_PATH=/app/models/qwen2.5-3b-instruct-q4_k_m.gguf
# - DATABASE_URL=postgresql://...  # Use PostgreSQL in production
```

**Frontend** (Static site):
```bash
# Build command: npm run build
# Output directory: dist
# Environment: VITE_API_URL=https://your-backend.railway.app
```

### PostgreSQL Migration (Production)

Update `backend/database.py`:
```python
# Replace SQLite with PostgreSQL
DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://user:pass@host/db")

engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,
    pool_recycle=3600,
    connect_args={"sslmode": "require"} if "postgresql" in DATABASE_URL else {}
)
```

---

## Required Files Checklist

```
project-k/
├── backend/
│   ├── models/
│   │   └── qwen2.5-3b-instruct-q4_k_m.gguf   # ← YOU MUST PROVIDE
│   ├── requirements.txt
│   ├── Dockerfile
│   └── main.py
├── frontend/
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── package.json
│   └── vite.config.js
├── docker-compose.yml
└── DEPLOYMENT.md
```

---

## Model Download

```bash
# Option 1: Hugging Face (recommended)
wget -O backend/models/qwen2.5-3b-instruct-q4_k_m.gguf \
  "https://huggingface.co/bartowski/Qwen2.5-3B-Instruct-GGUF/resolve/main/Qwen2.5-3B-Instruct-Q4_K_M.gguf"

# Option 2: Ollama (if available)
ollama pull qwen2.5:3b
# Then use ollama API instead of llama-cpp-python
```

---

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `DATABASE_URL` | `sqlite:///./data/tickets.db` | Database connection |
| `MODEL_PATH` | `./models/qwen2.5-3b-instruct-q4_k_m.gguf` | GGUF model path |
| `VITE_API_URL` | `http://localhost:8000` | Frontend → Backend URL |
| `PORT` | `8000` | Backend port |

---

## Health Checks

```bash
# Backend
curl http://localhost:8000/api/health
# {"api":"ok","ollama":true,"qwen_model":"qwen2.5:3b","qwen_available":true}

# Frontend
curl http://localhost:3000/
# Returns index.html

# SSE Test
curl -N http://localhost:8000/api/emails/upload/progress/JOB_ID
# Returns SSE stream
```

---

## Backup Strategy

```bash
# SQLite backup (run via cron)
sqlite3 data/tickets.db ".backup backups/tickets_$(date +%F).db"

# Or for PostgreSQL
pg_dump $DATABASE_URL > backups/tickets_$(date +%F).sql
```

---

## Troubleshooting

| Issue | Solution |
|-------|----------|
| Model not loading | Check `MODEL_PATH` exists, verify GGUF format |
| SSE not working | Disable nginx proxy buffering for `/progress/` |
| CORS errors | Ensure frontend `VITE_API_URL` matches backend |
| High memory | Reduce uvicorn workers, use smaller model (Q3_K_M) |
| DB locked | Use PostgreSQL in production, not SQLite |
