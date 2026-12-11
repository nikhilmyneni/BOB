const express = require('express');
const path = require('path');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');

require('dotenv').config();

const app = express();
app.use(express.json());
app.use(cookieParser());

// Authorization middleware — reads JWT from HTTP-only cookie
const authorizeUser = (req, res, next) => {
  const token = req.cookies?.auth_token;

  if (!token) {
    return res.redirect('/');
  }

  try {
    const decoded = jwt.verify(token, process.env.SECRET_KEY, { algorithms: ['HS256'] });
    req.user = decoded;
    next();
  } catch (error) {
    res.clearCookie('auth_token');
    return res.redirect('/');
  }
};

// Role-based access middleware
const requireRole = (role) => (req, res, next) => {
  if (req.user.role !== role) {
    return res.status(403).json({ message: 'Access denied' });
  }
  next();
};

// --- Public static assets ---
app.use('/css', express.static(path.join(__dirname, 'src/css')));
app.use('/assets', express.static(path.join(__dirname, 'src/assets')));
app.use('/dist', express.static(path.join(__dirname, 'src/dist')));
app.use('/js', express.static(path.join(__dirname, 'src/js')));
app.use('/favicon.ico', express.static(path.join(__dirname, 'public/favicon.ico')));

// --- Public routes ---
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'src/html/login.html'));
});

// Auth callback — receives JWT from login.js, sets HTTP-only cookie
app.post('/auth/callback', (req, res) => {
  const { token, role } = req.body;

  if (!token || !role) {
    return res.status(400).json({ message: 'Token and role are required' });
  }

  try {
    jwt.verify(token, process.env.SECRET_KEY, { algorithms: ['HS256'] });
    res.cookie('auth_token', token, {
      httpOnly: true,
      sameSite: 'strict',
      maxAge: 2 * 60 * 60 * 1000, // 2 hours
    });
    const redirect = role === 'admin' ? '/admin.html' : '/index.html';
    res.json({ redirect });
  } catch (error) {
    return res.status(401).json({ message: 'Invalid token' });
  }
});

// Logout — clear cookie
app.post('/auth/logout', (req, res) => {
  res.clearCookie('auth_token');
  res.json({ message: 'Logged out' });
});

// --- Protected routes ---
app.get('/admin.html', authorizeUser, requireRole('admin'), (req, res) => {
  res.sendFile(path.join(__dirname, 'src/html/admin.html'));
});

app.get('/index.html', authorizeUser, (req, res) => {
  res.sendFile(path.join(__dirname, 'src/html/index.html'));
});

app.get('/results.html', authorizeUser, (req, res) => {
  res.sendFile(path.join(__dirname, 'src/html/results.html'));
});

// Serve contract ABIs for frontend
app.use('/contracts', express.static(path.join(__dirname, 'build/contracts')));

const PORT = process.env.PORT || 8080;
app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});
