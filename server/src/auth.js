import jwt from 'jsonwebtoken';

const SECRET = () => process.env.JWT_SECRET;

export function signToken(user) {
  return jwt.sign({ sub: user.id, name: user.name, role: user.role }, SECRET(), { expiresIn: '2h' });
}

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Login required' });
  try {
    const payload = jwt.verify(token, SECRET());
    req.user = { id: payload.sub, name: payload.name, role: payload.role };
    next();
  } catch {
    res.status(401).json({ error: 'Session expired or invalid' });
  }
}

export function requireRole(role) {
  return (req, res, next) => {
    if (req.user.role !== role) return res.status(403).json({ error: `Only ${role}s can do this` });
    next();
  };
}
