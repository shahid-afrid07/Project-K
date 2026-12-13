#!/bin/bash
# Project K - Deploy to projectk.sbs
# Run this on your production server

set -e

echo "🚀 Deploying Project K to projectk.sbs"

# 1. Check requirements
command -v docker >/dev/null 2>&1 || { echo "❌ Docker not installed"; exit 1; }
command -v docker-compose >/dev/null 2>&1 || { echo "❌ Docker Compose not installed"; exit 1; }

# 2. Download model if not present
MODEL_PATH="./backend/models/qwen2.5-3b-instruct-q4_k_m.gguf"
if [ ! -f "$MODEL_PATH" ]; then
    echo "📥 Downloading qwen2.5:3b GGUF model (~2GB)..."
    mkdir -p ./backend/models
    wget -O "$MODEL_PATH" \
      "https://huggingface.co/bartowski/Qwen2.5-3B-Instruct-GGUF/resolve/main/Qwen2.5-3B-Instruct-Q4_K_M.gguf"
    echo "✅ Model downloaded"
else
    echo "✅ Model already exists"
fi

# 3. Create certbot directories
mkdir -p ./certbot/conf ./certbot/www

# 4. Stop existing containers
echo "🛑 Stopping existing containers..."
docker-compose down

# 5. Build and start
echo "🔨 Building and starting containers..."
docker-compose up -d --build

# 6. Wait for backend to be healthy
echo "⏳ Waiting for backend health check..."
for i in {1..30}; do
    if curl -sf http://localhost:8000/api/health >/dev/null 2>&1; then
        echo "✅ Backend healthy"
        break
    fi
    sleep 2
done

# 7. Get SSL certificate (first time only)
if [ ! -d "./certbot/conf/live/projectk.sbs" ]; then
    echo "🔐 Obtaining SSL certificate for projectk.sbs..."
    docker-compose run --rm certbot certonly \
        --webroot -w /var/www/certbot \
        -d projectk.sbs -d www.projectk.sbs \
        --email admin@projectk.sbs \
        --agree-tos --no-eff-email --force-renewal

    # Reload nginx with certs
    docker-compose exec frontend nginx -s reload
    echo "✅ SSL certificate obtained"
fi

# 8. Final health check
echo "🏥 Final health checks..."
sleep 5

if curl -sf https://projectk.sbs/api/health >/dev/null 2>&1; then
    echo "✅ HTTPS API working"
else
    echo "⚠️  HTTPS check failed (may need DNS propagation)"
fi

echo ""
echo "🎉 Deployment complete!"
echo "   Frontend: https://projectk.sbs"
echo "   API:      https://projectk.sbs/api/health"
echo ""
echo "📋 Useful commands:"
echo "   docker-compose logs -f        # View logs"
echo "   docker-compose ps             # Check status"
echo "   docker-compose down           # Stop all"