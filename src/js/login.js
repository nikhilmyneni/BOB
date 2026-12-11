const loginForm = document.getElementById('loginForm');
const loginError = document.getElementById('login-error');

loginForm.addEventListener('submit', (event) => {
  event.preventDefault();

  const voter_id = document.getElementById('voter-id').value.trim();
  const password = document.getElementById('password').value;

  if (!voter_id || !password) {
    loginError.textContent = 'Please enter both Voter ID and Password';
    return;
  }

  loginError.textContent = '';

  fetch('http://127.0.0.1:8000/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ voter_id, password }),
  })
  .then(response => {
    if (response.ok) {
      return response.json();
    }
    return response.json().then(err => { throw new Error(err.detail || 'Login failed'); });
  })
  .then(data => {
    // Send token to Express to set HTTP-only cookie
    return fetch('/auth/callback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: data.token, role: data.role }),
    });
  })
  .then(response => {
    if (!response.ok) {
      throw new Error('Authentication failed');
    }
    return response.json();
  })
  .then(data => {
    window.location.replace(data.redirect);
  })
  .catch(error => {
    loginError.textContent = error.message || 'Login failed. Please try again.';
  });
});
