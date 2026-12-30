const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const { google } = require('googleapis');
const { GoogleGenerativeAI } = require('@google/generative-ai');
require('dotenv').config();
const { analyzeEmailWithAI } = require('./services/aiService');
const { pool, initDB } = require('./db');

const app = express();
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';
const IS_PROD = process.env.NODE_ENV === 'production';
const SESSION_SECRET = process.env.SESSION_SECRET || 'pandey-mail-cockpit-dev-secret-change-in-prod';
const COOKIE_NAME = 'pmc_session';

app.set('trust proxy', 1);

app.use(cors({
  origin: FRONTEND_URL,
  credentials: true
}));
app.use(express.json({ limit: '25mb' }));

// Gemini AI Client
const genAI = process.env.GEMINI_API_KEY
  ? new GoogleGenerativeAI(process.env.GEMINI_API_KEY)
  : null;

// --- Session Cookie Helpers (Zero external dependencies) ---
function signValue(val) {
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(val).digest('base64url');
  return `${val}.${sig}`;
}

function verifyValue(signed) {
  if (!signed || !signed.includes('.')) return null;
  const [val, sig] = signed.split('.');
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(val).digest('base64url');
  if (sig === expected) return val;
  return null;
}

function parseCookies(header = '') {
  const out = {};
  header.split(';').forEach(part => {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      out[k] = decodeURIComponent(v);
    }
  });
  return out;
}

function setSessionCookie(res, ownerId) {
  const signed = signValue(ownerId);
  res.cookie(COOKIE_NAME, signed, {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: IS_PROD ? 'none' : 'lax',
    maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
    path: '/'
  });
}

// Middleware: attach req.ownerId from signed cookie (or create one if requested)
app.use((req, res, next) => {
  const cookies = parseCookies(req.headers.cookie || '');
  const existing = verifyValue(cookies[COOKIE_NAME]);
  if (existing) {
    req.ownerId = existing;
  } else {
    req.ownerId = null;
  }
  next();
});

function ensureOwnerId(req, res) {
  if (!req.ownerId) {
    req.ownerId = 'usr_' + crypto.randomBytes(16).toString('hex');
    setSessionCookie(res, req.ownerId);
  }
  return req.ownerId;
}

// In-memory fallback map when DATABASE_URL is not set: Map<ownerId, Map<email, tokens>>
const memoryAccounts = new Map();

function createOAuthClient() {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI
  );
}

const ACCOUNT_COLORS = [
  'from-emerald-500 to-teal-500',
  'from-blue-500 to-cyan-500',
  'from-amber-500 to-orange-500',
  'from-rose-500 to-pink-500',
  'from-indigo-500 to-violet-500'
];

// DB helpers scoped strictly to ownerId
async function getAccountsForOwner(ownerId) {
  if (!ownerId) return [];
  if (process.env.DATABASE_URL) {
    const res = await pool.query(
      "SELECT email, tokens FROM connected_accounts WHERE owner_id = $1 AND provider = 'gmail' ORDER BY updated_at DESC",
      [ownerId]
    );
    return res.rows;
  }
  const map = memoryAccounts.get(ownerId);
  if (!map) return [];
  return Array.from(map.entries()).map(([email, tokens]) => ({ email, tokens }));
}

async function saveAccountForOwner(ownerId, email, tokens) {
  if (process.env.DATABASE_URL) {
    await pool.query(
      `INSERT INTO connected_accounts (owner_id, provider, email, tokens, updated_at)
       VALUES ($1, 'gmail', $2, $3, NOW())
       ON CONFLICT (owner_id, email)
       DO UPDATE SET tokens = EXCLUDED.tokens, updated_at = NOW()`,
      [ownerId, email, JSON.stringify(tokens)]
    );
  } else {
    if (!memoryAccounts.has(ownerId)) memoryAccounts.set(ownerId, new Map());
    memoryAccounts.get(ownerId).set(email, tokens);
  }
}

async function deleteAccountForOwner(ownerId, email) {
  if (process.env.DATABASE_URL) {
    await pool.query(
      "DELETE FROM connected_accounts WHERE owner_id = $1 AND email = $2",
      [ownerId, email]
    );
  } else if (memoryAccounts.has(ownerId)) {
    memoryAccounts.get(ownerId).delete(email);
  }
}

async function getGmailClientForOwner(ownerId, accountId) {
  const accounts = await getAccountsForOwner(ownerId);
  if (accounts.length === 0) return null;

  let chosen = accounts.find(a => a.email === accountId);
  if (!chosen) chosen = accounts[0];

  const auth = createOAuthClient();
  auth.setCredentials(chosen.tokens);
  return {
    email: chosen.email,
    gmail: google.gmail({ version: 'v1', auth })
  };
}

function decodeBody(encoded) {
  if (!encoded) return '';
  const buff = Buffer.from(encoded.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  return buff.toString('utf-8');
}

function cleanEmailBody(raw) {
  if (!raw) return '';
  let text = raw
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '');

  const cssStartPatterns = [
    /\n\s*:root\s*\{/i,
    /\n\s*\.body\s*\{/i,
    /\n\s*@media\s+/i,
    /\n\s*(p|h1|h2|h3|table|body)\s*\{[^}]*color\s*:/i
  ];
  for (const pattern of cssStartPatterns) {
    const match = text.search(pattern);
    if (match !== -1) text = text.slice(0, match);
  }

  return text
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/[\u200B-\u200F\uFEFF\u034F\u00AD]+/g, '')
    .replace(/\(https?:\/\/[^\s)]{60,}\)/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Extracts BOTH text/plain (for AI/preview) and text/html (for images & rich emails)
function extractEmailBodies(payload) {
  let plain = '';
  let html = '';

  function walk(part) {
    if (!part) return;
    const mimeType = (part.mimeType || '').toLowerCase();
    const data = part.body?.data;

    if (mimeType === 'text/plain' && data && !plain) {
      plain = decodeBody(data);
    } else if (mimeType === 'text/html' && data && !html) {
      html = decodeBody(data);
    }

    if (Array.isArray(part.parts)) {
      for (const child of part.parts) {
        walk(child);
      }
    }
  }

  walk(payload);

  // Fallback if top-level body has data directly
  if (!plain && !html && payload?.body?.data) {
    const raw = decodeBody(payload.body.data);
    if ((payload.mimeType || '').toLowerCase() === 'text/html') {
      html = raw;
    } else {
      plain = raw;
    }
  }

  return { plain, html };
}

function getHeader(headers = [], name) {
  const found = headers.find(h => h.name.toLowerCase() === name.toLowerCase());
  return found ? found.value : '';
}

function buildRawEmail({ to, cc, bcc, subject, body, attachments = [] }) {
  const boundary = '----=_PandeyMailBoundary_' + Date.now();
  const headers = [
    `To: ${to || ''}`,
    cc ? `Cc: ${cc}` : null,
    bcc ? `Bcc: ${bcc}` : null,
    `Subject: =?UTF-8?B?${Buffer.from(subject || '').toString('base64')}?=`,
    'MIME-Version: 1.0'
  ].filter(Boolean);

  if (!attachments || attachments.length === 0) {
    headers.push('Content-Type: text/plain; charset="UTF-8"');
    headers.push('');
    headers.push(body || '');
    return Buffer.from(headers.join('\r\n'))
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  }

  headers.push(`Content-Type: multipart/mixed; boundary="${boundary}"`);
  const parts = [
    ...headers,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 7bit',
    '',
    body || ''
  ];

  for (const file of attachments) {
    parts.push(`--${boundary}`);
    parts.push(`Content-Type: ${file.mimeType || 'application/octet-stream'}; name="${file.name}"`);
    parts.push(`Content-Disposition: attachment; filename="${file.name}"`);
    parts.push('Content-Transfer-Encoding: base64');
    parts.push('');
    parts.push(file.dataBase64);
  }

  parts.push(`--${boundary}--`);
  return Buffer.from(parts.join('\r\n'))
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

const DEMO_EMAILS = [
  {
    id: 'demo_1',
    accountId: 'gmail_demo',
    accountEmail: 'demo@pandeymail.app',
    provider: 'Gmail (Demo)',
    sender: 'TCS Careers (Demo)',
    senderEmail: 'talent@tcs.com',
    subject: 'Welcome to Pandey Mail Cockpit — Live Demo Inbox',
    preview: 'This is a safe demo inbox. Click "+ Add Account" to connect your own Gmail securely with session isolation.',
    body: 'Hi there!\n\nWelcome to Pandey Mail Cockpit. You are currently viewing the isolated Demo Mode so no real user emails are ever exposed.\n\nTry out:\n• AI Thread Summary & Action Items\n• Tone-aware AI Replies (Professional, Friendly, Short)\n• Gmail-style Floating Compose with AI drafting\n\nWhen you are ready, click your Account menu → Add Account to connect your own Gmail.',
    bodyHtml: '',
    time: '10:15 AM',
    timestamp: Date.now() - 1000 * 60 * 10,
    unread: true,
    starred: true,
    category: 'primary',
    urgency: 'URGENT',
    summary: [
      'You are safely viewing the public Demo Cockpit.',
      'Each logged-in user gets an isolated encrypted session.'
    ],
    actionItems: ['Explore AI summaries and compose features, or connect your own Gmail.'],
    suggestions: ['Thanks for the walkthrough! Excited to try Pandey Mail Cockpit.']
  },
  {
    id: 'demo_2',
    accountId: 'gmail_demo',
    accountEmail: 'demo@pandeymail.app',
    provider: 'Gmail (Demo)',
    sender: 'Pandey Cockpit AI',
    senderEmail: 'assistant@pandeymail.app',
    subject: 'How Session Isolation Protects Your Privacy',
    preview: 'Every visitor receives their own signed HttpOnly session cookie.',
    body: 'Hello!\n\nIn this release, connected Gmail accounts are strictly scoped to your browser session ID.\nOther visitors on the live site will only see this Demo Inbox — never your personal emails.\n\nBest regards,\nPandey Mail Cockpit',
    bodyHtml: '',
    time: '09:40 AM',
    timestamp: Date.now() - 1000 * 60 * 60,
    unread: false,
    starred: false,
    category: 'primary',
    urgency: 'NORMAL',
    summary: ['Strict per-user session isolation is enabled.', 'Zero cross-user data leakage.'],
    actionItems: [],
    suggestions: ['Sounds great, thank you!']
  }
];

// 1. Start Google OAuth Login (creates isolated session ID & passes it via signed state)
app.get('/auth/google', (req, res) => {
  const ownerId = ensureOwnerId(req, res);
  const state = signValue(ownerId);
  const oauth2Client = createOAuthClient();
  const authUrl = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'select_account consent',
    state,
    scope: [
      'https://www.googleapis.com/auth/gmail.readonly',
      'https://www.googleapis.com/auth/gmail.modify',
      'https://www.googleapis.com/auth/gmail.send',
      'https://www.googleapis.com/auth/gmail.compose',
      'https://www.googleapis.com/auth/userinfo.email'
    ]
  });
  res.redirect(authUrl);
});

// 2. OAuth Callback (saves Gmail account strictly under verified ownerId)
app.get('/auth/google/callback', async (req, res) => {
  const { code, state } = req.query;
  try {
    const ownerId = verifyValue(state) || ensureOwnerId(req, res);
    setSessionCookie(res, ownerId);

    const oauth2Client = createOAuthClient();
    const { tokens } = await oauth2Client.getToken(code);
    oauth2Client.setCredentials(tokens);

    const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
    const profile = await oauth2.userinfo.get();
    const email = profile.data.email;

    await saveAccountForOwner(ownerId, email, tokens);
    console.log(`💾 Saved Gmail account ${email} for session ${ownerId.slice(0, 10)}...`);

    res.redirect(`${FRONTEND_URL}?connected=gmail&account=${encodeURIComponent(email)}`);
  } catch (err) {
    console.error('OAuth Error:', err.message);
    res.status(500).send('Gmail OAuth connection failed. Check terminal logs.');
  }
});

// 3. List Connected Accounts (ONLY for current session ownerId)
app.get('/api/accounts', async (req, res) => {
  try {
    const rows = await getAccountsForOwner(req.ownerId);

    if (rows.length === 0) {
      return res.json([
        {
          id: 'all',
          email: 'all',
          name: 'Demo Cockpit',
          provider: 'Demo Mode (Connect Gmail)',
          unread: 1,
          urgent: 1,
          color: 'from-violet-500 to-fuchsia-500'
        },
        {
          id: 'gmail_demo',
          email: 'demo@pandeymail.app',
          name: 'demo@pandeymail.app',
          provider: 'Gmail (Demo)',
          unread: 1,
          urgent: 1,
          color: 'from-red-500 to-orange-500'
        }
      ]);
    }

    const accounts = [
      {
        id: 'all',
        email: 'all',
        name: 'Unified Cockpit',
        provider: `${rows.length} Gmail Connected`,
        unread: 0,
        urgent: 0,
        color: 'from-violet-500 to-fuchsia-500'
      },
      ...rows.map((row, idx) => ({
        id: row.email,
        email: row.email,
        name: row.email,
        provider: 'Gmail (Live)',
        unread: 0,
        urgent: 0,
        color: ACCOUNT_COLORS[idx % ACCOUNT_COLORS.length]
      }))
    ];

    res.json(accounts);
  } catch (err) {
    console.error('Accounts Error:', err.message);
    res.status(500).json({ error: 'Failed to load accounts.' });
  }
});

// 4. Disconnect Account (ONLY from current session)
app.delete('/api/accounts/:email', async (req, res) => {
  if (!req.ownerId) return res.status(401).json({ error: 'No active session.' });
  const email = decodeURIComponent(req.params.email);
  try {
    await deleteAccountForOwner(req.ownerId, email);
    console.log(`🔌 Disconnected ${email} for session ${req.ownerId.slice(0, 10)}...`);
    res.json({ success: true, email });
  } catch (err) {
    console.error('Disconnect Error:', err.message);
    res.status(500).json({ error: 'Failed to disconnect account.' });
  }
});

async function fetchEmailsForAccount(email, tokens, maxResults = 25) {
  const auth = createOAuthClient();
  auth.setCredentials(tokens);
  const gmail = google.gmail({ version: 'v1', auth });

  const listRes = await gmail.users.messages.list({
    userId: 'me',
    maxResults,
    q: 'in:inbox OR in:sent OR in:drafts'
  });

  const messages = listRes.data.messages || [];
  return Promise.all(
    messages.map(async (m, idx) => {
      const msg = await gmail.users.messages.get({ userId: 'me', id: m.id, format: 'full' });
      const headers = msg.data.payload?.headers || [];
      const fromRaw = getHeader(headers, 'From');
      const toRaw = getHeader(headers, 'To');
      const subject = getHeader(headers, 'Subject') || '(No Subject)';
      const dateRaw = getHeader(headers, 'Date');
      const timestamp = Number(msg.data.internalDate) || (dateRaw ? new Date(dateRaw).getTime() : Date.now());

      const { plain, html } = extractEmailBodies(msg.data.payload);
      const cleanBody = cleanEmailBody(plain || html || msg.data.snippet || '');
      const cleanSnippet = cleanEmailBody(msg.data.snippet || '');

      const labelIds = msg.data.labelIds || [];
      const isUnread = labelIds.includes('UNREAD');
      const isStarred = labelIds.includes('STARRED');
      const isTrashed = labelIds.includes('TRASH');
      const isDraft = labelIds.includes('DRAFT');
      const isSent = labelIds.includes('SENT');

      const sender = isSent || isDraft
        ? `To: ${toRaw.split('<')[0].replace(/"/g, '').trim() || toRaw || '(Draft)'}`
        : (fromRaw.split('<')[0].replace(/"/g, '').trim() || fromRaw);
      const senderEmail = isSent || isDraft
        ? ((toRaw.match(/<(.+)>/) || [])[1] || toRaw)
        : ((fromRaw.match(/<(.+)>/) || [])[1] || fromRaw);

      let ai = null;
      if (process.env.DATABASE_URL) {
        const cached = await pool.query(
          'SELECT urgency, summary, action_items, suggestions FROM email_ai_cache WHERE email_id = $1',
          [m.id]
        );
        if (cached.rows.length > 0) {
          const row = cached.rows[0];
          ai = {
            urgency: row.urgency,
            summary: row.summary,
            actionItems: row.action_items,
            suggestions: row.suggestions
          };
        }
      }

      if (!ai && !isSent && !isDraft && idx < 3) {
        ai = await analyzeEmailWithAI({ sender, subject, body: cleanBody, snippet: cleanSnippet });
        if (ai && process.env.DATABASE_URL) {
          await pool.query(
            `INSERT INTO email_ai_cache (email_id, account_email, urgency, summary, action_items, suggestions)
             VALUES ($1, $2, $3, $4, $5, $6)
             ON CONFLICT (email_id) DO NOTHING`,
            [
              m.id,
              email,
              ai.urgency || 'NORMAL',
              JSON.stringify(ai.summary || []),
              JSON.stringify(ai.actionItems || []),
              JSON.stringify(ai.suggestions || [])
            ]
          );
        }
      }

      const lowerSub = (subject + ' ' + cleanSnippet).toLowerCase();
      const fallbackUrgent = /urgent|deadline|action required|action needed|secrets detected|deploy failed|interview|reminder|important|slot/.test(lowerSub);

      return {
        id: m.id,
        threadId: msg.data.threadId,
        accountId: email,
        accountEmail: email,
        provider: 'Gmail',
        sender,
        senderEmail,
        subject,
        preview: cleanSnippet,
        body: cleanBody,
        bodyHtml: html || '',
        time: new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        timestamp,
        unread: isUnread,
        starred: isStarred,
        trashed: isTrashed,
        archived: !labelIds.includes('INBOX') && !isSent && !isDraft && !isTrashed,
        category: isDraft ? 'drafts' : isSent ? 'sent' : 'primary',
        urgency: isSent || isDraft ? 'NORMAL' : (ai?.urgency || (fallbackUrgent ? 'URGENT' : 'NORMAL')),
        summary: ai?.summary?.length ? ai.summary : [cleanSnippet || 'Open email to read full details.'],
        actionItems: ai?.actionItems || [],
        suggestions: ai?.suggestions?.length
          ? ai.suggestions
          : ['Thank you for the update! I will get back to you shortly.', 'Received with thanks.']
      };
    })
  );
}

// 5. Fetch Emails (Demo Mode if unauthenticated; strictly isolated if logged in)
app.get('/api/emails', async (req, res) => {
  const accounts = await getAccountsForOwner(req.ownerId);
  if (accounts.length === 0) {
    return res.json(DEMO_EMAILS);
  }

  const { accountId = 'all' } = req.query;

  try {
    if (accountId !== 'all') {
      const target = accounts.find(a => a.email === accountId);
      if (!target) return res.status(403).json({ error: 'Account not in your session.' });
      const list = await fetchEmailsForAccount(target.email, target.tokens, 30);
      return res.json(list.sort((a, b) => b.timestamp - a.timestamp));
    }

    const perAccount = accounts.length > 2 ? 15 : 20;
    const results = await Promise.all(
      accounts.map(acc =>
        fetchEmailsForAccount(acc.email, acc.tokens, perAccount).catch(err => {
          console.error(`Fetch failed for ${acc.email}:`, err.message);
          return [];
        })
      )
    );
    const merged = results.flat().sort((a, b) => b.timestamp - a.timestamp);
    res.json(merged);
  } catch (err) {
    console.error('Gmail Fetch Error:', err.message);
    res.status(500).json({ error: 'Failed to fetch Gmail messages' });
  }
});

// 6. Send Email (Session-isolated)
app.post('/api/emails/send', async (req, res) => {
  const { accountId, to, cc, bcc, subject, body, threadId, attachments } = req.body;
  const client = await getGmailClientForOwner(req.ownerId, accountId);
  if (!client) return res.status(401).json({ error: 'Connect your Gmail account first to send real emails.' });
  if (!to || !subject) return res.status(400).json({ error: 'Recipient and subject are required.' });

  try {
    const raw = buildRawEmail({ to, cc, bcc, subject, body, attachments });
    const requestBody = { raw };
    if (threadId) requestBody.threadId = threadId;

    const sent = await client.gmail.users.messages.send({ userId: 'me', requestBody });
    console.log(`✉️ Sent from ${client.email} to ${to} (ID: ${sent.data.id})`);
    res.json({ success: true, id: sent.data.id, accountEmail: client.email });
  } catch (err) {
    console.error('Send Email Error:', err.message);
    res.status(500).json({ error: 'Failed to send email.' });
  }
});

// 7. Save Draft (Session-isolated)
app.post('/api/drafts', async (req, res) => {
  const { accountId, to, cc, bcc, subject, body, attachments } = req.body;
  const client = await getGmailClientForOwner(req.ownerId, accountId);
  if (!client) return res.status(401).json({ error: 'Connect your Gmail account first to save drafts.' });

  try {
    const raw = buildRawEmail({ to, cc, bcc, subject, body, attachments });
    const draft = await client.gmail.users.drafts.create({
      userId: 'me',
      requestBody: { message: { raw } }
    });
    res.json({ success: true, id: draft.data.id, messageId: draft.data.message?.id, accountEmail: client.email });
  } catch (err) {
    console.error('Draft Save Error:', err.message);
    res.status(500).json({ error: 'Failed to save draft.' });
  }
});

// 8. Real Gmail Actions (Session-isolated)
app.post('/api/emails/:id/action', async (req, res) => {
  const { id } = req.params;
  const { action, accountId } = req.body;
  const client = await getGmailClientForOwner(req.ownerId, accountId);
  if (!client) return res.status(401).json({ error: 'No Gmail account connected in your session.' });

  try {
    if (action === 'trash') {
      await client.gmail.users.messages.trash({ userId: 'me', id });
    } else if (action === 'untrash') {
      await client.gmail.users.messages.untrash({ userId: 'me', id });
    } else {
      const addLabelIds = [];
      const removeLabelIds = [];
      if (action === 'read') removeLabelIds.push('UNREAD');
      if (action === 'unread') addLabelIds.push('UNREAD');
      if (action === 'star') addLabelIds.push('STARRED');
      if (action === 'unstar') removeLabelIds.push('STARRED');
      if (action === 'archive') removeLabelIds.push('INBOX');
      if (action === 'unarchive') addLabelIds.push('INBOX');

      await client.gmail.users.messages.modify({
        userId: 'me',
        id,
        requestBody: { addLabelIds, removeLabelIds }
      });
    }

    res.json({ success: true, id, action });
  } catch (err) {
    console.error('Gmail Action Error:', err.message);
    res.status(500).json({ error: `Failed to apply action: ${action}` });
  }
});

// 9. AI Draft Generator ("Describe your message")
app.post('/api/ai/draft', async (req, res) => {
  const { prompt, tone = 'professional', currentSubject = '' } = req.body;
  if (!prompt?.trim()) return res.status(400).json({ error: 'Prompt is required.' });

  if (!genAI) {
    return res.json({
      subject: currentSubject || 'Regarding your request',
      body: `Hi,\n\n${prompt}\n\nBest regards,\nKaushlendra Pandey`
    });
  }

  try {
    const model = genAI.getGenerativeModel({ model: 'gemini-3.5-flash-lite' });
    const fullPrompt = `You are an email writing assistant. Write a ${tone} email based on: "${prompt}".
Return strictly valid JSON with no markdown fences:
{"subject": "Concise subject line", "body": "Ready-to-send email body"}`;

    const result = await model.generateContent(fullPrompt);
    const text = result.response.text().replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(text);
    res.json(parsed);
  } catch (err) {
    console.error('AI Draft Error:', err.message);
    res.status(500).json({ error: 'Failed to generate AI draft.' });
  }
});

// 10. Request Test Access (Saves user email to DB so you can add them in Google Cloud Console)
app.post('/api/request-access', async (req, res) => {
  const { email } = req.body;
  if (!email || !email.includes('@')) {
    return res.status(400).json({ error: 'Please enter a valid Gmail address.' });
  }
  try {
    if (process.env.DATABASE_URL) {
      await pool.query(
        `INSERT INTO access_requests (email) VALUES ($1) ON CONFLICT (email) DO NOTHING`,
        [email.trim().toLowerCase()]
      );
    }
    console.log(`📩 New Test Access Request: ${email}`);
    res.json({ success: true });
  } catch (err) {
    console.error('Request Access Error:', err.message);
    res.status(500).json({ error: 'Failed to save request.' });
  }
});

// View pending access requests (for admin check)
app.get('/api/access-requests', async (req, res) => {
  try {
    if (!process.env.DATABASE_URL) return res.json([]);
    const result = await pool.query(
      'SELECT email, status, created_at FROM access_requests ORDER BY created_at DESC'
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch requests.' });
  }
});

// 11. Health Check (for Render / UptimeRobot)
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'Pandey Mail Cockpit Backend' });
});

const PORT = process.env.PORT || 8000;
app.listen(PORT, async () => {
  console.log(`🚀 Pandey Mail Cockpit Backend running on http://localhost:${PORT}`);
  await initDB();
});
