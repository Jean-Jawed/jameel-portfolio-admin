/**
 * Traffic Analytics Module
 * Reads events from websites-monitoring Firestore (separate Firebase project)
 */
import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js';
import { getFirestore, collection, query, where, orderBy, getDocs } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js';

const analyticsConfig = {
  apiKey: "AIzaSyBjr69Y9Gi4l3yHkKiA5gLjiHqt9ZzH_nc",
  authDomain: "websites-monitoring-52143.firebaseapp.com",
  projectId: "websites-monitoring-52143",
  storageBucket: "websites-monitoring-52143.firebasestorage.app",
  messagingSenderId: "325294110122",
  appId: "1:325294110122:web:41d98d5e4bef493dd0e7d3"
};

const analyticsApp = getApps().find(a => a.name === 'analytics') || initializeApp(analyticsConfig, 'analytics');
const analyticsDb = getFirestore(analyticsApp);

export async function loadTraffic(contentArea) {
  contentArea.innerHTML = `
    <div class="section-header">
      <h1>Trafic</h1>
    </div>
    <div class="loading">Chargement des données analytiques</div>
  `;

  try {
    const q = query(
      collection(analyticsDb, 'events'),
      where('siteId', '==', 'jameel'),
      orderBy('timestamp', 'desc')
    );

    const snap = await getDocs(q);
    const events = snap.docs.map(d => ({ id: d.id, ...d.data() }));

    renderTrafficDashboard(contentArea, events);
  } catch (error) {
    console.error('Erreur chargement trafic:', error);
    contentArea.innerHTML = `
      <div class="section-header"><h1>Trafic</h1></div>
      <div class="card">
        <p style="color: #dc3545;">Erreur lors du chargement des données.</p>
        <p style="color: #6c757d; font-size: 13px; margin-top: 8px;">${error.message}</p>
      </div>
    `;
  }
}

function renderTrafficDashboard(contentArea, events) {
  const pageviews   = events.filter(e => e.action === 'pageview').length;
  const clicks      = events.filter(e => e.action === 'click').length;
  const formSubmits = events.filter(e => e.action === 'form_submit').length;
  const uniquePages = new Set(events.map(e => e.page)).size;

  let dateRange = '—';
  if (events.length > 0) {
    const latest = events[0].timestamp?.toDate?.() ?? new Date(events[0].timestamp?.seconds * 1000);
    const oldest = events[events.length - 1].timestamp?.toDate?.() ?? new Date(events[events.length - 1].timestamp?.seconds * 1000);
    dateRange = `${oldest.toLocaleDateString('fr-FR')} → ${latest.toLocaleDateString('fr-FR')}`;
  }

  const pages = [...new Set(events.map(e => e.page).filter(Boolean))].sort();

  contentArea.innerHTML = `
    <div class="section-header">
      <h1>Trafic</h1>
      <div style="display: flex; gap: 10px; align-items: center;">
        <span style="color: #6c757d; font-size: 13px;">${events.length} événements • ${dateRange}</span>
        <button class="btn btn-secondary btn-small" id="export-csv-btn">⬇️ CSV</button>
        <button class="btn btn-primary btn-small" id="refresh-traffic-btn">↻ Actualiser</button>
      </div>
    </div>

    <div class="stats-grid" style="margin-bottom: 2rem;">
      <div class="stat-card">
        <h3>${events.length}</h3>
        <p>Événements</p>
      </div>
      <div class="stat-card" style="background: linear-gradient(135deg, #3498db, #2980b9);">
        <h3>${pageviews}</h3>
        <p>Pages vues</p>
      </div>
      <div class="stat-card" style="background: linear-gradient(135deg, #f39c12, #e67e22);">
        <h3>${clicks}</h3>
        <p>Clics</p>
      </div>
      <div class="stat-card" style="background: linear-gradient(135deg, #27ae60, #2ecc71);">
        <h3>${formSubmits}</h3>
        <p>Formulaires</p>
      </div>
      <div class="stat-card" style="background: linear-gradient(135deg, #8e44ad, #9b59b6);">
        <h3>${uniquePages}</h3>
        <p>Pages uniques</p>
      </div>
    </div>

    <div class="traffic-filters">
      <div class="traffic-filter-group">
        <label>Rechercher</label>
        <input type="text" id="filter-search" placeholder="Page, cible, référent…">
      </div>
      <div class="traffic-filter-group">
        <label>Action</label>
        <select id="filter-action">
          <option value="">Toutes</option>
          <option value="pageview">Pageview</option>
          <option value="click">Click</option>
          <option value="form_submit">Form submit</option>
        </select>
      </div>
      <div class="traffic-filter-group">
        <label>Page</label>
        <select id="filter-page">
          <option value="">Toutes</option>
          ${pages.map(p => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`).join('')}
        </select>
      </div>
      <div class="traffic-filter-group">
        <label>Du</label>
        <input type="date" id="filter-date-from">
      </div>
      <div class="traffic-filter-group">
        <label>Au</label>
        <input type="date" id="filter-date-to">
      </div>
      <div class="traffic-filter-group traffic-filter-reset">
        <button class="btn btn-secondary btn-small" id="reset-filters-btn">✕ Réinitialiser</button>
      </div>
    </div>

    <div class="traffic-table-wrapper">
      <table class="traffic-table" id="traffic-table">
        <thead>
          <tr>
            <th class="sortable" data-col="timestamp">Date/heure <span class="sort-icon">↕</span></th>
            <th class="sortable" data-col="page">Page <span class="sort-icon">↕</span></th>
            <th class="sortable" data-col="action">Action <span class="sort-icon">↕</span></th>
            <th>Cible</th>
            <th>Référent</th>
            <th>Appareil</th>
          </tr>
        </thead>
        <tbody id="traffic-tbody"></tbody>
      </table>
      <div id="traffic-empty" class="traffic-empty" style="display:none;">
        Aucun événement ne correspond aux filtres.
      </div>
    </div>
    <div id="traffic-count" class="traffic-count">${events.length} résultat${events.length !== 1 ? 's' : ''}</div>
  `;

  let sortCol = 'timestamp';
  let sortDir = 'desc';

  function applyFilters() {
    const search   = document.getElementById('filter-search').value.toLowerCase();
    const action   = document.getElementById('filter-action').value;
    const page     = document.getElementById('filter-page').value;
    const dateFrom = document.getElementById('filter-date-from').value;
    const dateTo   = document.getElementById('filter-date-to').value;

    let filtered = events.filter(e => {
      if (action && e.action !== action) return false;
      if (page && e.page !== page) return false;
      if (search) {
        const hay = `${e.page || ''} ${e.target || ''} ${e.referrer || ''}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      if (dateFrom || dateTo) {
        const ts = e.timestamp?.toDate?.() ?? (e.timestamp ? new Date(e.timestamp.seconds * 1000) : null);
        if (!ts) return false;
        if (dateFrom && ts < new Date(dateFrom)) return false;
        if (dateTo   && ts > new Date(dateTo + 'T23:59:59')) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      let va, vb;
      if (sortCol === 'timestamp') {
        va = a.timestamp?.seconds ?? 0;
        vb = b.timestamp?.seconds ?? 0;
      } else {
        va = (a[sortCol] || '').toString().toLowerCase();
        vb = (b[sortCol] || '').toString().toLowerCase();
      }
      if (va < vb) return sortDir === 'asc' ? -1 : 1;
      if (va > vb) return sortDir === 'asc' ?  1 : -1;
      return 0;
    });

    renderRows(filtered);
    const count = document.getElementById('traffic-count');
    count.textContent = `${filtered.length} résultat${filtered.length !== 1 ? 's' : ''}`;
  }

  function renderRows(rows) {
    const tbody = document.getElementById('traffic-tbody');
    const empty = document.getElementById('traffic-empty');

    if (rows.length === 0) {
      tbody.innerHTML = '';
      empty.style.display = 'block';
      return;
    }
    empty.style.display = 'none';

    tbody.innerHTML = rows.map(e => {
      const date = e.timestamp?.toDate?.() ?? (e.timestamp ? new Date(e.timestamp.seconds * 1000) : null);
      const dateStr = date
        ? date.toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
        : '—';

      return `
        <tr>
          <td class="traffic-date">${dateStr}</td>
          <td class="traffic-page">${escapeHtml(e.page || '—')}</td>
          <td><span class="action-badge action-${escapeHtml(e.action || 'unknown')}">${escapeHtml(e.action || '—')}</span></td>
          <td class="traffic-target">${e.target ? escapeHtml(e.target) : '<span class="traffic-null">—</span>'}</td>
          <td class="traffic-referrer">${e.referrer ? escapeHtml(e.referrer) : '<span class="traffic-null">Direct</span>'}</td>
          <td class="traffic-device">${simplifyUA(e.userAgent)}</td>
        </tr>
      `;
    }).join('');
  }

  applyFilters();

  ['filter-search', 'filter-action', 'filter-page', 'filter-date-from', 'filter-date-to'].forEach(id => {
    const el = document.getElementById(id);
    el.addEventListener('input', applyFilters);
    el.addEventListener('change', applyFilters);
  });

  document.querySelectorAll('.traffic-table th.sortable').forEach(th => {
    th.addEventListener('click', () => {
      const col = th.dataset.col;
      sortDir = (sortCol === col && sortDir === 'desc') ? 'asc' : 'desc';
      sortCol = col;

      document.querySelectorAll('.traffic-table th.sortable').forEach(h => {
        h.querySelector('.sort-icon').textContent = '↕';
        h.classList.remove('sort-asc', 'sort-desc');
      });
      th.querySelector('.sort-icon').textContent = sortDir === 'asc' ? '↑' : '↓';
      th.classList.add(`sort-${sortDir}`);
      applyFilters();
    });
  });

  document.getElementById('reset-filters-btn').addEventListener('click', () => {
    document.getElementById('filter-search').value    = '';
    document.getElementById('filter-action').value   = '';
    document.getElementById('filter-page').value     = '';
    document.getElementById('filter-date-from').value = '';
    document.getElementById('filter-date-to').value  = '';
    applyFilters();
  });

  document.getElementById('export-csv-btn').addEventListener('click', () => exportCsv(events));
  document.getElementById('refresh-traffic-btn').addEventListener('click', () => loadTraffic(contentArea));
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function simplifyUA(ua) {
  if (!ua) return '—';
  if (/iPhone/.test(ua))  return '📱 iPhone';
  if (/iPad/.test(ua))    return '📱 iPad';
  if (/Android/.test(ua)) return '📱 Android';
  if (/Mobile/.test(ua))  return '📱 Mobile';
  if (/Edg/.test(ua))     return '🖥️ Edge';
  if (/Chrome/.test(ua))  return '🖥️ Chrome';
  if (/Firefox/.test(ua)) return '🖥️ Firefox';
  if (/Safari/.test(ua))  return '🖥️ Safari';
  return '🖥️ Autre';
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function exportCsv(events) {
  const headers = ['Date', 'Page', 'Action', 'Cible', 'Référent', 'UserAgent'];
  const rows = events.map(e => {
    const date = e.timestamp?.toDate?.() ?? (e.timestamp ? new Date(e.timestamp.seconds * 1000) : null);
    return [
      date ? date.toLocaleString('fr-FR') : '',
      e.page     || '',
      e.action   || '',
      e.target   || '',
      e.referrer || '',
      e.userAgent || ''
    ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(',');
  });

  const csv  = [headers.join(','), ...rows].join('\n');
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = `trafic-jameel-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
