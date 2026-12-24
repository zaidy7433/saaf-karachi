window.saafApi = {
  async request(url, options = {}) {
    const headers = { Accept: 'application/json', ...options.headers };
    let body = options.body;
    if (body && !(body instanceof FormData) && typeof body === 'object') {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(body);
    }

    const response = await fetch(url, {
      ...options,
      body,
      headers,
      credentials: 'same-origin'
    });
    const text = await response.text();
    let data;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      throw new Error(`The server returned an invalid response (HTTP ${response.status}).`);
    }
    if (!response.ok) {
      const error = new Error(data?.error || `Request failed (HTTP ${response.status}).`);
      error.status = response.status;
      error.data = data;
      throw error;
    }
    return data;
  },
  getSession() {
    return this.request('/api/auth/session');
  },
  setUser(user) {
    updateAdminNavigation(user);
  }
};

function updateAdminNavigation(user) {
  const nav = document.querySelector('nav');
  if (!nav) return;
  nav.querySelector('[data-admin-nav]')?.remove();
  if (user?.role !== 'admin') return;

  const link = document.createElement('a');
  link.href = 'admin.html';
  link.textContent = 'User Problems';
  link.dataset.adminNav = '';
  if (window.location.pathname.toLowerCase().endsWith('/admin.html')) {
    link.className = 'on';
    link.setAttribute('aria-current', 'page');
  }
  nav.append(link);
}

window.saafViewReportPhoto = (container, reportId) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn alt';
  button.textContent = 'View attached photo';
  button.onclick = () => {
    button.disabled = true;
    button.textContent = 'Loading photo…';
    const image = document.createElement('img');
    image.alt = 'Photo attached to this report';
    image.className = 'report-photo';
    image.onload = () => button.replaceWith(image);
    image.onerror = () => {
      image.remove();
      button.disabled = false;
      button.textContent = 'Could not load photo. Try again.';
    };
    image.src = `/api/reports/${encodeURIComponent(reportId)}/photo`;
    button.after(image);
  };
  container.append(button);
};

const authNotice = document.querySelector('#authNotice');
if (authNotice) {
  window.saafApi.getSession().then(({ user }) => {
    if (!user && (window.location.pathname.toLowerCase().endsWith('/complain.html') ||
        window.location.pathname.toLowerCase().endsWith('/track.html'))) {
      const login = document.createElement('a');
      login.href = 'account.html';
      login.textContent = 'User Login';
      authNotice.hidden = false;
      authNotice.replaceChildren(
        document.createTextNode('Sign in to save reports and view your private report history. '),
        login
      );
    }
  }).catch(error => {
    authNotice.hidden = false;
    authNotice.textContent = `Could not reach the report server: ${error.message}`;
  });
}

window.saafApi.getSession().then(({ user }) => updateAdminNavigation(user)).catch(error => {
  console.error(`Could not check the current account: ${error.message}`);
});
