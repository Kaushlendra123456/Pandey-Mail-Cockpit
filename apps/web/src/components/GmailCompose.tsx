'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  X, Minus, Maximize2, Minimize2, Sparkles, Paperclip,
  Link2, Smile, Trash2, Send, PenTool, Loader2, FileText
} from 'lucide-react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

interface AttachmentFile {
  name: string;
  size: number;
  mimeType: string;
  dataBase64: string;
}

interface AccountItem {
  id: string;
  name: string;
  email?: string;
  provider: string;
}

interface GmailComposeProps {
  isOpen: boolean;
  onClose: () => void;
  isDark: boolean;
  accounts: AccountItem[];
  defaultAccountId: string;
  onSent: (sentItem: any) => void;
  onDraftSaved: (draftItem: any) => void;
  showNotice: (msg: string) => void;
  initialDraft?: { to?: string; subject?: string; body?: string; threadId?: string; accountId?: string } | null;
}

const SIGNATURES: Record<string, string> = {
  personal: '\n\nBest regards,\nKaushlendra Pandey',
  college: '\n\nRegards,\nKaushlendra Pandey\nB.Sc. IT | KES Shroff College',
  work: '\n\nBest,\nKaushlendra\nPandey Universe'
};

export default function GmailCompose({
  isOpen,
  onClose,
  isDark,
  accounts,
  defaultAccountId,
  onSent,
  onDraftSaved,
  showNotice,
  initialDraft
}: GmailComposeProps) {
  const sendableAccounts = accounts.filter(a => a.id !== 'all' && a.id !== 'gmail_demo');

  const [fromAccount, setFromAccount] = useState('');
  const [to, setTo] = useState('');
  const [cc, setCc] = useState('');
  const [bcc, setBcc] = useState('');
  const [showCc, setShowCc] = useState(false);
  const [showBcc, setShowBcc] = useState(false);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [attachments, setAttachments] = useState<AttachmentFile[]>([]);

  const [aiPrompt, setAiPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [sigKey, setSigKey] = useState('personal');

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      const preferred =
        initialDraft?.accountId && initialDraft.accountId !== 'all'
          ? initialDraft.accountId
          : defaultAccountId !== 'all'
          ? defaultAccountId
          : sendableAccounts[0]?.id || '';
      setFromAccount(preferred);
      setTo(initialDraft?.to || '');
      setSubject(initialDraft?.subject === '(No Subject)' ? '' : (initialDraft?.subject || ''));
      setBody(initialDraft?.body || '');
      setAttachments([]);
      setMinimized(false);
    }
  }, [isOpen, initialDraft, defaultAccountId]);

  if (!isOpen) return null;

  const resetFields = () => {
    setTo('');
    setCc('');
    setBcc('');
    setShowCc(false);
    setShowBcc(false);
    setSubject('');
    setBody('');
    setAttachments([]);
    setAiPrompt('');
    setMinimized(false);
    setMaximized(false);
  };

  const handleClose = async () => {
    const hasContent = to.trim() || subject.trim() || body.trim() || attachments.length > 0;
    if (!hasContent || sendableAccounts.length === 0) {
      onClose();
      return;
    }

    try {
      const res = await fetch(`${API_URL}/api/drafts`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountId: fromAccount, to, cc, bcc, subject, body, attachments })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        onDraftSaved({
          id: data.messageId || String(Date.now()),
          accountId: data.accountEmail || fromAccount,
          accountEmail: data.accountEmail || fromAccount,
          provider: 'Gmail',
          sender: `To: ${to || '(Draft)'}`,
          senderEmail: to,
          subject: subject || '(No Subject)',
          preview: body.slice(0, 120) || 'Saved draft',
          body,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          timestamp: Date.now(),
          unread: false,
          category: 'drafts',
          urgency: 'NORMAL',
          readTime: '1 min',
          starred: false,
          pinned: false,
          trashed: false,
          archived: false,
          hasAttachment: attachments.length > 0,
          summary: ['Saved draft — click to continue editing.'],
          actionItems: [],
          toneReplies: { professional: '', friendly: '', short: '' }
        });
        showNotice(`📝 Draft saved on ${data.accountEmail || 'Gmail'}`);
      }
    } catch {
      showNotice('⚠️ Could not sync draft to Gmail');
    }
    resetFields();
    onClose();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    files.forEach(file => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        const base64 = result.split(',')[1] || '';
        setAttachments(prev => [
          ...prev,
          { name: file.name, size: file.size, mimeType: file.type || 'application/octet-stream', dataBase64: base64 }
        ]);
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const handleAiDraft = async () => {
    if (!aiPrompt.trim()) return;
    setIsGenerating(true);
    try {
      const res = await fetch(`${API_URL}/api/ai/draft`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: aiPrompt, tone: 'professional', currentSubject: subject })
      });
      const data = await res.json();
      if (res.ok) {
        if (data.subject && !subject.trim()) setSubject(data.subject);
        if (data.body) setBody(data.body);
        setAiPrompt('');
        showNotice('✨ AI draft generated!');
      } else {
        showNotice(`❌ ${data.error || 'AI draft failed'}`);
      }
    } catch {
      showNotice('❌ Could not reach AI service');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSend = async () => {
    if (!to.trim() || !subject.trim()) {
      showNotice('⚠️ Please add recipient and subject');
      return;
    }
    if (sendableAccounts.length === 0) {
      showNotice('⚠️ Demo Mode: Connect your own Gmail account to send real emails.');
      return;
    }
    setIsSending(true);
    try {
      const res = await fetch(`${API_URL}/api/emails/send`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountId: fromAccount, to, cc, bcc, subject, body, threadId: initialDraft?.threadId, attachments })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        onSent({
          id: data.id || String(Date.now()),
          accountId: data.accountEmail || fromAccount,
          accountEmail: data.accountEmail || fromAccount,
          provider: 'Gmail',
          sender: `To: ${to}`,
          senderEmail: to,
          subject,
          preview: body.slice(0, 120),
          body,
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
          hasAttachment: attachments.length > 0,
          summary: ['Sent via Pandey Mail Cockpit.'],
          actionItems: [],
          toneReplies: { professional: '', friendly: '', short: '' }
        });
        showNotice(`✅ Email sent from ${data.accountEmail || 'Gmail'}!`);
        resetFields();
        onClose();
      } else {
        showNotice(`❌ ${data.error || 'Failed to send'}`);
      }
    } catch {
      showNotice('❌ Backend not reachable');
    } finally {
      setIsSending(false);
    }
  };

  const handleDiscard = () => {
    resetFields();
    onClose();
    showNotice('🗑️ Draft discarded');
  };

  const containerBg = isDark
    ? 'bg-zinc-900 border-zinc-700/80 text-zinc-100'
    : 'bg-white border-zinc-300 text-zinc-900';
  const headerBg = isDark ? 'bg-zinc-800/90' : 'bg-slate-100';
  const borderCol = isDark ? 'border-zinc-800' : 'border-zinc-200';
  const muted = isDark ? 'text-zinc-400' : 'text-zinc-500';

  // Full-screen on mobile; floating bottom-right window on desktop (md+)
  const positionClass = maximized
    ? 'fixed inset-0 md:inset-6 z-50 w-full h-full md:w-auto md:h-auto md:rounded-2xl'
    : minimized
    ? 'fixed bottom-0 right-0 left-0 md:left-auto md:right-6 z-50 w-full md:w-72 h-12 md:h-11 md:rounded-t-2xl'
    : 'fixed inset-0 md:inset-auto md:bottom-0 md:right-6 z-50 w-full h-full md:w-[540px] md:h-[560px] md:max-h-[88vh] md:rounded-t-2xl';

  return (
    <div className={`${positionClass} border shadow-2xl flex flex-col overflow-hidden transition-all duration-150 ${containerBg}`}>
      <div
        className={`${headerBg} px-4 py-3 md:py-2.5 flex items-center justify-between cursor-pointer select-none border-b ${borderCol}`}
        onClick={() => minimized && setMinimized(false)}
      >
        <span className="text-sm md:text-xs font-semibold truncate">{subject || 'New Message'}</span>
        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <button onClick={() => setMinimized(!minimized)} className={`hidden md:inline-flex p-1 rounded hover:bg-black/10 ${muted}`} title="Minimize">
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button onClick={() => { setMinimized(false); setMaximized(!maximized); }} className={`hidden md:inline-flex p-1 rounded hover:bg-black/10 ${muted}`} title="Full screen">
            {maximized ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
          <button onClick={handleClose} className={`p-1.5 md:p-1 rounded hover:bg-black/10 ${muted}`} title="Save & Close">
            <X className="w-4 h-4 md:w-3.5 md:h-3.5" />
          </button>
        </div>
      </div>

      {!minimized && (
        <>
          {sendableAccounts.length > 0 && (
            <div className={`px-4 border-b ${borderCol} flex items-center gap-2 text-xs`}>
              <span className={muted}>From</span>
              <select
                value={fromAccount}
                onChange={(e) => setFromAccount(e.target.value)}
                className="flex-1 py-2 md:py-1.5 bg-transparent focus:outline-none text-xs font-medium"
              >
                {sendableAccounts.map(acc => (
                  <option key={acc.id} value={acc.id} className="text-black">
                    {acc.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className={`px-4 border-b ${borderCol} flex items-center gap-2 text-xs`}>
            <span className={muted}>To</span>
            <input
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder="recipient@example.com"
              className="flex-1 py-2.5 md:py-2 bg-transparent focus:outline-none text-sm md:text-xs"
            />
            <button onClick={() => setShowCc(!showCc)} className={`text-xs md:text-[11px] hover:underline ${muted}`}>Cc</button>
            <button onClick={() => setShowBcc(!showBcc)} className={`text-xs md:text-[11px] hover:underline ${muted}`}>Bcc</button>
          </div>

          {showCc && (
            <div className={`px-4 border-b ${borderCol} flex items-center gap-2 text-xs`}>
              <span className={muted}>Cc</span>
              <input value={cc} onChange={(e) => setCc(e.target.value)} className="flex-1 py-2 md:py-1.5 bg-transparent focus:outline-none text-sm md:text-xs" />
            </div>
          )}

          {showBcc && (
            <div className={`px-4 border-b ${borderCol} flex items-center gap-2 text-xs`}>
              <span className={muted}>Bcc</span>
              <input value={bcc} onChange={(e) => setBcc(e.target.value)} className="flex-1 py-2 md:py-1.5 bg-transparent focus:outline-none text-sm md:text-xs" />
            </div>
          )}

          <div className={`px-4 border-b ${borderCol}`}>
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject"
              className="w-full py-2.5 md:py-2 bg-transparent focus:outline-none text-sm md:text-xs font-medium"
            />
          </div>

          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write your email..."
            className="flex-1 p-4 bg-transparent focus:outline-none text-sm md:text-xs leading-relaxed resize-none"
          />

          {attachments.length > 0 && (
            <div className={`px-4 py-2 border-t ${borderCol} flex flex-wrap gap-1.5 max-h-24 overflow-y-auto`}>
              {attachments.map((file, idx) => (
                <span key={idx} className={`inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-lg border ${borderCol} ${isDark ? 'bg-zinc-800' : 'bg-zinc-100'}`}>
                  <FileText className="w-3 h-3 text-violet-400" />
                  <span className="max-w-[140px] truncate">{file.name}</span>
                  <span className={muted}>({Math.max(1, Math.round(file.size / 1024))} KB)</span>
                  <button onClick={() => setAttachments(prev => prev.filter((_, i) => i !== idx))} className="hover:text-rose-500">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className={`mx-3 mb-2 px-3 py-2 md:py-1.5 rounded-xl border ${isDark ? 'bg-zinc-800/80 border-zinc-700' : 'bg-slate-100 border-slate-200'} flex items-center gap-2`}>
            <Sparkles className="w-4 h-4 md:w-3.5 md:h-3.5 text-violet-500 shrink-0" />
            <input
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAiDraft()}
              placeholder="Describe your message (AI draft)..."
              className="flex-1 bg-transparent text-xs focus:outline-none"
            />
            <button
              onClick={handleAiDraft}
              disabled={isGenerating || !aiPrompt.trim()}
              className="text-xs md:text-[11px] font-semibold text-violet-500 hover:text-violet-400 disabled:opacity-40 flex items-center gap-1"
            >
              {isGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Draft'}
            </button>
          </div>

          <div className={`px-3 py-3 md:py-2.5 border-t ${borderCol} flex items-center justify-between gap-2 relative`}>
            <div className="flex items-center gap-1 flex-wrap">
              <button
                onClick={handleSend}
                disabled={isSending}
                className="px-4 py-2 md:py-1.5 rounded-full bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
              >
                {isSending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                {isSending ? 'Sending...' : 'Send'}
              </button>

              <input ref={fileInputRef} type="file" multiple className="hidden" onChange={handleFileChange} />
              <button onClick={() => fileInputRef.current?.click()} className={`p-2 md:p-1.5 rounded-lg hover:bg-black/10 ${muted}`} title="Attach files">
                <Paperclip className="w-4 h-4" />
              </button>

              <button
                onClick={() => {
                  const url = window.prompt('Enter URL to insert:');
                  if (url) setBody(prev => `${prev}${prev ? ' ' : ''}${url}`);
                }}
                className={`p-2 md:p-1.5 rounded-lg hover:bg-black/10 ${muted}`}
                title="Insert link"
              >
                <Link2 className="w-4 h-4" />
              </button>

              <button onClick={() => setShowEmoji(!showEmoji)} className={`p-2 md:p-1.5 rounded-lg hover:bg-black/10 ${muted}`} title="Insert emoji">
                <Smile className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-1 ml-1">
                <PenTool className={`w-3.5 h-3.5 ${muted}`} />
                <select
                  value={sigKey}
                  onChange={(e) => {
                    setSigKey(e.target.value);
                    setBody(prev => prev + SIGNATURES[e.target.value]);
                  }}
                  className={`bg-transparent text-[11px] border ${borderCol} rounded-md px-1 py-0.5 focus:outline-none`}
                  title="Insert signature"
                >
                  <option value="personal" className="text-black">Personal</option>
                  <option value="college" className="text-black">College</option>
                  <option value="work" className="text-black">Work</option>
                </select>
              </div>
            </div>

            {showEmoji && (
              <div className={`absolute bottom-14 left-4 md:left-16 p-2 rounded-xl border shadow-xl flex gap-1.5 z-20 ${containerBg}`}>
                {['👍', '😊', '🙏', '🔥', '✅', '🚀', '📅'].map(em => (
                  <button
                    key={em}
                    onClick={() => { setBody(prev => prev + em); setShowEmoji(false); }}
                    className="text-lg md:text-base hover:scale-125 transition"
                  >
                    {em}
                  </button>
                ))}
              </div>
            )}

            <button onClick={handleDiscard} className={`p-2 md:p-1.5 rounded-lg hover:bg-rose-500/20 hover:text-rose-500 ${muted}`} title="Discard draft">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
