const BASE_URL = window.location.origin;
let updateInterval = null;
let chartInstance = null;
const chartData = { labels: [], datasets: [] };

document.addEventListener('DOMContentLoaded', () => {
    initChart();
});

function initChart() {
    const ctx = document.getElementById('powerChart');
    if (!ctx) return;
    
    chartData.datasets = [
        {
            label: 'Power (kW)',
            borderColor: '#bb86fc',
            backgroundColor: 'rgba(187, 134, 252, 0.2)',
            borderWidth: 2,
            pointRadius: 0,
            fill: true,
            data: []
        }
    ];

    if (window.Chart) {
        chartInstance = new Chart(ctx, {
            type: 'line',
            data: chartData,
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: false,
                scales: {
                    x: { display: true, title: { display: true, text: 'Time', color: '#a0a0a0' }, ticks: { color: '#a0a0a0' } },
                    y: { display: true, title: { display: true, text: 'kW', color: '#a0a0a0' }, ticks: { color: '#a0a0a0' }, min: 0 }
                },
                plugins: {
                    legend: { labels: { color: '#e0e0e0' } }
                }
            }
        });
    } else {
        console.warn("Chart.js not loaded.");
    }
}

function showPage(pageId) {
    document.querySelectorAll('.page').forEach(el => el.classList.add('hidden'));
    document.getElementById(`${pageId}-page`).classList.remove('hidden');
    if(pageId === 'logs') fetchLogs();
    if(pageId === 'settings') fetchUsers();
}

async function login() {
    const u = document.getElementById('username').value;
    const p = document.getElementById('password').value;
    const err = document.getElementById('login-error');
    err.textContent = "";

    try {
        const res = await fetch(`${BASE_URL}/api/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: u, password: p })
        });
        const data = await res.json();
        if (res.ok && data.status === 'success') {
            document.getElementById('navbar').classList.remove('hidden');
            if(data.role === 'admin') {
                document.getElementById('nav-settings').classList.remove('hidden');
            } else {
                document.getElementById('nav-settings').classList.add('hidden');
            }
            showPage('dashboard');
            startPolling();
        } else {
            err.textContent = data.message || "Login failed";
        }
    } catch (e) {
        err.textContent = "Network error connecting to backend.";
    }
}

async function logout() {
    try {
        await fetch(`${BASE_URL}/api/logout`, { method: 'POST' });
    } catch(e) {}
    stopPolling();
    document.getElementById('navbar').classList.add('hidden');
    showPage('login');
}

function startPolling() {
    if(!updateInterval) {
        pollStatus(); // immediate
        updateInterval = setInterval(pollStatus, 2000); // polling interval per specs
    }
}

function stopPolling() {
    if(updateInterval) {
        clearInterval(updateInterval);
        updateInterval = null;
    }
}

async function pollStatus() {
    try {
        const res = await fetch(`${BASE_URL}/api/status`);
        if(res.ok) {
            const data = await res.json();
            updateDashboard(data);
        }
        
        // Poll camera separately
        const camRes = await fetch(`${BASE_URL}/api/camera/status`);
        if(camRes.ok) {
            const camData = await camRes.json();
            const cr = document.getElementById('cam-online');
            cr.textContent = camData.online ? "ONLINE" : "OFFLINE";
            cr.style.color = camData.online ? "var(--success-color)" : "var(--error-color)";
            document.getElementById('cam-state').textContent = camData.state;
        }
    } catch(e) {
        console.error("Poll error", e);
    }
}

function updateDashboard(data) {
    const stEl = document.getElementById('sys-state');
    stEl.textContent = data.state;
    stEl.className = 'value state-' + data.state.toLowerCase();

    document.getElementById('batt-val').textContent = data.battery_pct;
    document.getElementById('batt-bar').style.width = data.battery_pct + '%';
    
    document.getElementById('pwr-val').textContent = (data.power / 1000).toFixed(2);
    document.getElementById('nrg-val').textContent = data.energy.toFixed(3);
    
    document.getElementById('fault-display').textContent = data.fault_type;
    
    updateChart(data);
}

function updateChart(data) {
    if (!chartInstance) return;
    const now = new Date();
    const timeStr = `${now.getHours()}:${now.getMinutes().toString().padStart(2,'0')}:${now.getSeconds().toString().padStart(2,'0')}`;
    
    chartData.labels.push(timeStr);
    chartData.datasets[0].data.push(data.power / 1000); // kW
    
    // Window of 30 points
    if(chartData.labels.length > 30) {
        chartData.labels.shift();
        chartData.datasets[0].data.shift();
    }
    chartInstance.update();
}

async function sendAction(endpoint) {
    try {
        const res = await fetch(`${BASE_URL}${endpoint}`, { method: 'POST' });
        const data = await res.json();
        if(data.status !== 'success') alert(data.message || 'Action failed');
    } catch (e) {
        alert("Action failed to send.");
    }
}

async function setCurrentLimit() {
    const lim = document.getElementById('current-limit').value;
    try {
        const res = await fetch(`${BASE_URL}/api/set_current`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ limit: lim })
        });
        const data = await res.json();
        if(data.status === 'success') alert("Limit set to " + data.limit + "A");
    } catch(e) {
        alert("Failed to set limit.");
    }
}

async function fetchLogs() {
    try {
        const res = await fetch(`${BASE_URL}/api/logs`);
        const data = await res.json();
        const tbody = document.getElementById('logs-body');
        tbody.innerHTML = '';
        data.forEach(log => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${log.user || '-'}</td>
                <td>${log.start_time || log.timestamp || '-'}</td>
                <td>${log.end_time || '-'}</td>
                <td>${(log.energy_kwh !== undefined) ? log.energy_kwh.toFixed(3) : '-'}</td>
                <td>${log.fault || log.event || '-'}</td>
            `;
            tbody.appendChild(tr);
        });
    } catch(e) {
        console.error("Failed to load logs");
    }
}

async function fetchUsers() {
    try {
        const res = await fetch(`${BASE_URL}/api/users`);
        const data = await res.json();
        const tbody = document.getElementById('users-body');
        tbody.innerHTML = '';
        data.users.forEach(u => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${u.username}</td>
                <td>${u.role}</td>
                <td>
                    ${u.username !== 'admin' ? `<button class="btn-danger" style="padding: 5px; width:auto;" onclick="deleteUser('${u.username}')">Del</button>` : '-'}
                </td>
            `;
            tbody.appendChild(tr);
        });
    } catch(e) { console.error("Err fetching users"); }
}

async function addUser() {
    const u = document.getElementById('new-user').value;
    const p = document.getElementById('new-pass').value;
    const r = document.getElementById('new-role').value;
    if(!u || !p) return alert("Missing fields");
    
    try {
        const res = await fetch(`${BASE_URL}/api/users`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({username: u, password: p, role: r})
        });
        const data = await res.json();
        if(data.status === 'success') {
            document.getElementById('new-user').value = '';
            document.getElementById('new-pass').value = '';
            fetchUsers();
        } else {
            alert(data.message || "Failed to add user");
        }
    } catch(e) {}
}

async function deleteUser(username) {
    if(!confirm(`Delete ${username}?`)) return;
    try {
        const res = await fetch(`${BASE_URL}/api/users`, {
            method: 'DELETE',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({username})
        });
        if(res.ok) fetchUsers();
    } catch(e) {}
}
