const api = window.saafApi;
const signInForm = document.querySelector('#signInForm');
const signUpForm = document.querySelector('#signUpForm');
const accountPanel = document.querySelector('#accountPanel');
const authForms = document.querySelector('#authForms');
const authMessage = document.querySelector('#authMessage');

function showSession(user) {
  const signedIn = Boolean(user);
  authForms.hidden = signedIn;
  accountPanel.hidden = !signedIn;
  if (signedIn) document.querySelector('#userEmail').textContent = user.email;
  api.setUser(user);
}

async function runForm(form, message, request) {
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  authMessage.textContent = message;
  try {
    const result = await request(new FormData(form));
    showSession(result.user);
    authMessage.textContent = result.user.role === 'admin'
      ? 'Signed in successfully. Admin access is enabled.'
      : 'Your account is ready and signed in.';
    form.reset();
  } catch (error) {
    authMessage.textContent = error.message;
  } finally {
    button.disabled = false;
  }
}

signInForm.onsubmit = event => {
  event.preventDefault();
  runForm(signInForm, 'Signing in…', form => api.request('/api/auth/signin', {
    method: 'POST',
    body: {
      email: form.get('email'),
      password: form.get('password')
    }
  }));
};

signUpForm.onsubmit = event => {
  event.preventDefault();
  runForm(signUpForm, 'Creating your account…', form => api.request('/api/auth/signup', {
    method: 'POST',
    body: {
      email: form.get('email'),
      password: form.get('password')
    }
  }));
};

document.querySelector('#signOut').onclick = async event => {
  const button = event.currentTarget;
  button.disabled = true;
  authMessage.textContent = 'Signing out…';
  try {
    await api.request('/api/auth/signout', { method: 'POST' });
    showSession(null);
    authMessage.textContent = 'You are signed out.';
  } catch (error) {
    authMessage.textContent = `Sign out failed: ${error.message}`;
  } finally {
    button.disabled = false;
  }
};

authMessage.textContent = 'Checking your account…';
api.getSession().then(({ user }) => {
  showSession(user);
  authMessage.textContent = user ? 'You are signed in.' : 'Create an account or sign in to continue.';
}).catch(error => {
  authForms.hidden = false;
  authMessage.textContent = `Could not check your account: ${error.message}`;
});
