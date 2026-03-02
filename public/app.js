// API Base URL
const API_BASE = '';

// State
let jobs = [];
let screenshots = [];

// DOM Elements
const jobForm = document.getElementById('jobForm');
const jobsList = document.getElementById('jobsList');
const screenshotsGrid = document.getElementById('screenshotsGrid');
const modal = document.getElementById('screenshotModal');
const modalImg = document.getElementById('modalImage');
const modalCaption = document.getElementById('modalCaption');
const modalClose = document.querySelector('.modal-close');

// Fetch jobs
async function fetchJobs() {
  try {
    const res = await fetch(`${API_BASE}/api/jobs`);
    jobs = await res.json();
    renderJobs();
  } catch (err) {
    console.error('Error fetching jobs:', err);
  }
}

// Fetch screenshots
async function fetchScreenshots() {
  try {
    const res = await fetch(`${API_BASE}/api/screenshots`);
    screenshots = await res.json();
    renderScreenshots();
  } catch (err) {
    console.error('Error fetching screenshots:', err);
  }
}

// Render jobs
function renderJobs() {
  if (jobs.length === 0) {
    jobsList.innerHTML = '<p class="empty-state">No jobs yet. Add one above!</p>';
    return;
  }

  jobsList.innerHTML = jobs.map(job => `
    <div class="job-item">
      <div class="job-info">
        <div class="job-name">${escapeHtml(job.name)}</div>
        <div class="job-url">${escapeHtml(job.url)}</div>
        <div class="job-meta">
          <span>📅 ${job.cronExpression}</span>
          <span>📐 ${job.width}x${job.height}</span>
          <span class="${job.active ? 'status-active' : 'status-inactive'}">
            ${job.active ? '● Active' : '○ Inactive'}
          </span>
          ${job.lastCapture ? `<span>🕐 Last: ${formatDate(job.lastCapture)}</span>` : ''}
        </div>
      </div>
      <div class="job-actions">
        <button class="btn-small btn-capture" onclick="captureNow('${job.id}')">Capture</button>
        <button class="btn-small btn-toggle" onclick="toggleJob('${job.id}', ${!job.active})">
          ${job.active ? 'Pause' : 'Resume'}
        </button>
        <button class="btn-small btn-delete" onclick="deleteJob('${job.id}')">Delete</button>
      </div>
    </div>
  `).join('');
}

// Render screenshots
function renderScreenshots() {
  if (screenshots.length === 0) {
    screenshotsGrid.innerHTML = '<p class="empty-state">No screenshots yet.</p>';
    return;
  }

  screenshotsGrid.innerHTML = screenshots.map(screenshot => `
    <div class="screenshot-item">
      <img 
        class="screenshot-image" 
        src="${screenshot.url}" 
        alt="${screenshot.filename}"
        onclick="openModal('${screenshot.url}', '${screenshot.filename}')"
      >
      <div class="screenshot-info">
        <div class="screenshot-filename">${escapeHtml(screenshot.filename)}</div>
        <div class="screenshot-time">${formatDate(screenshot.createdAt)}</div>
        <button class="btn-small btn-delete screenshot-delete" onclick="deleteScreenshot('${screenshot.filename}')">
          Delete
        </button>
      </div>
    </div>
  `).join('');
}

// Create job
async function createJob(e) {
  e.preventDefault();

  const jobData = {
    name: document.getElementById('name').value || document.getElementById('url').value,
    url: document.getElementById('url').value,
    cronExpression: document.getElementById('cronExpression').value,
    width: parseInt(document.getElementById('width').value) || 1280,
    height: parseInt(document.getElementById('height').value) || 720
  };

  try {
    const res = await fetch(`${API_BASE}/api/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(jobData)
    });

    if (!res.ok) {
      const err = await res.json();
      alert(err.error || 'Error creating job');
      return;
    }

    jobForm.reset();
    document.getElementById('cronExpression').value = '0 * * * *';
    document.getElementById('width').value = '1280';
    document.getElementById('height').value = '720';
    
    await fetchJobs();
    await fetchScreenshots();
  } catch (err) {
    console.error('Error creating job:', err);
    alert('Error creating job');
  }
}

// Capture now
async function captureNow(jobId) {
  try {
    const res = await fetch(`${API_BASE}/api/capture/${jobId}`, {
      method: 'POST'
    });
    const result = await res.json();
    
    if (result.success) {
      await fetchJobs();
      await fetchScreenshots();
    } else {
      alert('Capture failed: ' + result.error);
    }
  } catch (err) {
    console.error('Error capturing:', err);
    alert('Error capturing screenshot');
  }
}

// Toggle job active state
async function toggleJob(jobId, active) {
  try {
    await fetch(`${API_BASE}/api/jobs/${jobId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active })
    });
    await fetchJobs();
  } catch (err) {
    console.error('Error toggling job:', err);
  }
}

// Delete job
async function deleteJob(jobId) {
  if (!confirm('Delete this job? Scheduled captures will stop.')) return;

  try {
    await fetch(`${API_BASE}/api/jobs/${jobId}`, {
      method: 'DELETE'
    });
    await fetchJobs();
  } catch (err) {
    console.error('Error deleting job:', err);
  }
}

// Delete screenshot
async function deleteScreenshot(filename) {
  if (!confirm('Delete this screenshot?')) return;

  try {
    await fetch(`${API_BASE}/api/screenshots/${filename}`, {
      method: 'DELETE'
    });
    await fetchScreenshots();
  } catch (err) {
    console.error('Error deleting screenshot:', err);
  }
}

// Modal functions
function openModal(src, caption) {
  modal.style.display = 'block';
  modalImg.src = src;
  modalCaption.textContent = caption;
}

function closeModal() {
  modal.style.display = 'none';
}

// Utility functions
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function formatDate(dateString) {
  const date = new Date(dateString);
  return date.toLocaleString();
}

// Event listeners
jobForm.addEventListener('submit', createJob);
modalClose.addEventListener('click', closeModal);
window.addEventListener('click', (e) => {
  if (e.target === modal) {
    closeModal();
  }
});

// Initial load
fetchJobs();
fetchScreenshots();

// Auto-refresh every 30 seconds
setInterval(() => {
  fetchJobs();
  fetchScreenshots();
}, 30000);
