const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const mysql = require('mysql2');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.json());
app.use(express.static(__dirname));

// ─── Connexion MySQL ───────────────────────────────────────────────────────────
// En local: host=localhost  |  Sur OpenShift: host=vm3-db-service
const db = mysql.createPool({
  host:               process.env.DB_HOST || 'localhost',
  port:               3306,
  user:               process.env.DB_USER || 'webuser',
  password:           process.env.DB_PASS || 'webpass123',
  database:           process.env.DB_NAME || 'appdb',
  waitForConnections: true,
  connectionLimit:    10,
  queueLimit:         0
});

// Initialisation des tables au démarrage
db.query(`CREATE TABLE IF NOT EXISTS users (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  nom        VARCHAR(100) NOT NULL,
  prenom     VARCHAR(100) NOT NULL,
  email      VARCHAR(100) UNIQUE NOT NULL,
  password   VARCHAR(255) NOT NULL,
  role       ENUM('client','secours') DEFAULT 'client',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
)`, err => {
  if (err) { console.error('❌ Erreur MySQL:', err.message); return; }
  console.log('✅ Connecté à MySQL (pool)!');

  db.query(`CREATE TABLE IF NOT EXISTS urgences (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    user_id     INT,
    user_nom    VARCHAR(100),
    user_prenom VARCHAR(100),
    type        VARCHAR(100) NOT NULL,
    lieu        VARCHAR(255) NOT NULL,
    status      VARCHAR(50) DEFAULT 'en_attente',
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`);

  // Compte secours fixe
  db.query(
    `INSERT IGNORE INTO users (nom, prenom, email, password, role) VALUES (?,?,?,?,?)`,
    ['Ciss', 'Tacko', 'secours', '1234', 'secours']
  );
});

// ─── API ───────────────────────────────────────────────────────────────────────

app.post('/api/register', (req, res) => {
  const { nom, prenom, email, password } = req.body;
  if (!nom || !prenom || !email || !password)
    return res.status(400).json({ error: 'Tous les champs sont requis' });

  db.query(
    'INSERT INTO users (nom, prenom, email, password) VALUES (?,?,?,?)',
    [nom, prenom, email, password],
    (err, result) => {
      if (err) {
        if (err.code === 'ER_DUP_ENTRY')
          return res.status(409).json({ error: 'Email déjà utilisé' });
        return res.status(500).json({ error: err.message });
      }
      res.json({ success: true, user: { id: result.insertId, nom, prenom, role: 'client' } });
    }
  );
});

app.post('/api/login', (req, res) => {
  const { email, password } = req.body;
  db.query(
    'SELECT * FROM users WHERE email=? AND password=?',
    [email, password],
    (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!rows.length) return res.status(401).json({ error: 'Identifiants incorrects' });
      const u = rows[0];
      res.json({ success: true, user: { id: u.id, nom: u.nom, prenom: u.prenom, role: u.role } });
    }
  );
});

app.post('/api/urgence', (req, res) => {
  const { user_id, user_nom, user_prenom, type, lieu } = req.body;
  db.query(
    'INSERT INTO urgences (user_id, user_nom, user_prenom, type, lieu) VALUES (?,?,?,?,?)',
    [user_id, user_nom, user_prenom, type, lieu],
    (err, result) => {
      if (err) return res.status(500).json({ error: err.message });
      const urgence = { id: result.insertId, user_nom, user_prenom, type, lieu, status: 'en_attente', created_at: new Date() };
      io.emit('nouvelle_urgence', urgence);
      res.json({ success: true, urgence });
    }
  );
});

app.get('/api/urgences', (_req, res) => {
  db.query('SELECT * FROM urgences ORDER BY created_at DESC', (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.put('/api/urgence/:id', (req, res) => {
  const { status } = req.body;
  db.query('UPDATE urgences SET status=? WHERE id=?', [status, req.params.id], err => {
    if (err) return res.status(500).json({ error: err.message });
    io.emit('urgence_mise_a_jour', { id: parseInt(req.params.id), status });
    res.json({ success: true });
  });
});

// ─── Pages ─────────────────────────────────────────────────────────────────────
app.get('/',        (_req, res) => res.sendFile(path.join(__dirname, 'login.html')));
app.get('/client',  (_req, res) => res.sendFile(path.join(__dirname, 'client.html')));
app.get('/secours', (_req, res) => res.sendFile(path.join(__dirname, 'secours.html')));

server.listen(3000, '0.0.0.0', () =>
  console.log('🚑 MediAlert → http://localhost:3000')
);
