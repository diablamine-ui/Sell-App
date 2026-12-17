-- Dilam B' — schéma D1 (idempotent : peut être rejoué sans risque)

-- Documents applicatifs (livres, configuration boutique, stats, ventes).
-- Même logique « collection / identifiant » que Firebase, pour une migration fidèle.
CREATE TABLE IF NOT EXISTS docs (
  col        TEXT    NOT NULL,
  id         TEXT    NOT NULL,
  data       TEXT    NOT NULL,          -- JSON
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (col, id)
);

-- Sessions admin (on ne stocke que l'empreinte SHA-256 du jeton, jamais le jeton).
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT    PRIMARY KEY,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

-- Codes de connexion envoyés par email (empreinte salée uniquement).
CREATE TABLE IF NOT EXISTS login_codes (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  code_hash  TEXT    NOT NULL,
  salt       TEXT    NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts   INTEGER NOT NULL DEFAULT 0,
  used       INTEGER NOT NULL DEFAULT 0
);

-- Appareils reconnus pour l'administration : le PIN suffit sur ces appareils (empreinte du jeton uniquement).
CREATE TABLE IF NOT EXISTS devices (
  token_hash TEXT    PRIMARY KEY,
  created_at INTEGER NOT NULL,
  last_used  INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  fails      INTEGER NOT NULL DEFAULT 0
);

-- Inscrits du test d'alignement (une fiche par adresse e-mail).
CREATE TABLE IF NOT EXISTS leads (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  prenom     TEXT    NOT NULL,
  email      TEXT    NOT NULL UNIQUE,
  whatsapp   TEXT,
  answers    TEXT    NOT NULL,
  scores     TEXT    NOT NULL,
  profile    TEXT    NOT NULL,
  source     TEXT,
  token      TEXT    NOT NULL UNIQUE,
  stage      INTEGER NOT NULL DEFAULT 0,   -- 0 : résultat envoyé, 1 : J2 envoyé, 2 : série terminée
  unsub      INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS leads_due ON leads(unsub, stage, created_at);

-- Inscrits du test « Quel est ton piège à table ? » (Mon guide minceur), une fiche par adresse e-mail.
CREATE TABLE IF NOT EXISTS leads_piege (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  prenom     TEXT    NOT NULL,
  email      TEXT    NOT NULL UNIQUE,
  whatsapp   TEXT,
  answers    TEXT    NOT NULL,
  piege      TEXT    NOT NULL,              -- A petites bouchées, B part trop grande, C faim du soir, D sucre bu
  second     TEXT,
  goal       TEXT,
  source     TEXT,
  token      TEXT    NOT NULL UNIQUE,
  stage      INTEGER NOT NULL DEFAULT 0,   -- dernier e-mail envoyé : 0 résultat, 1 J+1, 2 J+3, 3 J+5, 4 J+7
  unsub      INTEGER NOT NULL DEFAULT 0
);

-- Limiteur de requêtes (anti-abus).
CREATE TABLE IF NOT EXISTS rl (
  k   TEXT    PRIMARY KEY,
  n   INTEGER NOT NULL,
  exp INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS rl_exp ON rl(exp);

-- Statistiques : un compteur par jour, par page, par source (pub) et par type. Aucune donnée personnelle.
CREATE TABLE IF NOT EXISTS hits (
  day  TEXT    NOT NULL,             -- AAAA-MM-JJ (heure d'Abidjan)
  slug TEXT    NOT NULL,
  src  TEXT    NOT NULL,
  type TEXT    NOT NULL,             -- visite | clic
  n    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, slug, src, type)
);

-- Commandes d'ebooks payées en ligne (Paystack).
CREATE TABLE IF NOT EXISTS orders (
  reference  TEXT    PRIMARY KEY,
  slug       TEXT    NOT NULL,
  email      TEXT    NOT NULL,
  amount     INTEGER NOT NULL,          -- en FCFA
  status     TEXT    NOT NULL DEFAULT 'pending',  -- pending | paid | mismatch
  created_at INTEGER NOT NULL,
  paid_at    INTEGER,
  channel    TEXT,
  reminded   INTEGER NOT NULL DEFAULT 0,       -- relance « paiement pas allé au bout » envoyée
  mailed     INTEGER NOT NULL DEFAULT 0,
  dl         TEXT    NOT NULL DEFAULT '{}', -- nombre de téléchargements par fichier
  meta       TEXT    NOT NULL DEFAULT '{}'  -- fbp, fbc, navigateur : pour l'événement Purchase de Meta
);
CREATE INDEX IF NOT EXISTS orders_email ON orders(email);
