const api = window.saafApi;
const adminMessage = document.querySelector('#adminMessage');
const dashboard = document.querySelector('#adminDashboard');
const reportList = document.querySelector('#adminReports');
let reports = [];

const node = (tag, text, className) => {
  const item = document.createElement(tag);
  item.textContent = text;
  if (className) item.className = className;
  return item;
};

async function renderReports() {
  const query = document.querySelector('#adminSearch').value.trim().toLocaleLowerCase();
  const status = document.querySelector('#adminStatus').value;
  const filtered = reports.filter(report => {
    const searchable = `${report.id} ${report.name} ${report.phone} ${report.district} ${report.place} ${report.type}`.toLocaleLowerCase();
    return (!query || searchable.includes(query)) && (status === 'all' || status === report.status);
  });

  reportList.replaceChildren();
  document.querySelector('#adminSummary').textContent =
    `${filtered.length} shown · ${reports.length} report${reports.length === 1 ? '' : 's'} received.`;

  if (!filtered.length) {
    reportList.append(node('p', reports.length ? 'No reports match those filters.' : 'No reports have been submitted yet.', 'panel'));
    return;
  }

  filtered.forEach(report => {
    const card = node('article', '', 'card admin-report');
    const cleaned = report.status === 'Cleaned';
    const phone = node('a', report.phone);
    phone.href = `tel:${report.phone.replace(/[^0-9+]/g, '')}`;
    const status = node('span', report.status, `status${cleaned ? ' cleaned' : ''}`);
    const update = node('button', cleaned ? '↩ Reopen report' : '✅ Mark cleaned', 'btn');
    update.type = 'button';
    update.onclick = async () => {
      update.disabled = true;
      const nextStatus = cleaned ? 'Waiting' : 'Cleaned';
      try {
        await api.request(`/api/admin/reports/${encodeURIComponent(report.id)}`, {
          method: 'PATCH',
          body: { status: nextStatus }
        });
        report.status = nextStatus;
        adminMessage.textContent = `Report ${report.id} updated.`;
        await renderReports();
      } catch (error) {
        adminMessage.textContent = `Could not update ${report.id}: ${error.message}`;
      } finally {
        update.disabled = false;
      }
    };

    card.append(
      node('div', cleaned ? '✨' : '⏳', 'ico'),
      node('h3', report.id),
      node('p', `${report.type} · ${report.district}`),
      node('p', `Location: ${report.place}`),
      node('p', `Reported by: ${report.name} · `),
      phone,
      node('p', report.details || 'No extra details provided.'),
      node('p', `${new Date(report.created_at).toLocaleString()} · `),
      status,
      update
    );

    if (report.gps) {
      const mapUrl = /^https:\/\/maps\.google\.com\/\?q=/.test(report.gps) ? report.gps : '';
      if (mapUrl) {
        const map = node('a', 'Open report location');
        map.href = mapUrl;
        map.target = '_blank';
        map.rel = 'noopener';
        card.append(map);
      }
    }
    if (report.photo_path) window.saafViewReportPhoto(card, report.id);
    reportList.append(card);
  });
}

async function loadAdminReports() {
  try {
    const { user } = await api.getSession();
    if (!user) {
      adminMessage.textContent = 'Sign in with the configured administrator account to review reports.';
      dashboard.hidden = true;
      return;
    }
    if (user.role !== 'admin') {
      adminMessage.textContent = 'This account does not have administrator access.';
      dashboard.hidden = true;
      return;
    }

    reports = await api.request('/api/admin/reports');
    adminMessage.textContent = 'Admin access verified.';
    dashboard.hidden = false;
    await renderReports();
  } catch (error) {
    adminMessage.textContent = `Could not load the admin dashboard: ${error.message}`;
    dashboard.hidden = true;
  }
}

document.querySelector('#adminSearch').addEventListener('input', renderReports);
document.querySelector('#adminStatus').addEventListener('change', renderReports);
document.querySelector('#refreshAdmin').addEventListener('click', async event => {
  const button = event.currentTarget;
  button.disabled = true;
  adminMessage.textContent = 'Refreshing reports…';
  await loadAdminReports();
  button.disabled = false;
});

loadAdminReports();
