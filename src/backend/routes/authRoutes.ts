import { Router, Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { DbPool } from '../config/db';
import { generateToken, authMiddleware, AuthenticatedUser } from '../middleware/authMiddleware';

const JWT_SECRET = process.env.JWT_SECRET || 'findit_super_secret_jwt_key_2026_campus_auth';

// Sliding-window in-memory rate limiter for authentication endpoints
const AUTH_WINDOW_MS = 15 * 60 * 1000;
const AUTH_MAX_ATTEMPTS = 25;
const authAttempts = new Map<string, number[]>();

export function resetAuthRateLimiter() {
  authAttempts.clear();
}

function authRateLimiter(maxAttempts = AUTH_MAX_ATTEMPTS) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${clientIp}:${req.path}`;
    const now = Date.now();
    const timestamps = (authAttempts.get(key) || []).filter((ts) => now - ts < AUTH_WINDOW_MS);

    if (timestamps.length >= maxAttempts) {
      const oldest = timestamps[0];
      const retryAfterSec = Math.max(1, Math.ceil((AUTH_WINDOW_MS - (now - oldest)) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        success: false,
        error: 'Too many authentication attempts. Please wait before trying again.',
      });
      return;
    }

    timestamps.push(now);
    authAttempts.set(key, timestamps);
    next();
  };
}

function setAuthCookie(req: Request, res: Response, token: string) {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    process.env.NODE_ENV === 'production';

  res.cookie('token', token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export function createAuthRouter(pool: DbPool): Router {
  const router = Router();

  // POST /api/auth/register (Students and general users)
  router.post('/register', authRateLimiter(), async (req: Request, res: Response) => {
    try {
      const { fullName, campusEmail, password, department, registrationNumber, phone } = req.body;

      if (
        typeof fullName !== 'string' ||
        typeof campusEmail !== 'string' ||
        typeof password !== 'string' ||
        !fullName.trim() ||
        !campusEmail.trim() ||
        !password
      ) {
        res.status(400).json({ success: false, error: 'Full name, campus email, and password are required.' });
        return;
      }

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(campusEmail.trim())) {
        res.status(400).json({ success: false, error: 'Please enter a valid email address.' });
        return;
      }

      if (password.length < 6) {
        res.status(400).json({ success: false, error: 'Password must be at least 6 characters.' });
        return;
      }

      const normalizedEmail = campusEmail.toLowerCase().trim();
      const normalizedReg = typeof registrationNumber === 'string' && registrationNumber.trim() ? registrationNumber.trim() : null;

      const existing = await pool.query(
        normalizedReg
          ? 'SELECT user_id FROM users WHERE campus_email = ? OR registration_number = ?'
          : 'SELECT user_id FROM users WHERE campus_email = ?',
        normalizedReg ? [normalizedEmail, normalizedReg] : [normalizedEmail]
      );

      if (existing.length > 0) {
        res.status(409).json({ success: false, error: 'An account with this campus email or registration number already exists.' });
        return;
      }

      const salt = await bcrypt.genSalt(10);
      const passwordHash = await bcrypt.hash(password, salt);

      const result = await pool.execute(
        `INSERT INTO users (full_name, campus_email, password_hash, role, department, registration_number, phone, account_status)
         VALUES (?, ?, ?, 'STUDENT', ?, ?, ?, 'ACTIVE')`,
        [
          fullName.trim(),
          normalizedEmail,
          passwordHash,
          typeof department === 'string' && department.trim() ? department.trim() : null,
          normalizedReg,
          typeof phone === 'string' && phone.trim() ? phone.trim() : null,
        ]
      );

      const newUserRows = await pool.query<any>(
        'SELECT user_id, full_name, campus_email, role, department, registration_number, phone, account_status FROM users WHERE user_id = ?',
        [result.insertId]
      );
      const userRecord = newUserRows[0];

      const tokenPayload: AuthenticatedUser = {
        userId: userRecord.user_id,
        fullName: userRecord.full_name,
        email: userRecord.campus_email,
        role: userRecord.role,
        department: userRecord.department,
      };

      const token = generateToken(tokenPayload);
      setAuthCookie(req, res, token);

      res.status(201).json({
        success: true,
        message: 'Account registered successfully.',
        user: userRecord,
        token,
      });
    } catch (err: any) {
      console.error('Registration error:', err);
      res.status(500).json({ success: false, error: 'Registration failed due to a server error.' });
    }
  });

  // POST /api/auth/login
  router.post('/login', authRateLimiter(), async (req: Request, res: Response) => {
    try {
      const { campusEmail, password } = req.body;

      if (typeof campusEmail !== 'string' || typeof password !== 'string' || !campusEmail.trim() || !password) {
        res.status(400).json({ success: false, error: 'Campus email and password are required.' });
        return;
      }

      const rows = await pool.query<any>(
        'SELECT user_id, full_name, campus_email, password_hash, role, department, registration_number, phone, account_status FROM users WHERE campus_email = ?',
        [campusEmail.toLowerCase().trim()]
      );

      if (rows.length === 0) {
        res.status(401).json({ success: false, error: 'Invalid email or password.' });
        return;
      }

      const user = rows[0];

      if (user.account_status === 'BLOCKED') {
        res.status(403).json({ success: false, error: 'This campus account is blocked. Please contact the security desk.' });
        return;
      }

      let isMatch = false;
      try {
        isMatch = await bcrypt.compare(password, user.password_hash);
      } catch {
        isMatch = false;
      }

      if (!isMatch) {
        res.status(401).json({ success: false, error: 'Invalid email or password.' });
        return;
      }

      const tokenPayload: AuthenticatedUser = {
        userId: user.user_id,
        fullName: user.full_name,
        email: user.campus_email,
        role: user.role,
        department: user.department,
      };

      const token = generateToken(tokenPayload);
      setAuthCookie(req, res, token);

      const safeUser = {
        user_id: user.user_id,
        full_name: user.full_name,
        campus_email: user.campus_email,
        role: user.role,
        department: user.department,
        registration_number: user.registration_number,
        phone: user.phone,
        account_status: user.account_status,
      };

      res.json({
        success: true,
        message: 'Logged in successfully.',
        user: safeUser,
        token,
      });
    } catch (err: any) {
      console.error('Login error:', err);
      res.status(500).json({ success: false, error: 'Login failed due to a server error.' });
    }
  });

  // POST /api/auth/logout
  router.post('/logout', (req: Request, res: Response) => {
    const isHttps =
      req.secure ||
      req.headers['x-forwarded-proto'] === 'https' ||
      process.env.NODE_ENV === 'production';
    res.clearCookie('token', {
      httpOnly: true,
      secure: isHttps,
      sameSite: isHttps ? 'none' : 'lax',
    });
    res.json({ success: true, message: 'Logged out successfully.' });
  });

  // GET /api/auth/session (Non-throwing check for client initialization without 401 console errors)
  router.get('/session', async (req: Request, res: Response) => {
    try {
      const token =
        req.cookies?.token ||
        (req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.split(' ')[1] : null);

      if (!token) {
        res.json({ success: true, authenticated: false, user: null });
        return;
      }

      const decoded = jwt.verify(token, JWT_SECRET) as AuthenticatedUser;
      const rows = await pool.query<any>(
        'SELECT user_id, full_name, campus_email, role, department, registration_number, phone, account_status, created_at FROM users WHERE user_id = ?',
        [decoded.userId]
      );

      if (rows.length === 0 || rows[0].account_status === 'BLOCKED') {
        res.json({ success: true, authenticated: false, user: null });
        return;
      }

      res.json({ success: true, authenticated: true, user: rows[0] });
    } catch {
      res.json({ success: true, authenticated: false, user: null });
    }
  });

  // GET /api/auth/me
  router.get('/me', authMiddleware, async (req: Request, res: Response) => {
    try {
      const rows = await pool.query<any>(
        'SELECT user_id, full_name, campus_email, role, department, registration_number, phone, account_status, created_at FROM users WHERE user_id = ?',
        [req.user!.userId]
      );

      if (rows.length === 0) {
        res.status(404).json({ success: false, error: 'User not found.' });
        return;
      }

      res.json({ success: true, user: rows[0] });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  return router;
}
