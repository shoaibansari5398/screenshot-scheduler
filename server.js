const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const cron = require('node-cron');
const { v4: uuidv4 } = require('uuid');
const puppeteer = require('puppeteer');

const app = express();
const PORT = process.env.PORT || 3000;
const SCREENSHOT_DIR = process.env.SCREENSHOT_DIR || path.join(__dirname, 'screenshots');

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/screenshots', express.static(SCREENSHOT_DIR));

// Ensure screenshot directory exists
if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

// In-memory job storage (persist to file in production)
const jobsFile = path.join(__dirname, 'jobs.json');
let jobs = [];

// Load jobs from file
function loadJobs() {
  try {
    if (fs.existsSync(jobsFile)) {
      jobs = JSON.parse(fs.readFileSync(jobsFile, 'utf8'));
    }
  } catch (err) {
    console.error('Error loading jobs:', err);
    jobs = [];
  }
}

// Save jobs to file
function saveJobs() {
  fs.writeFileSync(jobsFile, JSON.stringify(jobs, null, 2));
}

// Active cron tasks
const activeTasks = new Map();

// Puppeteer capture function
async function captureScreenshot(job) {
  const { id, url, width, height } = job;
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `screenshot-${id}-${timestamp}.png`;
  const filepath = path.join(SCREENSHOT_DIR, filename);

  let browser = null;
  try {
    console.log(`[${new Date().toISOString()}] Capturing screenshot for ${url}...`);
    
    browser = await puppeteer.launch({
      headless: 'new',
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu'
      ]
    });

    const page = await browser.newPage();
    await page.setViewport({ width: width || 1280, height: height || 720 });
    await page.goto(url, { waitUntil: 'networkidle0', timeout: 30000 });
    await page.screenshot({ path: filepath, fullPage: false });

    // Update job with latest screenshot info
    const jobIndex = jobs.findIndex(j => j.id === id);
    if (jobIndex !== -1) {
      jobs[jobIndex].lastCapture = new Date().toISOString();
      jobs[jobIndex].lastScreenshot = filename;
      saveJobs();
    }

    console.log(`Screenshot saved: ${filename}`);
    return { success: true, filename };
  } catch (error) {
    console.error(`Error capturing screenshot for ${url}:`, error.message);
    return { success: false, error: error.message };
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

// Start cron job for a task
function startCronJob(job) {
  if (activeTasks.has(job.id)) {
    activeTasks.get(job.id).stop();
  }

  const task = cron.schedule(job.cronExpression, () => {
    captureScreenshot(job);
  });

  activeTasks.set(job.id, task);
  console.log(`Started cron job for: ${job.url} with schedule: ${job.cronExpression}`);
}

// Stop cron job
function stopCronJob(jobId) {
  if (activeTasks.has(jobId)) {
    activeTasks.get(jobId).stop();
    activeTasks.delete(jobId);
    console.log(`Stopped cron job: ${jobId}`);
  }
}

// Restore jobs on startup
function restoreJobs() {
  jobs.forEach(job => {
    if (job.active && job.cronExpression) {
      try {
        if (cron.validate(job.cronExpression)) {
          startCronJob(job);
        } else {
          console.warn(`Invalid cron expression for job ${job.id}: ${job.cronExpression}`);
        }
      } catch (err) {
        console.error(`Error restoring job ${job.id}:`, err);
      }
    }
  });
}

// API Routes

// Get all jobs
app.get('/api/jobs', (req, res) => {
  res.json(jobs);
});

// Create new job
app.post('/api/jobs', async (req, res) => {
  const { url, cronExpression, width, height, name } = req.body;

  if (!url || !cronExpression) {
    return res.status(400).json({ error: 'URL and cron expression are required' });
  }

  if (!cron.validate(cronExpression)) {
    return res.status(400).json({ error: 'Invalid cron expression' });
  }

  const job = {
    id: uuidv4(),
    name: name || url,
    url,
    cronExpression,
    width: width || 1280,
    height: height || 720,
    active: true,
    createdAt: new Date().toISOString(),
    lastCapture: null,
    lastScreenshot: null
  };

  jobs.push(job);
  saveJobs();
  startCronJob(job);

  // Take initial screenshot
  captureScreenshot(job);

  res.status(201).json(job);
});

// Update job
app.put('/api/jobs/:id', (req, res) => {
  const { id } = req.params;
  const { name, url, cronExpression, width, height, active } = req.body;

  const jobIndex = jobs.findIndex(j => j.id === id);
  if (jobIndex === -1) {
    return res.status(404).json({ error: 'Job not found' });
  }

  const job = jobs[jobIndex];

  // Update fields
  if (name) job.name = name;
  if (url) job.url = url;
  if (width) job.width = width;
  if (height) job.height = height;

  // Handle cron expression changes
  if (cronExpression && cronExpression !== job.cronExpression) {
    if (!cron.validate(cronExpression)) {
      return res.status(400).json({ error: 'Invalid cron expression' });
    }
    job.cronExpression = cronExpression;
    if (active !== false) {
      startCronJob(job);
    }
  }

  // Handle active state
  if (typeof active === 'boolean') {
    if (active) {
      startCronJob(job);
    } else {
      stopCronJob(job.id);
    }
    job.active = active;
  }

  saveJobs();
  res.json(job);
});

// Delete job
app.delete('/api/jobs/:id', (req, res) => {
  const { id } = req.params;
  const jobIndex = jobs.findIndex(j => j.id === id);

  if (jobIndex === -1) {
    return res.status(404).json({ error: 'Job not found' });
  }

  stopCronJob(id);
  jobs.splice(jobIndex, 1);
  saveJobs();

  res.json({ success: true });
});

// Trigger immediate capture
app.post('/api/capture/:id', async (req, res) => {
  const { id } = req.params;
  const job = jobs.find(j => j.id === id);

  if (!job) {
    return res.status(404).json({ error: 'Job not found' });
  }

  const result = await captureScreenshot(job);
  res.json(result);
});

// Get all screenshots
app.get('/api/screenshots', (req, res) => {
  fs.readdir(SCREENSHOT_DIR, (err, files) => {
    if (err) {
      return res.json([]);
    }
    
    const screenshots = files
      .filter(f => f.endsWith('.png'))
      .map(filename => {
        const filepath = path.join(SCREENSHOT_DIR, filename);
        const stats = fs.statSync(filepath);
        return {
          filename,
          url: `/screenshots/${filename}`,
          createdAt: stats.mtime.toISOString(),
          size: stats.size
        };
      })
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    res.json(screenshots);
  });
});

// Delete screenshot
app.delete('/api/screenshots/:filename', (req, res) => {
  const { filename } = req.params;
  const filepath = path.join(SCREENSHOT_DIR, filename);

  if (!fs.existsSync(filepath)) {
    return res.status(404).json({ error: 'Screenshot not found' });
  }

  fs.unlinkSync(filepath);
  res.json({ success: true });
});

// Initialize
loadJobs();
restoreJobs();

app.listen(PORT, () => {
  console.log(`Screenshot Scheduler running on http://localhost:${PORT}`);
});
