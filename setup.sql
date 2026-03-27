-- ─────────────────────────────────────────────────────────────
--  MediAlert — Initialisation MySQL locale
--  Exécuter: mysql -u root -p < setup.sql
-- ─────────────────────────────────────────────────────────────

CREATE DATABASE IF NOT EXISTS appdb CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Utilisateur pour connexions locales (dev)
CREATE USER IF NOT EXISTS 'webuser'@'localhost' IDENTIFIED BY 'webpass123';
GRANT ALL PRIVILEGES ON appdb.* TO 'webuser'@'localhost';

-- Utilisateur pour connexions distantes (VM2 → VM3 sur OpenShift)
CREATE USER IF NOT EXISTS 'webuser'@'%' IDENTIFIED BY 'webpass123';
GRANT ALL PRIVILEGES ON appdb.* TO 'webuser'@'%';

FLUSH PRIVILEGES;

-- Les tables sont créées automatiquement au démarrage de l'app (index.js)
