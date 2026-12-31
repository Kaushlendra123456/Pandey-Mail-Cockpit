'use client';

import React, { useEffect, useState, useRef } from 'react';
import {
  Mail, Sparkles, AlertCircle, Send, Clock, Plus, Search, CheckCircle2,
  Zap, ShieldCheck, Star, Paperclip, Archive, Trash2, Settings,
  SlidersHorizontal, X, Inbox, EyeOff, CheckCheck, Newspaper,
  RefreshCw, ChevronDown, Sun, Moon, Check, ShieldAlert, BellOff,
  ListChecks, RotateCcw, Timer, Pin, FileText, CalendarPlus, Command,
  CheckSquare, Square, PenTool, FileEdit, Link2, Smile, Loader2, LogOut,
  Menu, ArrowLeft
} from 'lucide-react';
import GmailCompose from '../components/GmailCompose';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

const REPLY_TEMPLATES = [
  { id: 't1', label: 'PFA Resume', text: 'Hi,\n\nPlease find my updated resume attached for your reference. Looking forward to hearing from you.\n' },
  { id: 't2', label: 'Available 4 PM', text: 'Hi,\n\nI am available tomorrow at 4:00 PM IST. Please let me know if that works for you.\n' },
  { id: 't3', label: 'Will Review & Update', text: 'Received with thanks. I will review this carefully and share an update shortly.\n' },
];

const SIGNATURES = {
  personal: '\nBest regards,\nKaushlendra Pandey',
  college: '\nRegards,\nKaushlendra Pandey\nB.Sc. IT | KES Shroff College',
  work: '\nBest,\nKaushlendra\nPandey Universe'
};

// Sandboxed HTML + Images Viewer (renders newsletters/banners cleanly like Gmail)
function EmailHtmlViewer({ html, plainText, isDark, bgCard, bodySizeClass }) {
  const iframeRef = useRef(null);
  const [iframeHeight, setIframeHeight] = useState(260);

  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe || !html) return;

    const resize = () => {
      try {
        const doc = iframe.contentDocument || iframe.contentWindow?.document;
        if (!doc) return;
        const height = Math.max(
          doc.documentElement?.scrollHeight || 0,
          doc.body?.scrollHeight || 0,
          160
        );
        setIframeHeight(height + 24);
      } catch {
        // cross-origin guard
      }
    };

    const handleLoad = () => {
      resize();
      try {
        const doc = iframe.contentDocument || iframe.contentWindow?.document;
        const imgs = doc?.querySelectorAll('img') || [];
        imgs.forEach((img) => {
          img.addEventListener('load', resize);
          img.addEventListener('error', resize);
        });
      } catch {
        // ignore
      }
      setTimeout(resize, 400);
      setTimeout(resize, 1200);
    };

    iframe.addEventListener('load', handleLoad);
    return () => iframe.removeEventListener('load', handleLoad);
  }, [html]);

  if (!html) {
    return (
      <div className={`p-4 md:p-5 rounded-2xl border ${bgCard} whitespace-pre-line break-words ${bodySizeClass}`}>
        {plainText}
      </div>
    );
  }

  const srcDoc = `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <base target="_blank" />
    <style>
      body {
        margin: 0;
        padding: 16px;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
        font-size: 14px;
        line-height: 1.5;
        background: #ffffff;
        color: #18181b;
        word-wrap: break-word;
        overflow-wrap: break-word;
      }
      img {
        max-width: 100% !important;
        height: auto !important;
      }
      table {
        max-width: 100% !important;
      }
      a {
        color: #4f46e5;
      }
    </style>
  </head>
  <body>${html}</body>
</html>`;

  return (
    <div className={`rounded-2xl border overflow-hidden ${isDark ? 'border-zinc-800 bg-white' : 'border-zinc-200 bg-white'}`}>
      <iframe
        ref={iframeRef}
        title="Email Content"
        srcDoc={srcDoc}
        sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        style={{ width: '100%', height: `${iframeHeight}px`, border: '0', display: 'block' }}
      />
    </div>
  );
}

// Gmail-style Skeleton Loader for Email List
function EmailSkeletonList({ isDark }) {
  const cardBg = isDark ? 'bg-zinc-900/60 border-zinc-800/70' : 'bg-white border-zinc-200';
  const barBg = isDark ? 'bg-zinc-800' : 'bg-zinc-200';
  return (
    <div className="space-y-2">
      {[1, 2, 3, 4, 5].map((i) => (
        <div key={i} className={`p-3.5 rounded-2xl border ${cardBg} animate-pulse space-y-2.5`}>
          <div className="flex items-center justify-between">
            <div className={`h-3 w-28 rounded ${barBg}`} />
            <div className={`h-2.5 w-10 rounded ${barBg}`} />
          </div>
          <div className={`h-3.5 w-3/4 rounded ${barBg}`} />
          <div className={`h-2.5 w-full rounded ${barBg}`} />
          <div className="flex gap-1.5 pt-1">
            <div className={`h-4 w-14 rounded-full ${barBg}`} />
            <div className={`h-4 w-12 rounded-full ${barBg}`} />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function MailCockpit() {
  const [accounts, setAccounts] = useState([]);
  const [emails, setEmails] = useState([]);
  const [selectedAccount, setSelectedAccount] = useState('all');
  const [activeFolder, setActiveFolder] = useState('all');
  const [selectedEmail, setSelectedEmail] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Loading & Cold-Start States
  const [isLoadingEmails, setIsLoadingEmails] = useState(true);
  const [loadingSeconds, setLoadingSeconds] = useState(0);
  const [fetchError, setFetchError] = useState(false);

  // Mobile Navigation States
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);

  // Reply states
  const [replyText, setReplyText] = useState('');
  const [replyAttachments, setReplyAttachments] = useState([]);
  const [replyAiPrompt, setReplyAiPrompt] = useState('');
  const [isGeneratingReply, setIsGeneratingReply] = useState(false);
  const [showReplyEmoji, setShowReplyEmoji] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [replyTone, setReplyTone] = useState('professional');
  const [signatureKey, setSignatureKey] = useState('personal');
  const [completedTasks, setCompletedTasks] = useState({});
  const replyFileInputRef = useRef(null);

  // Draft editing state
  const [activeDraft, setActiveDraft] = useState(null);

  // Bulk Selection State
  const [selectedIds, setSelectedIds] = useState([]);

  // Toast & Undo Send
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  // UI & Modals
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [theme, setTheme] = useState('dark');
  const [fontSize, setFontSize] = useState('md');
  const [showSettings, setShowSettings] = useState(false);
  const [showConnectModal, setShowConnectModal] = useState(false);
  const [requestEmail, setRequestEmail] = useState('');
  const [isRequestingAccess, setIsRequestingAccess] = useState(false);
  const [showComposeModal, setShowComposeModal] = useState(false);
  const [showBriefing, setShowBriefing] = useState(true);
  const [showCmdPalette, setShowCmdPalette] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');

  const [prefs, setPrefs] = useState({
    showSummary: true,
    showActionItems: true,
    showSuggestions: true,
    showUrgencyBadge: true,
    showReadTime: true,
    compactList: false
  });

  const dropdownRef = useRef(null);
  const searchInputRef = useRef(null);
  const retryTimerRef = useRef(null);
  const isDark = theme === 'dark';

  const showNotice = (msg, undoAction = null) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ msg, undoAction });
    toastTimerRef.current = setTimeout(() => setToast(null), undoAction ? 6000 : 3500);
  };

  // Track elapsed loading time for friendly cold-start messages
  useEffect(() => {
    if (!isLoadingEmails) {
      setLoadingSeconds(0);
      return;
    }
    const timer = setInterval(() => {
      setLoadingSeconds(prev => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isLoadingEmails]);

  const loadingStatusText =
    loadingSeconds >= 12
      ? 'Still starting up the server (free tier cold start). Fetching your emails…'
      : loadingSeconds >= 4
      ? 'Waking up secure mail server… please wait a few seconds.'
      : 'Fetching your emails…';

  const handleRequestAccess = async (e) => {
    e.preventDefault();
    if (!requestEmail.trim() || !requestEmail.includes('@')) {
      showNotice('⚠️ Please enter a valid Gmail address.');
      return;
    }
    setIsRequestingAccess(true);
    try {
      const res = await fetch(`${API_URL}/api/request-access`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: requestEmail })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showNotice('✅ Request submitted! You will be added to Test Users shortly.');
        setRequestEmail('');
        setShowConnectModal(false);
      } else {
        showNotice(`❌ ${data.error || 'Could not submit request'}`);
      }
    } catch {
      showNotice('❌ Backend not reachable.');
    } finally {
      setIsRequestingAccess(false);
    }
  };

  const fetchAccounts = (retryCount = 0) => {
    fetch(`${API_URL}/api/accounts`, { credentials: 'include' })
      .then(res => {
        if (!res.ok) throw new Error('accounts fetch failed');
        return res.json();
      })
      .then(data => setAccounts(Array.isArray(data) ? data : []))
      .catch(() => {
        if (retryCount < 2) {
          setTimeout(() => fetchAccounts(retryCount + 1), 3500);
        }
      });
  };

  const fetchEmails = (accountId = selectedAccount, retryCount = 0) => {
    if (retryCount === 0) {
      setIsLoadingEmails(true);
      setFetchError(false);
    }
    const url = `${API_URL}/api/emails?accountId=${encodeURIComponent(accountId)}`;
    fetch(url, { credentials: 'include' })
      .then(res => {
        if (!res.ok) throw new Error('emails fetch failed');
        return res.json();
      })
      .then(data => {
        const list = Array.isArray(data) ? data : [];
        const enriched = list.map(e => ({
          ...e,
          starred: e.starred ?? false,
          pinned: e.pinned ?? false,
          trashed: e.trashed ?? false,
          archived: e.archived ?? false,
          hasAttachment: e.hasAttachment ?? false,
          category: e.category || 'primary',
          readTime: e.readTime || (e.body?.length > 180 ? '2 min' : '1 min'),
          trustLevel: e.provider === 'Outlook' || e.senderEmail?.includes('tcs.com') ? 'verified' : 'external',
          actionItems: e.actionItems || [],
          toneReplies: {
            professional: e.suggestions?.[0] || 'Thank you for reaching out. I have received your email and will respond shortly.',
            friendly: 'Hey! Thanks for the update — really appreciate it. I will get on this right away!',
            short: 'Received with thanks. Will update you soon.'
          }
        }));
        setEmails(enriched);
        setSelectedEmail(enriched[0] || null);
        setSelectedIds([]);
        setIsLoadingEmails(false);
        setFetchError(false);
      })
      .catch(() => {
        if (retryCount < 2) {
          retryTimerRef.current = setTimeout(() => {
            fetchEmails(accountId, retryCount + 1);
          }, 3500);
        } else {
          setIsLoadingEmails(false);
          setFetchError(true);
        }
      });
  };

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem('cockpit_theme');
      const savedPrefs = localStorage.getItem('cockpit_prefs');
      const savedFont = localStorage.getItem('cockpit_font');
      if (savedTheme) setTheme(savedTheme);
      if (savedPrefs) setPrefs(prev => ({ ...prev, ...JSON.parse(savedPrefs) }));
      if (savedFont) setFontSize(savedFont);
    } catch {}

    // Immediate silent wake-up ping so Render starts waking up in parallel
    fetch(`${API_URL}/health`).catch(() => {});

    const params = new URLSearchParams(window.location.search);
    if (params.get('connected') === 'gmail') {
      const acc = params.get('account');
      showNotice(acc ? `✅ Connected ${acc}!` : '✅ Gmail connected successfully!');
      window.history.replaceState({}, document.title, '/');
    }

    return () => {
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    };
  }, []);

  useEffect(() => {
    fetchAccounts();
  }, []);

  useEffect(() => {
    fetchEmails(selectedAccount);
  }, [selectedAccount]);

  const toggleTheme = () => {
    const next = isDark ? 'light' : 'dark';
    setTheme(next);
    localStorage.setItem('cockpit_theme', next);
  };

  const changeFontSize = (size) => {
    setFontSize(size);
    localStorage.setItem('cockpit_font', size);
  };

  const updatePref = (key) => {
    setPrefs(prev => {
      const next = { ...prev, [key]: !prev[key] };
      localStorage.setItem('cockpit_prefs', JSON.stringify(next));
      return next;
    });
  };

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const currentAccount = accounts.find(a => a.id === selectedAccount) || {
    id: 'all',
    name: 'Unified Cockpit',
    provider: 'All Accounts',
    color: 'from-violet-500 to-fuchsia-500'
  };

  const disconnectAccount = async (email) => {
    try {
      const res = await fetch(`${API_URL}/api/accounts/${encodeURIComponent(email)}`, {
        method: 'DELETE',
        credentials: 'include'
      });
      if (res.ok) {
        showNotice(`🔌 Disconnected ${email}`);
        if (selectedAccount === email) setSelectedAccount('all');
        fetchAccounts();
        fetchEmails('all');
      }
    } catch {
      showNotice('❌ Could not disconnect account');
    }
  };

  const filteredEmails = emails
    .filter(email => {
      if (activeFolder === 'trash') return email.trashed;
      if (email.trashed) return false;
      if (activeFolder === 'archive') return email.archived;
      if (email.archived && activeFolder === 'all') return false;

      const q = searchQuery.toLowerCase();
      const matchesSearch =
        (email.subject || '').toLowerCase().includes(q) ||
        (email.sender || '').toLowerCase().includes(q) ||
        (email.preview || '').toLowerCase().includes(q);
      if (!matchesSearch) return false;

      if (activeFolder === 'urgent') return email.urgency === 'URGENT';
      if (activeFolder === 'unread') return email.unread;
      if (activeFolder === 'starred') return email.starred;
      if (activeFolder === 'waiting') return email.category === 'waiting';
      if (activeFolder === 'attachments') return email.hasAttachment;
      if (activeFolder === 'newsletters') return email.category === 'newsletters';
      if (activeFolder === 'sent') return email.category === 'sent';
      if (activeFolder === 'drafts') return email.category === 'drafts';
      return true;
    })
    .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCmdPalette(prev => !prev);
        return;
      }
      if (e.key === 'Escape') {
        setShowCmdPalette(false);
        return;
      }
      if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
      if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key.toLowerCase() === 'j' && filteredEmails.length > 0) {
        const idx = filteredEmails.findIndex(m => m.id === selectedEmail?.id);
        setSelectedEmail(filteredEmails[(idx + 1) % filteredEmails.length]);
      } else if (e.key.toLowerCase() === 'k' && filteredEmails.length > 0) {
        const idx = filteredEmails.findIndex(m => m.id === selectedEmail?.id);
        setSelectedEmail(filteredEmails[(idx - 1 + filteredEmails.length) % filteredEmails.length]);
      } else if (e.key.toLowerCase() === 's' && selectedEmail) {
        toggleStar(selectedEmail.id);
      } else if (e.key.toLowerCase() === 'u' && selectedEmail) {
        toggleRead(selectedEmail.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [filteredEmails, selectedEmail]);

  const syncGmailAction = async (id, action, accountId) => {
    try {
      await fetch(`${API_URL}/api/emails/${id}/action`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, accountId })
      });
    } catch {}
  };

  const toggleStar = (id) => {
    const target = emails.find(e => e.id === id);
    const next = !target?.starred;
    setEmails(prev => prev.map(e => (e.id === id ? { ...e, starred: next } : e)));
    if (selectedEmail?.id === id) setSelectedEmail(prev => prev ? { ...prev, starred: next } : null);
    syncGmailAction(id, next ? 'star' : 'unstar', target?.accountId);
  };

  const togglePin = (id) => {
    setEmails(prev => prev.map(e => (e.id === id ? { ...e, pinned: !e.pinned } : e)));
    if (selectedEmail?.id === id) {
      const next = !selectedEmail.pinned;
      setSelectedEmail(prev => prev ? { ...prev, pinned: next } : null);
      showNotice(next ? 'Pinned to top of inbox' : 'Unpinned email');
    }
  };

  const toggleRead = (id) => {
    const target = emails.find(e => e.id === id);
    const next = !target?.unread;
    setEmails(prev => prev.map(e => (e.id === id ? { ...e, unread: next } : e)));
    if (selectedEmail?.id === id) setSelectedEmail(prev => prev ? { ...prev, unread: next } : null);
    syncGmailAction(id, next ? 'unread' : 'read', target?.accountId);
    showNotice(next ? 'Marked as Unread (Gmail synced)' : 'Marked as Read (Gmail synced)');
  };

  const moveToTrash = (id) => {
    const target = emails.find(e => e.id === id);
    setEmails(prev => prev.map(e => (e.id === id ? { ...e, trashed: true } : e)));
    syncGmailAction(id, 'trash', target?.accountId);
    setMobileShowDetail(false);
    showNotice('Moved to Trash (Gmail synced)', () => {
      setEmails(prev => prev.map(e => (e.id === id ? { ...e, trashed: false } : e)));
      syncGmailAction(id, 'untrash', target?.accountId);
      showNotice('Restored from Trash!');
    });
  };

  const restoreFromTrash = (id) => {
    const target = emails.find(e => e.id === id);
    setEmails(prev => prev.map(e => (e.id === id ? { ...e, trashed: false } : e)));
    syncGmailAction(id, 'untrash', target?.accountId);
    showNotice('Restored to Inbox (Gmail synced)');
  };

  const toggleArchive = (id) => {
    const target = emails.find(e => e.id === id);
    const next = !target?.archived;
    setEmails(prev => prev.map(e => (e.id === id ? { ...e, archived: next } : e)));
    syncGmailAction(id, next ? 'archive' : 'unarchive', target?.accountId);
    if (next) setMobileShowDetail(false);
    showNotice(next ? 'Archived (Gmail synced)' : 'Moved back to Inbox');
  };

  const toggleSelect = (id) => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredEmails.length) setSelectedIds([]);
    else setSelectedIds(filteredEmails.map(e => e.id));
  };

  const bulkAction = (type) => {
    if (selectedIds.length === 0) return;
    selectedIds.forEach(id => {
      const target = emails.find(e => e.id === id);
      syncGmailAction(id, type, target?.accountId);
    });
    if (type === 'read') {
      setEmails(prev => prev.map(e => (selectedIds.includes(e.id) ? { ...e, unread: false } : e)));
      showNotice(`Marked ${selectedIds.length} emails as Read`);
    } else if (type === 'archive') {
      setEmails(prev => prev.map(e => (selectedIds.includes(e.id) ? { ...e, archived: true } : e)));
      showNotice(`Archived ${selectedIds.length} emails`);
    } else if (type === 'trash') {
      setEmails(prev => prev.map(e => (selectedIds.includes(e.id) ? { ...e, trashed: true } : e)));
      showNotice(`Moved ${selectedIds.length} emails to Trash`);
    }
    setSelectedIds([]);
  };

  const handleReplyFileChange = (e) => {
    const files = Array.from(e.target.files || []);
    files.forEach(file => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        const base64 = result.split(',')[1] || '';
        setReplyAttachments(prev => [
          ...prev,
          { name: file.name, size: file.size, mimeType: file.type || 'application/octet-stream', dataBase64: base64 }
        ]);
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const handleReplyAiDraft = async () => {
    if (!replyAiPrompt.trim() || !selectedEmail) return;
    setIsGeneratingReply(true);
    try {
      const res = await fetch(`${API_URL}/api/ai/draft`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: `Reply to this email from ${selectedEmail.sender} about "${selectedEmail.subject}". Instruction: ${replyAiPrompt}`,
          tone: replyTone,
          currentSubject: selectedEmail.subject
        })
      });
      const data = await res.json();
      if (res.ok && data.body) {
        setReplyText(data.body);
        setReplyAiPrompt('');
        showNotice('✨ AI reply drafted!');
      } else {
        showNotice(`❌ ${data.error || 'AI reply failed'}`);
      }
    } catch {
      showNotice('❌ Could not reach AI service');
    } finally {
      setIsGeneratingReply(false);
    }
  };

  const handleSendReply = async () => {
    if (!replyText.trim() || !selectedEmail) return;
    setIsSending(true);
    try {
      const replySubject = selectedEmail.subject.startsWith('Re:')
        ? selectedEmail.subject
        : `Re: ${selectedEmail.subject}`;

      const res = await fetch(`${API_URL}/api/emails/send`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountId: selectedEmail.accountId,
          to: selectedEmail.senderEmail,
          subject: replySubject,
          body: replyText,
          threadId: selectedEmail.threadId || selectedEmail.id,
          attachments: replyAttachments
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const sentItem = {
          id: data.id || String(Date.now()),
          accountId: data.accountEmail || selectedEmail.accountId,
          accountEmail: data.accountEmail || selectedEmail.accountId,
          provider: 'Gmail',
          sender: `To: ${selectedEmail.senderEmail}`,
          senderEmail: selectedEmail.senderEmail,
          subject: replySubject,
          preview: replyText.slice(0, 120),
          body: replyText,
          bodyHtml: '',
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          timestamp: Date.now(),
          unread: false,
          category: 'sent',
          urgency: 'NORMAL',
          readTime: '1 min',
          starred: false,
          pinned: false,
          trashed: false,
          archived: false,
          hasAttachment: replyAttachments.length > 0,
          summary: ['Sent reply via Pandey Mail Cockpit.'],
          actionItems: [],
          toneReplies: { professional: '', friendly: '', short: '' }
        };
        setEmails(prev => [sentItem, ...prev]);
        setReplyText('');
        setReplyAttachments([]);
        showNotice(`✅ Reply sent from ${data.accountEmail || 'Gmail'}!`);
      } else {
        showNotice(`❌ ${data.error || 'Failed to send reply'}`);
      }
    } catch {
      showNotice('❌ Backend not reachable.');
    } finally {
      setIsSending(false);
    }
  };

  const addToCalendar = (email) => {
    const title = encodeURIComponent(email.subject);
    const details = encodeURIComponent(`From: ${email.sender} (${email.senderEmail})\n\n${email.preview}`);
    window.open(`https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&details=${details}`, '_blank');
    showNotice('Opening Google Calendar...');
  };

  const toggleTask = (emailId, idx) => {
    const key = `${emailId}-${idx}`;
    setCompletedTasks(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const folders = [
    { id: 'all', label: 'All Mail', icon: Inbox, count: emails.filter(e => !e.trashed && !e.archived).length },
    { id: 'urgent', label: 'Urgent', icon: Zap, count: emails.filter(e => e.urgency === 'URGENT' && !e.trashed).length, badge: 'rose' },
    { id: 'unread', label: 'Unread', icon: Mail, count: emails.filter(e => e.unread && !e.trashed).length, badge: 'blue' },
    { id: 'starred', label: 'Starred', icon: Star, count: emails.filter(e => e.starred && !e.trashed).length },
    { id: 'waiting', label: 'Waiting', icon: Clock, count: emails.filter(e => e.category === 'waiting' && !e.trashed).length },
    { id: 'attachments', label: 'Attachments', icon: Paperclip, count: emails.filter(e => e.hasAttachment && !e.trashed).length },
    { id: 'newsletters', label: 'Newsletters', icon: Newspaper, count: emails.filter(e => e.category === 'newsletters' && !e.trashed).length },
    { id: 'sent', label: 'Sent', icon: Send, count: emails.filter(e => e.category === 'sent').length },
    { id: 'drafts', label: 'Drafts', icon: FileEdit, count: emails.filter(e => e.category === 'drafts').length },
    { id: 'trash', label: 'Trash', icon: Trash2, count: emails.filter(e => e.trashed).length },
  ];

  const commands = [
    { label: 'Compose New Email', action: () => { setActiveDraft(null); setShowComposeModal(true); } },
    { label: `Switch to ${isDark ? 'Light' : 'Dark'} Mode`, action: toggleTheme },
    { label: 'Connect Another Gmail Account', action: () => setShowConnectModal(true) },
    { label: 'Open AI & Cockpit Preferences', action: () => setShowSettings(true) },
    { label: 'View Urgent Emails', action: () => { setActiveFolder('urgent'); setMobileShowDetail(false); } },
    { label: 'View Unread Emails', action: () => { setActiveFolder('unread'); setMobileShowDetail(false); } },
    { label: 'View Trash / Deleted', action: () => { setActiveFolder('trash'); setMobileShowDetail(false); } },
  ].filter(c => c.label.toLowerCase().includes(cmdQuery.toLowerCase()));

  const bodySizeClass = fontSize === 'sm' ? 'text-[13px] leading-relaxed' : fontSize === 'lg' ? 'text-[16px] leading-loose' : 'text-[14.5px] leading-relaxed';

  const bgApp = isDark ? 'bg-[#09090b] text-zinc-100' : 'bg-zinc-50 text-zinc-900';
  const bgSidebar = isDark ? 'bg-zinc-950/95 border-zinc-800/80' : 'bg-white border-zinc-200';
  const bgHeader = isDark ? 'bg-zinc-950/80 border-zinc-800/80' : 'bg-white/95 border-zinc-200';
  const bgCard = isDark ? 'bg-zinc-900/50 border-zinc-800/70' : 'bg-white border-zinc-200 shadow-sm';
  const bgCardHover = isDark ? 'hover:bg-zinc-900' : 'hover:bg-zinc-100/80';
  const bgCardActive = isDark ? 'bg-zinc-900 border-violet-500/60' : 'bg-violet-50/70 border-violet-400';
  const bgInput = isDark ? 'bg-zinc-900 border-zinc-800 text-zinc-100' : 'bg-zinc-100 border-zinc-200 text-zinc-900';
  const textMuted = isDark ? 'text-zinc-400' : 'text-zinc-500';
  const borderCol = isDark ? 'border-zinc-800/80' : 'border-zinc-200';

  const urgentCount = emails.filter(e => e.urgency === 'URGENT' && !e.trashed).length;
  const unreadCount = emails.filter(e => e.unread && !e.trashed).length;
  const newsletterCount = emails.filter(e => e.category === 'newsletters' && !e.trashed).length;

  return (
    <div className={`h-screen w-full flex ${bgApp} overflow-hidden transition-colors duration-200 relative`}>
      {/* Responsive Toast Notice */}
      {toast && (
        <div className="fixed bottom-4 left-4 right-4 md:right-auto md:bottom-5 md:left-5 z-50 px-4 py-2.5 rounded-xl bg-zinc-900 text-white border border-violet-500/50 text-xs font-medium shadow-2xl flex items-center justify-between gap-3 md:max-w-md">
          <span>{toast.msg}</span>
          {toast.undoAction && (
            <button onClick={toast.undoAction} className="px-2 py-0.5 rounded-md bg-violet-600 hover:bg-violet-500 text-white flex items-center gap-1 font-semibold shrink-0">
              <RotateCcw className="w-3 h-3" /> Undo
            </button>
          )}
        </div>
      )}

      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* LEFT SIDEBAR (Slide-out drawer on mobile, fixed column on md+) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 md:static md:w-64 md:z-auto ${bgSidebar} border-r flex flex-col p-4 shrink-0 transform transition-transform duration-200 ease-in-out ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        <div className="flex items-center justify-between mb-4 px-1">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl bg-gradient-to-tr from-violet-600 to-fuchsia-500 flex items-center justify-center shadow-md shadow-violet-500/20">
              <Mail className="w-4 h-4 text-white" />
            </div>
            <div>
              <h1 className="font-bold text-sm tracking-tight leading-none">Pandey Cockpit</h1>
              <p className={`text-[10px] mt-0.5 ${textMuted}`}>AI Unified Mail</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button onClick={toggleTheme} title="Toggle Theme" className={`p-1.5 rounded-lg border ${borderCol} ${bgCardHover} ${textMuted}`}>
              {isDark ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-violet-600" />}
            </button>
            <button onClick={() => setMobileMenuOpen(false)} className={`md:hidden p-1.5 rounded-lg border ${borderCol} ${textMuted}`}>
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Active Account Dropdown */}
        <div className="relative mb-3" ref={dropdownRef}>
          <div className={`text-[10px] font-semibold uppercase tracking-wider px-1 mb-1 ${textMuted}`}>Active Account</div>
          <button
            onClick={() => setDropdownOpen(prev => !prev)}
            className={`w-full p-2.5 rounded-xl border ${borderCol} ${isDark ? 'bg-zinc-900/90 hover:bg-zinc-900' : 'bg-zinc-50 hover:bg-zinc-100'} flex items-center justify-between transition`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className={`h-2.5 w-2.5 rounded-full bg-gradient-to-r ${currentAccount.color} shrink-0`} />
              <div className="truncate text-left">
                <div className="text-xs font-semibold truncate">{currentAccount.name}</div>
                <div className={`text-[10px] ${textMuted}`}>{currentAccount.provider}</div>
              </div>
            </div>
            <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${dropdownOpen ? 'rotate-180' : ''} ${textMuted}`} />
          </button>

          {dropdownOpen && (
            <div className={`absolute left-0 right-0 mt-2 z-40 rounded-2xl border ${borderCol} ${isDark ? 'bg-zinc-900 shadow-2xl' : 'bg-white shadow-xl'} p-1.5 space-y-1`}>
              {accounts.map(acc => {
                const isSelected = acc.id === selectedAccount;
                const canDisconnect = acc.id !== 'all' && acc.id !== 'gmail_demo';
                return (
                  <div
                    key={acc.id}
                    className={`w-full p-2 rounded-xl flex items-center justify-between text-left transition ${
                      isSelected ? (isDark ? 'bg-violet-600/20 text-violet-200' : 'bg-violet-50 text-violet-700') : bgCardHover
                    }`}
                  >
                    <button
                      onClick={() => { setSelectedAccount(acc.id); setDropdownOpen(false); setMobileMenuOpen(false); setMobileShowDetail(false); }}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                    >
                      <span className={`h-2.5 w-2.5 rounded-full bg-gradient-to-r ${acc.color} shrink-0`} />
                      <div className="truncate">
                        <div className="text-xs font-medium truncate">{acc.name}</div>
                        <div className={`text-[10px] ${textMuted}`}>{acc.provider}</div>
                      </div>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      {isSelected && <Check className="w-3.5 h-3.5 text-violet-500" />}
                      {canDisconnect && (
                        <button
                          onClick={(e) => { e.stopPropagation(); disconnectAccount(acc.id); }}
                          title="Disconnect account"
                          className="p-1 rounded hover:bg-rose-500/20 hover:text-rose-500 text-zinc-500"
                        >
                          <LogOut className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
              <div className={`border-t ${borderCol} pt-1 mt-1`}>
                <button
                  onClick={() => { setDropdownOpen(false); setMobileMenuOpen(false); setShowConnectModal(true); }}
                  className={`w-full p-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 ${isDark ? 'text-violet-400 hover:bg-zinc-800' : 'text-violet-600 hover:bg-violet-50'}`}
                >
                  <Plus className="w-3.5 h-3.5" /> Add Account
                </button>
              </div>
            </div>
          )}
        </div>

        <button
          onClick={() => { setActiveDraft(null); setShowComposeModal(true); setMobileMenuOpen(false); }}
          className="w-full py-2 px-3 mb-4 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white transition font-medium text-xs flex items-center justify-center gap-1.5 shadow-md shadow-violet-600/20"
        >
          <Send className="w-3.5 h-3.5" /> Compose Email
        </button>

        <div className={`text-[10px] font-semibold uppercase tracking-wider px-2 mb-1.5 ${textMuted}`}>Views & Folders</div>
        <div className="space-y-0.5 flex-1 overflow-y-auto pr-1">
          {folders.map(f => {
            const Icon = f.icon;
            const active = activeFolder === f.id;
            return (
              <button
                key={f.id}
                onClick={() => { setActiveFolder(f.id); setSelectedIds([]); setMobileMenuOpen(false); setMobileShowDetail(false); }}
                className={`w-full px-2.5 py-2 md:py-1.5 rounded-lg flex items-center justify-between text-xs transition ${
                  active
                    ? (isDark ? 'bg-violet-600/20 text-violet-300 font-medium' : 'bg-violet-50 text-violet-700 font-semibold')
                    : `${textMuted} ${bgCardHover}`
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 md:w-3.5 md:h-3.5" /> {f.label}
                </span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                  f.badge === 'rose' && f.count > 0 ? 'bg-rose-500/20 text-rose-500' :
                  f.badge === 'blue' && f.count > 0 ? 'bg-blue-500/20 text-blue-500' : textMuted
                }`}>
                  {f.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className={`mt-auto pt-3 border-t ${borderCol} flex items-center justify-between text-[11px] ${textMuted} px-1`}>
          <button onClick={() => { setShowCmdPalette(true); setMobileMenuOpen(false); }} className="flex items-center gap-1 hover:text-violet-500" title="Command Palette">
            <Command className="w-3 h-3" /> Ctrl+K
          </button>
          <div className="flex items-center gap-3">
            <button onClick={() => { setShowSettings(true); setMobileMenuOpen(false); }} title="Settings" className="hover:text-violet-500"><Settings className="w-4 h-4 md:w-3.5 md:h-3.5" /></button>
            <button onClick={() => { fetchEmails(selectedAccount); showNotice('Synced active account!'); setMobileMenuOpen(false); }} title="Sync Now" className="hover:text-violet-500"><RefreshCw className={`w-4 h-4 md:w-3.5 md:h-3.5 ${isLoadingEmails ? 'animate-spin text-violet-400' : ''}`} /></button>
          </div>
        </div>
      </aside>

      {/* MAIN AREA */}
      <main className="flex-1 flex flex-col overflow-hidden min-w-0">
        {/* Responsive Top Header */}
        <header className={`border-b ${bgHeader} px-3 md:px-6 py-2.5 md:py-3 space-y-2 backdrop-blur-md shrink-0`}>
          <div className="flex items-center justify-between gap-2 md:gap-4">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <button
                onClick={() => setMobileMenuOpen(true)}
                className={`md:hidden p-1.5 rounded-lg border ${borderCol} ${bgCardHover} shrink-0`}
                title="Open Menu"
              >
                <Menu className="w-4 h-4" />
              </button>
              <span className={`hidden md:inline-block h-2.5 w-2.5 rounded-full bg-gradient-to-r ${currentAccount.color} shrink-0`} />
              <h2 className="hidden md:block text-sm font-semibold truncate">{currentAccount.name}</h2>
              <span className={`hidden md:inline-block text-[10px] px-2 py-0.5 rounded-full capitalize ${isDark ? 'bg-zinc-800 text-zinc-300' : 'bg-zinc-200 text-zinc-700'}`}>
                {activeFolder}
              </span>

              {/* Search Bar (takes available width on mobile) */}
              <div className="relative flex-1 md:hidden">
                <Search className={`w-3.5 h-3.5 ${textMuted} absolute left-3 top-1/2 -translate-y-1/2`} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Search in ${activeFolder}...`}
                  className={`w-full ${bgInput} border rounded-full pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:border-violet-500`}
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5 md:gap-2 shrink-0">
              <div className={`hidden md:flex items-center rounded-xl border ${borderCol} p-0.5 ${isDark ? 'bg-zinc-900' : 'bg-zinc-100'}`}>
                {['sm', 'md', 'lg'].map(s => (
                  <button
                    key={s}
                    onClick={() => changeFontSize(s)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-semibold transition ${fontSize === s ? 'bg-violet-600 text-white' : textMuted}`}
                  >
                    {s === 'sm' ? 'A-' : s === 'md' ? 'A' : 'A+'}
                  </button>
                ))}
              </div>
              <div className="relative w-56 hidden md:block">
                <Search className={`w-3.5 h-3.5 ${textMuted} absolute left-3 top-1/2 -translate-y-1/2`} />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search (press /)..."
                  className={`w-full ${bgInput} border rounded-xl pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:border-violet-500`}
                />
              </div>
              <button onClick={() => setShowSettings(true)} className={`p-1.5 md:px-3 md:py-1.5 rounded-xl border ${borderCol} ${bgCardHover} text-xs flex items-center gap-1.5`} title="AI Controls">
                <SlidersHorizontal className="w-4 h-4 md:w-3.5 md:h-3.5 text-violet-500" />
                <span className="hidden md:inline">AI Controls</span>
              </button>
            </div>
          </div>

          {showBriefing && !mobileShowDetail && (
            <div className={`px-3 py-1.5 md:py-2 rounded-xl border flex items-center justify-between text-[11px] md:text-xs ${isDark ? 'bg-violet-950/30 border-violet-500/30 text-violet-200' : 'bg-violet-50 border-violet-200 text-violet-800'}`}>
              <span className="flex items-center gap-2 min-w-0">
                {isLoadingEmails ? (
                  <Loader2 className="w-3.5 h-3.5 text-violet-400 animate-spin shrink-0" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                )}
                <span className="truncate">
                  {isLoadingEmails
                    ? loadingStatusText
                    : <><strong>{unreadCount}</strong> unread • <strong>{urgentCount} urgent</strong> • {newsletterCount} newsletter(s)</>
                  }
                </span>
              </span>
              <button onClick={() => setShowBriefing(false)} className={`${textMuted} hover:text-violet-500 shrink-0 ml-2`}><X className="w-3.5 h-3.5" /></button>
            </div>
          )}
        </header>

        {/* SPLIT PANE (Single screen on mobile, side-by-side on md+) */}
        <div className="flex-1 flex overflow-hidden relative">
          {/* Email List */}
          <div className={`${mobileShowDetail ? 'hidden md:flex' : 'flex'} w-full md:w-[380px] border-r ${borderCol} flex-col overflow-hidden shrink-0`}>
            <div className={`px-3 py-2 border-b ${borderCol} flex items-center justify-between text-[11px]`}>
              <button onClick={toggleSelectAll} className={`flex items-center gap-1.5 ${textMuted} hover:text-violet-500`}>
                {selectedIds.length === filteredEmails.length && filteredEmails.length > 0
                  ? <CheckSquare className="w-3.5 h-3.5 text-violet-500" />
                  : <Square className="w-3.5 h-3.5" />}
                <span>{selectedIds.length > 0 ? `${selectedIds.length} selected` : 'Select all'}</span>
              </button>
              {selectedIds.length > 0 && (
                <div className="flex items-center gap-3">
                  <button onClick={() => bulkAction('read')} className="hover:text-blue-400" title="Mark Read"><CheckCheck className="w-4 h-4 md:w-3.5 md:h-3.5" /></button>
                  <button onClick={() => bulkAction('archive')} className="hover:text-violet-400" title="Archive"><Archive className="w-4 h-4 md:w-3.5 md:h-3.5" /></button>
                  <button onClick={() => bulkAction('trash')} className="hover:text-rose-400" title="Delete"><Trash2 className="w-4 h-4 md:w-3.5 md:h-3.5" /></button>
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 md:p-3 space-y-2 pb-20 md:pb-3">
              {isLoadingEmails ? (
                <div className="space-y-3">
                  <div className={`px-3 py-2.5 rounded-xl border ${isDark ? 'bg-violet-950/20 border-violet-500/30 text-violet-200' : 'bg-violet-50 border-violet-200 text-violet-800'} flex items-center gap-2.5 text-xs`}>
                    <Loader2 className="w-4 h-4 text-violet-500 animate-spin shrink-0" />
                    <span className="leading-snug">{loadingStatusText}</span>
                  </div>
                  <EmailSkeletonList isDark={isDark} />
                </div>
              ) : fetchError ? (
                <div className="text-center py-12 px-4 space-y-3">
                  <AlertCircle className="w-8 h-8 text-amber-500 mx-auto" />
                  <p className={`text-xs ${textMuted}`}>
                    Server is taking longer than expected to wake up. Please try again.
                  </p>
                  <button
                    onClick={() => fetchEmails(selectedAccount, 0)}
                    className="px-4 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Retry Now
                  </button>
                </div>
              ) : filteredEmails.length === 0 ? (
                <div className="text-center py-12 space-y-2">
                  <p className={`text-xs ${textMuted}`}>No emails in this view.</p>
                  <button onClick={() => { setSearchQuery(''); setActiveFolder('all'); }} className="text-xs text-violet-500 hover:underline font-medium">
                    Back to All Mail
                  </button>
                </div>
              ) : filteredEmails.map(email => {
                const selected = selectedEmail?.id === email.id;
                const isChecked = selectedIds.includes(email.id);
                return (
                  <div
                    key={`${email.accountId}-${email.id}`}
                    onClick={() => {
                      if (email.category === 'drafts') {
                        setActiveDraft({
                          to: email.senderEmail || '',
                          subject: email.subject === '(No Subject)' ? '' : email.subject,
                          body: email.body || '',
                          threadId: email.threadId,
                          accountId: email.accountId
                        });
                        setShowComposeModal(true);
                      } else {
                        setSelectedEmail(email);
                        setReplyText('');
                        setReplyAttachments([]);
                        setReplyAiPrompt('');
                        setMobileShowDetail(true);
                      }
                    }}
                    className={`${prefs.compactList ? 'p-2.5' : 'p-3.5'} rounded-2xl cursor-pointer transition border ${
                      selected ? bgCardActive : `${bgCard} ${bgCardHover}`
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <button onClick={(e) => { e.stopPropagation(); toggleSelect(email.id); }} className={textMuted}>
                          {isChecked ? <CheckSquare className="w-4 h-4 md:w-3.5 md:h-3.5 text-violet-500" /> : <Square className="w-4 h-4 md:w-3.5 md:h-3.5" />}
                        </button>
                        <button onClick={(e) => { e.stopPropagation(); toggleStar(email.id); }} className={textMuted}>
                          <Star className={`w-4 h-4 md:w-3.5 md:h-3.5 ${email.starred ? 'fill-amber-400 text-amber-400' : ''}`} />
                        </button>
                        {email.pinned && <Pin className="w-3 h-3 text-violet-400 shrink-0" />}
                        <span className="text-xs font-semibold truncate">{email.sender}</span>
                      </div>
                      <span className={`text-[10px] shrink-0 ${textMuted}`}>{email.time}</span>
                    </div>
                    <div className="text-[13px] font-medium mb-1 flex items-center gap-1.5">
                      {email.unread && <span className="h-2 w-2 rounded-full bg-violet-500 shrink-0" />}
                      <span className="truncate">{email.subject}</span>
                    </div>
                    {!prefs.compactList && <p className={`text-xs line-clamp-2 ${textMuted}`}>{email.preview}</p>}
                    <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                      {prefs.showUrgencyBadge && email.urgency === 'URGENT' && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-500">
                          <AlertCircle className="w-3 h-3" /> Urgent
                        </span>
                      )}
                      {selectedAccount === 'all' && email.accountEmail && (
                        <span className={`text-[9px] px-1.5 py-0.5 rounded-full ${isDark ? 'bg-zinc-800 text-zinc-400' : 'bg-zinc-200 text-zinc-600'} truncate max-w-[140px]`}>
                          {email.accountEmail.split('@')[0]}
                        </span>
                      )}
                      {prefs.showReadTime && (
                        <span className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full ${isDark ? 'bg-zinc-800 text-zinc-400' : 'bg-zinc-200 text-zinc-600'}`}>
                          <Timer className="w-2.5 h-2.5" /> {email.readTime}
                        </span>
                      )}
                      {email.hasAttachment && (
                        <span className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full ${isDark ? 'bg-zinc-800 text-zinc-300' : 'bg-zinc-200 text-zinc-700'}`}>
                          <Paperclip className="w-2.5 h-2.5" /> File
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Reading Pane (Full screen on mobile when email is tapped) */}
          <div className={`${mobileShowDetail ? 'flex' : 'hidden md:flex'} flex-1 flex-col overflow-hidden w-full`}>
            {isLoadingEmails ? (
              <div className={`h-full flex flex-col items-center justify-center gap-3 p-6 text-center ${textMuted}`}>
                <Loader2 className="w-7 h-7 text-violet-500 animate-spin" />
                <div className="space-y-1">
                  <p className={`text-sm font-medium ${isDark ? 'text-zinc-200' : 'text-zinc-800'}`}>
                    {loadingStatusText}
                  </p>
                  {loadingSeconds >= 4 && (
                    <p className="text-xs opacity-80">
                      Render free tier sleeps when idle — waking up takes ~30–40 seconds.
                    </p>
                  )}
                </div>
              </div>
            ) : selectedEmail ? (
              <>
                <div className={`px-3 md:px-6 py-2 md:py-2.5 border-b ${borderCol} ${bgHeader} backdrop-blur-md flex items-center justify-between gap-2 shrink-0 z-10 overflow-x-auto`}>
                  <div className="flex items-center gap-1.5 md:gap-2 shrink-0">
                    <button
                      onClick={() => setMobileShowDetail(false)}
                      className={`md:hidden p-1.5 rounded-lg border ${borderCol} ${bgCardHover}`}
                      title="Back to list"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <button onClick={() => toggleRead(selectedEmail.id)} className={`p-1.5 md:px-2.5 md:py-1.5 rounded-lg border ${bgCard} ${bgCardHover} text-xs flex items-center gap-1.5`} title="Read/Unread">
                      <CheckCheck className="w-4 h-4 md:w-3.5 md:h-3.5" />
                      <span className="hidden md:inline">{selectedEmail.unread ? 'Mark Read' : 'Unread'}</span>
                    </button>
                    <button onClick={() => togglePin(selectedEmail.id)} className={`p-1.5 md:px-2.5 md:py-1.5 rounded-lg border ${bgCard} ${bgCardHover} text-xs flex items-center gap-1.5 ${selectedEmail.pinned ? 'text-violet-400 border-violet-500/50' : ''}`} title="Pin">
                      <Pin className="w-4 h-4 md:w-3.5 md:h-3.5" />
                      <span className="hidden md:inline">{selectedEmail.pinned ? 'Pinned' : 'Pin'}</span>
                    </button>
                    <button onClick={() => addToCalendar(selectedEmail)} className={`p-1.5 md:px-2.5 md:py-1.5 rounded-lg border ${bgCard} hover:border-violet-500/50 text-xs flex items-center gap-1.5`} title="Add to Calendar">
                      <CalendarPlus className="w-4 h-4 md:w-3.5 md:h-3.5 text-emerald-500" />
                      <span className="hidden md:inline">+ Calendar</span>
                    </button>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {selectedEmail.trashed ? (
                      <button onClick={() => restoreFromTrash(selectedEmail.id)} className="px-2.5 py-1.5 rounded-lg bg-emerald-600/20 text-emerald-400 text-xs font-medium">Restore</button>
                    ) : (
                      <>
                        <button onClick={() => toggleArchive(selectedEmail.id)} className={`p-1.5 rounded-lg ${bgCardHover} ${textMuted}`} title="Archive"><Archive className="w-4 h-4" /></button>
                        <button onClick={() => moveToTrash(selectedEmail.id)} className={`p-1.5 rounded-lg hover:bg-rose-500/20 hover:text-rose-500 ${textMuted}`} title="Delete"><Trash2 className="w-4 h-4" /></button>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 md:p-6">
                  <div className="max-w-3xl mx-auto space-y-4 md:space-y-5">
                    <div>
                      <div className="flex items-center justify-between gap-2 flex-wrap mb-1.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full ${isDark ? 'bg-violet-500/15 text-violet-300' : 'bg-violet-100 text-violet-700'}`}>
                            {selectedEmail.accountEmail || selectedEmail.provider} • {selectedEmail.urgency}
                          </span>
                          {selectedEmail.trustLevel === 'verified' ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500">
                              <ShieldCheck className="w-3 h-3" /> Verified
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500">
                              <ShieldAlert className="w-3 h-3" /> External
                            </span>
                          )}
                        </div>
                        <button onClick={() => showNotice(`Muted ${selectedEmail.sender}`)} className={`text-[11px] ${textMuted} hover:text-amber-500 flex items-center gap-1`}>
                          <BellOff className="w-3 h-3" /> Unsubscribe
                        </button>
                      </div>
                      <h2 className="text-lg md:text-xl font-bold tracking-tight mb-1">{selectedEmail.subject}</h2>
                      <div className={`text-xs break-words ${textMuted}`}>
                        From: <span className={`font-medium ${isDark ? 'text-zinc-200' : 'text-zinc-900'}`}>{selectedEmail.sender}</span> ({selectedEmail.senderEmail}) • {selectedEmail.time}
                      </div>
                    </div>

                    {prefs.showSummary && selectedEmail.summary?.length > 0 && (
                      <div className={`p-3.5 md:p-4 rounded-2xl border ${isDark ? 'bg-violet-950/30 border-violet-500/30' : 'bg-violet-50/80 border-violet-200'}`}>
                        <div className="flex items-center justify-between mb-2">
                          <span className={`flex items-center gap-1.5 font-semibold text-xs ${isDark ? 'text-violet-300' : 'text-violet-700'}`}>
                            <Sparkles className="w-3.5 h-3.5" /> AI Thread Summary
                          </span>
                          <button onClick={() => updatePref('showSummary')} className={`text-[10px] ${textMuted} flex items-center gap-1 hover:text-violet-500`}><EyeOff className="w-3 h-3" /> Hide</button>
                        </div>
                        <ul className="space-y-1 text-xs">
                          {selectedEmail.summary.map((point, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <CheckCircle2 className="w-3.5 h-3.5 text-violet-500 shrink-0 mt-0.5" />
                              <span>{point}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {prefs.showActionItems && selectedEmail.actionItems?.length > 0 && (
                      <div className={`p-3.5 md:p-4 rounded-2xl border ${bgCard}`}>
                        <div className="flex items-center gap-1.5 text-xs font-semibold mb-2 text-amber-500">
                          <ListChecks className="w-3.5 h-3.5" /> Action Items Detected
                        </div>
                        <div className="space-y-1.5">
                          {selectedEmail.actionItems.map((task, idx) => {
                            const checked = !!completedTasks[`${selectedEmail.id}-${idx}`];
                            return (
                              <label key={idx} className="flex items-center gap-2 text-xs cursor-pointer">
                                <input type="checkbox" checked={checked} onChange={() => toggleTask(selectedEmail.id, idx)} className="accent-violet-500 rounded" />
                                <span className={checked ? `line-through ${textMuted}` : ''}>{task}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <EmailHtmlViewer
                      html={selectedEmail.bodyHtml}
                      plainText={selectedEmail.body}
                      isDark={isDark}
                      bgCard={bgCard}
                      bodySizeClass={bodySizeClass}
                    />

                    {prefs.showSuggestions && (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1 ${textMuted}`}>
                            <Zap className="w-3.5 h-3.5 text-amber-500" /> AI Tone:
                          </span>
                          {['professional', 'friendly', 'short'].map(tone => (
                            <button
                              key={tone}
                              onClick={() => { setReplyTone(tone); setReplyText(selectedEmail.toneReplies[tone] + SIGNATURES[signatureKey]); }}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-medium capitalize transition border ${
                                replyTone === tone ? 'bg-violet-600 text-white border-violet-600' : `${bgCard} ${textMuted} hover:border-violet-500`
                              }`}
                            >
                              {tone}
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {REPLY_TEMPLATES.map(tpl => (
                            <button
                              key={tpl.id}
                              onClick={() => setReplyText(tpl.text + SIGNATURES[signatureKey])}
                              className={`px-2 py-1 rounded-lg border ${bgCard} hover:border-violet-500 text-[10px] flex items-center gap-1`}
                            >
                              <FileText className="w-2.5 h-2.5 text-violet-400" /> {tpl.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Full Gmail-style Reply Composer */}
                    <div className={`p-3.5 md:p-4 rounded-2xl border ${bgCard} space-y-3 relative`}>
                      <div className={`px-3 py-2 md:py-1.5 rounded-xl border ${isDark ? 'bg-zinc-800/80 border-zinc-700' : 'bg-slate-100 border-slate-200'} flex items-center gap-2`}>
                        <Sparkles className="w-3.5 h-3.5 text-violet-500 shrink-0" />
                        <input
                          value={replyAiPrompt}
                          onChange={(e) => setReplyAiPrompt(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && handleReplyAiDraft()}
                          placeholder="Describe your reply (AI draft)..."
                          className="flex-1 bg-transparent text-xs focus:outline-none"
                        />
                        <button
                          onClick={handleReplyAiDraft}
                          disabled={isGeneratingReply || !replyAiPrompt.trim()}
                          className="text-[11px] font-semibold text-violet-500 hover:text-violet-400 disabled:opacity-40 flex items-center gap-1 shrink-0"
                        >
                          {isGeneratingReply ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Draft'}
                        </button>
                      </div>

                      <textarea
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="Write your reply, describe it to AI, or pick a tone/template above..."
                        rows={4}
                        className={`w-full ${bgInput} border rounded-xl p-3 text-sm md:text-xs focus:outline-none focus:border-violet-500 resize-none`}
                      />

                      {replyAttachments.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {replyAttachments.map((file, idx) => (
                            <span key={idx} className={`inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-lg border ${borderCol} ${isDark ? 'bg-zinc-800' : 'bg-zinc-100'}`}>
                              <FileText className="w-3 h-3 text-violet-400" />
                              <span className="max-w-[140px] truncate">{file.name}</span>
                              <button onClick={() => setReplyAttachments(prev => prev.filter((_, i) => i !== idx))} className="hover:text-rose-500">
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="flex justify-between items-center flex-wrap gap-2">
                        <div className="flex items-center gap-1.5">
                          <input ref={replyFileInputRef} type="file" multiple className="hidden" onChange={handleReplyFileChange} />
                          <button onClick={() => replyFileInputRef.current?.click()} className={`p-2 md:p-1.5 rounded-lg hover:bg-black/10 ${textMuted}`} title="Attach files">
                            <Paperclip className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => {
                              const url = window.prompt('Enter URL to insert:');
                              if (url) setReplyText(prev => `${prev}${prev ? ' ' : ''}${url}`);
                            }}
                            className={`p-2 md:p-1.5 rounded-lg hover:bg-black/10 ${textMuted}`}
                            title="Insert link"
                          >
                            <Link2 className="w-4 h-4" />
                          </button>
                          <button onClick={() => setShowReplyEmoji(!showReplyEmoji)} className={`p-2 md:p-1.5 rounded-lg hover:bg-black/10 ${textMuted}`} title="Insert emoji">
                            <Smile className="w-4 h-4" />
                          </button>
                          <div className="flex items-center gap-1 text-[11px]">
                            <PenTool className={`w-3 h-3 ${textMuted}`} />
                            <select
                              value={signatureKey}
                              onChange={(e) => setSignatureKey(e.target.value)}
                              className={`bg-transparent border ${borderCol} rounded-md px-1.5 py-0.5 text-[11px] focus:outline-none`}
                            >
                              <option value="personal" className="text-black">Personal</option>
                              <option value="college" className="text-black">College</option>
                              <option value="work" className="text-black">Work</option>
                            </select>
                          </div>
                        </div>

                        {showReplyEmoji && (
                          <div className={`absolute bottom-14 left-4 p-2 rounded-xl border shadow-xl flex gap-1.5 z-20 ${isDark ? 'bg-zinc-900 border-zinc-700' : 'bg-white border-zinc-300'}`}>
                            {['👍', '😊', '🙏', '🔥', '✅', '🚀', '📅'].map(em => (
                              <button
                                key={em}
                                onClick={() => { setReplyText(prev => prev + em); setShowReplyEmoji(false); }}
                                className="text-base hover:scale-125 transition"
                              >
                                {em}
                              </button>
                            ))}
                          </div>
                        )}

                        <div className="flex gap-2">
                          <button onClick={() => showNotice('Scheduled for tomorrow 9 AM')} className={`px-3 py-1.5 rounded-xl border ${borderCol} text-xs font-medium flex items-center gap-1.5`}>
                            <Clock className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Schedule</span>
                          </button>
                          <button
                            onClick={handleSendReply}
                            disabled={isSending}
                            className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
                          >
                            <Send className="w-3.5 h-3.5" /> {isSending ? 'Sending...' : 'Send Reply'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className={`h-full flex items-center justify-center text-sm ${textMuted}`}>Select an email to read</div>
            )}
          </div>
        </div>
      </main>

      {/* Mobile Floating Compose Button (Gmail-style FAB) */}
      {!mobileShowDetail && !showComposeModal && (
        <button
          onClick={() => { setActiveDraft(null); setShowComposeModal(true); }}
          className="md:hidden fixed bottom-5 right-5 z-30 h-14 w-14 rounded-2xl bg-gradient-to-tr from-violet-600 to-indigo-600 text-white shadow-2xl shadow-violet-600/40 flex items-center justify-center active:scale-95 transition"
          title="Compose Email"
        >
          <FileEdit className="w-6 h-6" />
        </button>
      )}

      {/* COMMAND PALETTE */}
      {showCmdPalette && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-start justify-center pt-20 md:pt-24 p-4" onClick={() => setShowCmdPalette(false)}>
          <div className={`w-full max-w-md rounded-2xl border ${borderCol} ${isDark ? 'bg-zinc-900' : 'bg-white'} shadow-2xl overflow-hidden`} onClick={(e) => e.stopPropagation()}>
            <div className={`p-3 border-b ${borderCol} flex items-center gap-2`}>
              <Command className="w-4 h-4 text-violet-500" />
              <input
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Type a command or action..."
                className="w-full bg-transparent text-xs focus:outline-none"
              />
              <button onClick={() => setShowCmdPalette(false)} className={`text-[10px] ${textMuted}`}>ESC</button>
            </div>
            <div className="p-2 space-y-1 max-h-64 overflow-y-auto">
              {commands.map((c, i) => (
                <button
                  key={i}
                  onClick={() => { c.action(); setShowCmdPalette(false); setCmdQuery(''); }}
                  className={`w-full text-left px-3 py-2.5 md:py-2 rounded-xl text-xs ${bgCardHover} flex items-center justify-between`}
                >
                  <span>{c.label}</span>
                  <span className={`text-[10px] ${textMuted}`}>↵</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SETTINGS MODAL */}
      {showSettings && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className={`w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl p-5 md:p-6 space-y-4 border ${borderCol} ${isDark ? 'bg-zinc-900' : 'bg-white shadow-2xl'}`}>
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-base flex items-center gap-2"><SlidersHorizontal className="w-4 h-4 text-violet-500" /> Cockpit Preferences</h3>
              <button onClick={() => setShowSettings(false)} className={textMuted}><X className="w-4 h-4" /></button>
            </div>
            <div className={`flex items-center justify-between p-3 rounded-xl border ${borderCol}`}>
              <div><div className="text-xs font-medium">Theme Mode</div><div className={`text-[11px] ${textMuted}`}>Dark or Light appearance</div></div>
              <button onClick={toggleTheme} className="px-3 py-1.5 rounded-lg bg-violet-600 text-white text-xs font-medium flex items-center gap-1.5">
                {isDark ? <><Sun className="w-3.5 h-3.5" /> Light</> : <><Moon className="w-3.5 h-3.5" /> Dark</>}
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {[
                { key: 'showSummary', title: 'AI Thread Summary', desc: 'Show 3-bullet summary card' },
                { key: 'showActionItems', title: 'Action Items Checklist', desc: 'Extract tasks & deadlines' },
                { key: 'showSuggestions', title: 'AI Replies & Templates', desc: 'Tone buttons & quick snippets' },
                { key: 'showUrgencyBadge', title: 'Urgency Badges', desc: 'Highlight urgent emails' },
                { key: 'showReadTime', title: 'Estimated Read Time', desc: 'Show ~1–2 min badges' },
                { key: 'compactList', title: 'Compact Inbox View', desc: 'Hide preview lines' }
              ].map(item => (
                <div key={item.key} className={`flex items-center justify-between p-3 rounded-xl border ${borderCol}`}>
                  <div><div className="font-medium">{item.title}</div><div className={`text-[11px] ${textMuted}`}>{item.desc}</div></div>
                  <input type="checkbox" checked={prefs[item.key]} onChange={() => updatePref(item.key)} className="w-4 h-4 accent-violet-500 cursor-pointer" />
                </div>
              ))}
            </div>
            <button onClick={() => setShowSettings(false)} className="w-full py-2.5 md:py-2 rounded-xl bg-violet-600 text-white text-xs font-semibold">Done</button>
          </div>
        </div>
      )}

      {/* CONNECT ACCOUNT MODAL (With Request Test Access Form) */}
      {showConnectModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className={`w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl p-5 md:p-6 space-y-4 border ${borderCol} ${isDark ? 'bg-zinc-900' : 'bg-white shadow-2xl'}`}>
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-base">Connect Email Account</h3>
              <button onClick={() => setShowConnectModal(false)} className={textMuted}><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-2">
              <button
                onClick={() => { window.location.href = `${API_URL}/auth/google`; }}
                className={`w-full p-3.5 rounded-xl border border-violet-500/40 ${bgCardHover} text-left text-xs font-medium flex items-center justify-between`}
              >
                <span>Google / Gmail (OAuth 2.0)</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 font-semibold">Live</span>
              </button>

              <button
                onClick={() => {
                  showNotice('🚧 Microsoft Outlook / 365 is under development and will be live soon. You can connect multiple Gmail accounts right now!');
                  setShowConnectModal(false);
                }}
                className={`w-full p-3.5 rounded-xl border ${borderCol} ${bgCardHover} text-left text-xs font-medium flex items-center justify-between`}
              >
                <span>Microsoft Outlook / 365 (Graph API)</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500 font-semibold">Coming Soon</span>
              </button>

              <button
                onClick={() => {
                  showNotice('🚧 Custom IMAP / SMTP is under development and will be live soon. You can connect multiple Gmail accounts right now!');
                  setShowConnectModal(false);
                }}
                className={`w-full p-3.5 rounded-xl border ${borderCol} ${bgCardHover} text-left text-xs font-medium flex items-center justify-between`}
              >
                <span>Custom IMAP / SMTP (Yahoo, Zoho, Work)</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500 font-semibold">Coming Soon</span>
              </button>
            </div>

            <form onSubmit={handleRequestAccess} className={`pt-3 mt-2 border-t ${borderCol} space-y-2`}>
              <p className={`text-[11px] ${textMuted}`}>
                Want to test with your own Gmail? Enter your email to request Test Access:
              </p>
              <div className="flex gap-2">
                <input
                  type="email"
                  value={requestEmail}
                  onChange={(e) => setRequestEmail(e.target.value)}
                  placeholder="your.email@gmail.com"
                  className={`flex-1 ${bgInput} border rounded-xl px-3 py-2 md:py-1.5 text-xs focus:outline-none focus:border-violet-500`}
                />
                <button
                  type="submit"
                  disabled={isRequestingAccess}
                  className="px-3.5 py-2 md:py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold shrink-0 disabled:opacity-50"
                >
                  {isRequestingAccess ? 'Sending...' : 'Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* GMAIL-STYLE COMPOSE (Full-screen on mobile, floating on desktop) */}
      <GmailCompose
        isOpen={showComposeModal}
        onClose={() => { setShowComposeModal(false); setActiveDraft(null); }}
        isDark={isDark}
        accounts={accounts}
        defaultAccountId={selectedAccount}
        initialDraft={activeDraft}
        onSent={(sentItem) => setEmails(prev => [sentItem, ...prev])}
        onDraftSaved={(draftItem) => setEmails(prev => [draftItem, ...prev])}
        showNotice={showNotice}
      />
    </div>
  );
}
