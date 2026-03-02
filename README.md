# Screenshot Scheduler

A Node.js web application for scheduled webpage screenshots using Puppeteer.

## Features
- Specify URLs to capture
- Set schedules using cron expressions
- Configure screenshot dimensions (width, height)
- View and manage captured screenshots

## Tech Stack
- **Backend:** Node.js + Express
- **Screenshot Engine:** Puppeteer
- **Scheduling:** node-cron
- **Frontend:** HTML/CSS/Vanilla JS

## Project Structure
```
screenshot-scheduler/
├── screenshots/          # Captured screenshots stored here
├── public/
│   ├── index.html       # Main UI
│   ├── style.css        # Styles
│   └── app.js           # Frontend logic
├── config.json          # App configuration
├── scheduler.js         # Core scheduling logic
├── server.js            # Express server
└── package.json
```

## Installation

```bash
# Install dependencies
npm install express puppeteer node-cron cors
```

## Usage

```bash
# Start the server
node server.js
```

Then open http://localhost:3000 in your browser.

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/jobs` | List all screenshot jobs |
| POST | `/api/jobs` | Create a new screenshot job |
| DELETE | `/api/jobs/:id` | Delete a job |
| GET | `/api/screenshots` | List all captured screenshots |
| GET | `/screenshots/:filename` | Serve screenshot files |
| POST | `/api/capture/:id` | Trigger immediate capture |

## Cron Expression Examples

| Expression | Schedule |
|------------|----------|
| `* * * * *` | Every minute |
| `0 * * * *` | Every hour |
| `0 9 * * *` | Daily at 9:00 AM |
| `0 9 * * 1` | Every Monday at 9:00 AM |
| `0 */6 * * *` | Every 6 hours |

## Deployment

### Local Deployment
```bash
# Run in background
node server.js &

# Or use PM2 for production
npm install -g pm2
pm2 start server.js
```

### Docker Deployment

1. Create Dockerfile:
```dockerfile
FROM node:18-alpine

WORKDIR /app

# Install dependencies
COPY package*.json ./
RUN npm install

# Install Chrome dependencies for Puppeteer
RUN apk add --no-cache \
    chromium \
    chromium-chromedriver \
    ca-certificates \
    fonts-freefont-ttf

# Copy app
COPY . .

# Create screenshots directory
RUN mkdir -p screenshots

EXPOSE 3000

CMD ["node", "server.js"]
```

2. Build and run:
```bash
docker build -t screenshot-scheduler .
docker run -d -p 3000:3000 -v $(pwd)/screenshots:/app/screenshots screenshot-scheduler
```

### Production with PM2

```bash
# Install PM2
npm install -g pm2

# Start the app
pm2 start server.js

# Auto-restart on reboot
pm2 startup
pm2 save
```

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| PORT | 3000 | Server port |
| SCREENSHOT_DIR | ./screenshots | Screenshot storage directory |

### Nginx Reverse Proxy

```nginx
server {
    listen 80;
    server_name your-domain.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
    }
}
```
