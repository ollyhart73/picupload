require('dotenv').config();

const express = require('express');
const multer  = require('multer');
const nodemailer = require('nodemailer');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;
const MAX_MB = parseInt(process.env.MAX_FILE_SIZE_MB || '20', 10);

// ---------------------------------------------------------------------------
// Upload directory
// ---------------------------------------------------------------------------
const UPLOAD_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// ---------------------------------------------------------------------------
// Multer – store temporarily, then attach to email
// ---------------------------------------------------------------------------
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e6);
    cb(null, unique + path.extname(file.originalname));
  },
});

const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/tiff'];

const upload = multer({
  storage,
  limits: { fileSize: MAX_MB * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Nur Bilddateien erlaubt (JPEG, PNG, WebP, GIF, TIFF).'));
    }
  },
});

// ---------------------------------------------------------------------------
// Nodemailer transport
// ---------------------------------------------------------------------------
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: parseInt(process.env.SMTP_PORT || '587', 10),
  secure: process.env.SMTP_SECURE === 'true',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

// ---------------------------------------------------------------------------
// Static files
// ---------------------------------------------------------------------------
app.use(express.static(path.join(__dirname, 'public')));

// ---------------------------------------------------------------------------
// Upload endpoint
// ---------------------------------------------------------------------------
app.post('/upload', upload.array('images', 10), async (req, res) => {
  const { name, email, description, rights } = req.body;
  const files = req.files || [];

  // --- Validation ---
  if (!name || !email || !description || rights !== 'true') {
    cleanupFiles(files);
    return res.status(400).json({ error: 'Bitte alle Felder ausfüllen und die Rechteabtretung bestätigen.' });
  }

  if (files.length === 0) {
    return res.status(400).json({ error: 'Bitte mindestens ein Bild hochladen.' });
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    cleanupFiles(files);
    return res.status(400).json({ error: 'Ungültige E-Mail-Adresse.' });
  }

  // --- Build email ---
  const attachments = files.map(f => ({
    filename: f.originalname,
    path: f.path,
  }));

  const submittedAt = new Date().toLocaleString('de-DE', { timeZone: 'Europe/Berlin' });

  const htmlBody = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; color: #222;">
      <h2 style="color: #1a1a2e; border-bottom: 2px solid #e63946; padding-bottom: 8px;">
        Neue Bild-Einsendung
      </h2>
      <table style="width:100%; border-collapse:collapse; margin-top:16px;">
        <tr>
          <td style="padding:8px 12px; background:#f4f4f4; font-weight:bold; width:40%;">Name</td>
          <td style="padding:8px 12px;">${escapeHtml(name)}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px; background:#f4f4f4; font-weight:bold;">E-Mail</td>
          <td style="padding:8px 12px;">${escapeHtml(email)}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px; background:#f4f4f4; font-weight:bold;">Beschreibung</td>
          <td style="padding:8px 12px; white-space:pre-wrap;">${escapeHtml(description)}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px; background:#f4f4f4; font-weight:bold;">Rechteabtretung</td>
          <td style="padding:8px 12px; color:#2a9d8f; font-weight:bold;">Bestätigt ✓</td>
        </tr>
        <tr>
          <td style="padding:8px 12px; background:#f4f4f4; font-weight:bold;">Eingereicht am</td>
          <td style="padding:8px 12px;">${submittedAt}</td>
        </tr>
        <tr>
          <td style="padding:8px 12px; background:#f4f4f4; font-weight:bold;">Anzahl Bilder</td>
          <td style="padding:8px 12px;">${files.length}</td>
        </tr>
      </table>
      <p style="margin-top:24px; font-size:12px; color:#888;">
        Diese E-Mail wurde automatisch über das Bild-Upload-Formular generiert.
      </p>
    </div>
  `;

  try {
    await transporter.sendMail({
      from: `"${process.env.SENDER_NAME || 'Bild-Upload'}" <${process.env.SMTP_USER}>`,
      to: process.env.RECIPIENT_EMAIL,
      replyTo: `"${name}" <${email}>`,
      subject: `Neue Bildeinsendung von ${name}`,
      html: htmlBody,
      attachments,
    });

    // Send confirmation to submitter
    await transporter.sendMail({
      from: `"${process.env.SENDER_NAME || 'Bild-Upload'}" <${process.env.SMTP_USER}>`,
      to: `"${name}" <${email}>`,
      subject: 'Ihre Bildeinsendung ist eingegangen',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; color: #222;">
          <h2 style="color: #1a1a2e; border-bottom: 2px solid #e63946; padding-bottom: 8px;">
            Vielen Dank, ${escapeHtml(name)}!
          </h2>
          <p>Ihre Einsendung mit <strong>${files.length} Bild(ern)</strong> ist bei uns eingegangen.</p>
          <p>Wir werden Ihre Bilder prüfen und uns gegebenenfalls bei Ihnen melden.</p>
          <hr style="border:none; border-top:1px solid #eee; margin:24px 0;">
          <p style="font-size:12px; color:#888;">
            Dies ist eine automatisch generierte Bestätigungs-E-Mail.
          </p>
        </div>
      `,
    });

    cleanupFiles(files);
    return res.json({ success: true });
  } catch (err) {
    console.error('Mail error:', err);
    cleanupFiles(files);
    return res.status(500).json({ error: 'E-Mail konnte nicht gesendet werden. Bitte versuchen Sie es später erneut.' });
  }
});

// ---------------------------------------------------------------------------
// Multer error handler
// ---------------------------------------------------------------------------
app.use((err, _req, res, _next) => {
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: `Datei zu groß. Maximale Größe: ${MAX_MB} MB.` });
  }
  return res.status(400).json({ error: err.message });
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function cleanupFiles(files) {
  files.forEach(f => {
    fs.unlink(f.path, () => {});
  });
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------
app.listen(PORT, () => {
  console.log(`PicUpload läuft auf http://localhost:${PORT}`);
});
