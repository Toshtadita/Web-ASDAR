-- =========================================================================
-- BASE DE DATOS DE ASDAR (Cloudflare D1, motor SQLite)
-- Crea las tablas y carga el contenido que ya tenía la página.
-- Ejecutar una sola vez:
--   npx wrangler d1 execute asdar --remote --file migrations/0001_inicial.sql
-- =========================================================================

-- Avisos a la comunidad
CREATE TABLE IF NOT EXISTS avisos (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    titulo          TEXT    NOT NULL,
    texto           TEXT    NOT NULL,
    categoria       TEXT    NOT NULL DEFAULT 'General',
    franja          TEXT    NOT NULL DEFAULT '',   -- frase corta para la franja del Inicio
    imagen_url      TEXT    NOT NULL DEFAULT '',   -- dirección pública de la imagen
    imagen_clave    TEXT    NOT NULL DEFAULT '',   -- nombre del archivo en R2 (vacío si es estática)
    imagen_alt      TEXT    NOT NULL DEFAULT '',   -- descripción de la imagen (accesibilidad)
    publicado       INTEGER NOT NULL DEFAULT 1,
    destacado       INTEGER NOT NULL DEFAULT 0,    -- 1 = sale en el Inicio (solo uno a la vez)
    creado_en       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    actualizado_en  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    actualizado_por TEXT    NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_avisos_publicados ON avisos (publicado, creado_en DESC);

-- Documentos institucionales (PDF)
CREATE TABLE IF NOT EXISTS documentos (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    titulo          TEXT    NOT NULL,
    descripcion     TEXT    NOT NULL DEFAULT '',
    categoria       TEXT    NOT NULL DEFAULT 'Otros',
    archivo_url     TEXT    NOT NULL,
    archivo_clave   TEXT    NOT NULL DEFAULT '',
    tamano          INTEGER NOT NULL DEFAULT 0,       -- en bytes
    publicado       INTEGER NOT NULL DEFAULT 1,
    creado_en       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    actualizado_en  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    actualizado_por TEXT    NOT NULL DEFAULT ''
);

-- Datos generales que se pueden cambiar sin tocar el código
CREATE TABLE IF NOT EXISTS ajustes (
    clave           TEXT PRIMARY KEY,
    valor           TEXT NOT NULL,
    actualizado_en  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    actualizado_por TEXT NOT NULL DEFAULT ''
);

-- Registro de cambios: quién hizo qué y cuándo
CREATE TABLE IF NOT EXISTS registro (
    id      INTEGER PRIMARY KEY AUTOINCREMENT,
    correo  TEXT NOT NULL,
    accion  TEXT NOT NULL,
    detalle TEXT NOT NULL DEFAULT '',
    fecha   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- -------------------------------------------------------------------------
-- Contenido inicial (lo que la página ya mostraba)
-- -------------------------------------------------------------------------

INSERT INTO avisos (titulo, texto, categoria, franja, imagen_url, imagen_alt, publicado, destacado, actualizado_por)
SELECT
    'El Fenómeno del Niño llegó: cuidemos juntos el agua',
    'El agua es un recurso vital para nuestra comunidad, por eso desde ASDAR invitamos a todos los suscriptores a hacer un uso responsable y consciente del servicio. Pequeñas acciones como cerrar bien las llaves, reparar fugas y evitar el desperdicio ayudan a proteger este recurso para todos.',
    'Ahorro de agua',
    'Fenómeno del Niño: cuidemos juntos el agua.',
    '/img/aviso-fenomeno-del-nino-web.jpg',
    'Pieza de ASDAR: El Fenómeno del Niño llegó, debemos unirnos en torno al ahorro de agua',
    1, 1, 'contenido inicial'
WHERE NOT EXISTS (SELECT 1 FROM avisos);

INSERT INTO documentos (titulo, descripcion, categoria, archivo_url, tamano, actualizado_por)
SELECT
    'Estatutos de ASDAR',
    'Documento que establece la organización, principios, objetivos, derechos, obligaciones y funcionamiento de la asociación.',
    'Estatutos',
    '/documentos/estatutos-asdar.pdf',
    459320,
    'contenido inicial'
WHERE NOT EXISTS (SELECT 1 FROM documentos);

INSERT OR IGNORE INTO ajustes (clave, valor, actualizado_por) VALUES
    ('pago_dias',   'sábados y domingos',             'contenido inicial'),
    ('pago_horas',  '9:00 a. m. a 4:00 p. m.',        'contenido inicial'),
    ('facturacion', 'los primeros 10 días del mes',   'contenido inicial'),
    ('telefono',    '311 796 3193',                   'contenido inicial'),
    ('direccion',   'Cra. 50 #146 Sur-390',           'contenido inicial'),
    ('municipio',   'Caldas, Antioquia',              'contenido inicial');
