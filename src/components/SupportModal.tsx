import React, { useCallback, useEffect, useState } from 'react';
import { LifeBuoy, MessageSquarePlus, RefreshCw, Send, User, X } from 'lucide-react';
import {
  AccountUser,
  createSupportTicket,
  fetchMyTickets,
  replyMyTicket,
  SupportTicket,
} from '../game/netClient';

interface SupportModalProps {
  account: AccountUser | null;
  onOpenProfile: () => void;
  onClose: () => void;
}

const CATEGORIES = [
  { id: 'bug', label: 'مشکل فنی' },
  { id: 'account', label: 'حساب کاربری' },
  { id: 'coin', label: 'سکه و فروشگاه' },
  { id: 'report', label: 'گزارش بازیکن' },
  { id: 'suggestion', label: 'پیشنهاد' },
];

const STATUS_BADGE: Record<SupportTicket['status'], { label: string; cls: string }> = {
  open: { label: 'در انتظار پاسخ', cls: 'bg-amber-400/15 border-amber-400/45 text-amber-300' },
  answered: { label: 'پاسخ داده‌شده', cls: 'bg-emerald-500/15 border-emerald-400/45 text-emerald-300' },
  closed: { label: 'بسته شده', cls: 'bg-zinc-500/15 border-zinc-400/35 text-zinc-300' },
};

export const SupportModal: React.FC<SupportModalProps> = ({
  account,
  onOpenProfile,
  onClose,
}) => {
  const [tab, setTab] = useState<'new' | 'list'>('new');
  const [category, setCategory] = useState('bug');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [replyText, setReplyText] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const loadTickets = useCallback(async () => {
    if (!account) return;
    setBusy(true);
    const res = await fetchMyTickets();
    setBusy(false);
    if (res.ok && res.data.tickets) {
      setTickets(res.data.tickets);
    }
  }, [account]);

  useEffect(() => {
    if (account && tab === 'list') {
      void loadTickets();
    }
  }, [account, tab, loadTickets]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!account) return;
    setBusy(true);
    setFeedback(null);
    const res = await createSupportTicket({ category, subject, message });
    setBusy(false);
    if (!res.ok || !res.data.ticket) {
      setFeedback({ ok: false, text: res.data.error || 'ارسال تیکت انجام نشد.' });
      return;
    }
    setSubject('');
    setMessage('');
    setTickets((prev) => [res.data.ticket, ...prev]);
    setSelectedId(res.data.ticket.id);
    setTab('list');
    setFeedback({ ok: true, text: `تیکت #${res.data.ticket.id} با موفقیت ثبت شد.` });
  };

  const handleReply = async (ticketId: number) => {
    if (!replyText.trim()) return;
    setBusy(true);
    const res = await replyMyTicket(ticketId, replyText.trim());
    setBusy(false);
    if (!res.ok || !res.data.ticket) {
      setFeedback({ ok: false, text: res.data.error || 'ارسال پاسخ انجام نشد.' });
      return;
    }
    setReplyText('');
    setTickets((prev) => prev.map((t) => (t.id === ticketId ? res.data.ticket : t)));
  };

  const selected = tickets.find((t) => t.id === selectedId) ?? null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4"
      style={{ backgroundColor: 'rgba(6, 8, 16, 0.86)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-3xl border border-amber-400/40 shadow-2xl overflow-hidden"
        style={{ backgroundColor: 'rgba(10, 14, 24, 0.98)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1 w-full bg-gradient-to-l from-amber-400 via-teal-400 to-cyan-500 shrink-0" />

        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2">
            <LifeBuoy className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="text-sm sm:text-base font-black text-white">پشتیبانی و ارسال تیکت</h2>
              <p className="text-[10px] text-zinc-400">ارتباط مستقیم با تیم مدیریت آتش‌میدان</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="w-9 h-9 flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-3">
          {!account ? (
            <div className="py-8 text-center space-y-3">
              <User className="w-10 h-10 text-teal-300 mx-auto" />
              <p className="text-sm font-black text-white">برای ارسال و پیگیری تیکت وارد حساب شوید</p>
              <p className="text-xs text-zinc-400">پاسخ مدیریت مستقیماً به شناسه عددی حساب شما ارسال می‌شود.</p>
              <button
                type="button"
                onClick={onOpenProfile}
                className="min-h-[44px] px-6 rounded-xl bg-teal-400 text-zinc-950 text-xs font-black cursor-pointer"
              >
                رفتن به پروفایل / ورود
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-black/55 border border-white/10 flex-1">
                  <button
                    type="button"
                    onClick={() => setTab('new')}
                    className={`min-h-[36px] rounded-lg text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      tab === 'new' ? 'bg-amber-400 text-zinc-950' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5" />
                    <span>تیکت جدید</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('list')}
                    className={`min-h-[36px] rounded-lg text-xs font-black cursor-pointer ${
                      tab === 'list' ? 'bg-teal-400 text-zinc-950' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    تیکت‌های من ({tickets.length})
                  </button>
                </div>
                {tab === 'list' && (
                  <button
                    type="button"
                    onClick={() => void loadTickets()}
                    aria-label="بروزرسانی"
                    className="w-10 h-10 flex items-center justify-center rounded-xl border border-white/15 bg-white/5 text-zinc-200 cursor-pointer"
                  >
                    <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
                  </button>
                )}
              </div>

              {feedback && (
                <div
                  className={`px-3 py-2 rounded-xl border text-xs font-bold ${
                    feedback.ok
                      ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
                      : 'border-rose-400/45 bg-rose-500/15 text-rose-200'
                  }`}
                >
                  {feedback.text}
                </div>
              )}

              {tab === 'new' ? (
                <form onSubmit={(e) => void handleSubmit(e)} className="space-y-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    {CATEGORIES.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setCategory(c.id)}
                        className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer ${
                          category === c.id
                            ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                            : 'border-white/10 bg-white/5 text-zinc-400'
                        }`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    required
                    maxLength={64}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="موضوع پیام..."
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-black/60 border border-white/15 text-xs font-bold text-white focus:outline-none focus:border-amber-400"
                  />
                  <textarea
                    required
                    rows={3}
                    maxLength={600}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="مشکل یا درخواست خود را دقیق بنویسید..."
                    className="w-full p-3.5 rounded-xl bg-black/60 border border-white/15 text-xs text-white leading-relaxed focus:outline-none focus:border-amber-400 resize-none"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full min-h-[44px] rounded-xl bg-gradient-to-l from-amber-300 to-orange-400 text-zinc-950 text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span>{busy ? 'در حال ارسال…' : 'ارسال تیکت به پشتیبانی'}</span>
                  </button>
                </form>
              ) : selected ? (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    className="text-xs font-bold text-teal-300 cursor-pointer"
                  >
                    ← بازگشت به فهرست تیکت‌ها
                  </button>
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
                    <div>
                      <span className="text-xs font-black text-white">#{selected.id} · {selected.subject}</span>
                    </div>
                    <span className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold ${STATUS_BADGE[selected.status].cls}`}>
                      {STATUS_BADGE[selected.status].label}
                    </span>
                  </div>
                  <div className="space-y-2 max-h-52 overflow-y-auto pl-1">
                    {selected.messages.map((m, i) => (
                      <div
                        key={i}
                        className={`p-2.5 rounded-xl border text-xs leading-relaxed ${
                          m.sender === 'admin'
                            ? 'border-emerald-400/40 bg-emerald-500/12 text-emerald-100'
                            : 'border-white/10 bg-white/[0.04] text-zinc-200'
                        }`}
                      >
                        <div className="text-[10px] font-black opacity-80 mb-0.5">{m.name}</div>
                        <p>{m.text}</p>
                      </div>
                    ))}
                  </div>
                  {selected.status !== 'closed' && (
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="پاسخ تکمیلی..."
                        className="flex-1 min-h-[40px] px-3 rounded-xl bg-black/60 border border-white/15 text-xs text-white"
                      />
                      <button
                        type="button"
                        disabled={busy || !replyText.trim()}
                        onClick={() => void handleReply(selected.id)}
                        className="min-h-[40px] px-4 rounded-xl bg-teal-400 text-zinc-950 text-xs font-black cursor-pointer"
                      >
                        ارسال
                      </button>
                    </div>
                  )}
                </div>
              ) : tickets.length === 0 ? (
                <div className="py-8 text-center text-xs text-zinc-400">هنوز تیکتی ثبت نکرده‌اید.</div>
              ) : (
                <div className="space-y-2">
                  {tickets.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedId(t.id)}
                      className="w-full p-3 rounded-xl border border-white/10 bg-white/[0.04] hover:border-teal-400/40 flex items-center justify-between gap-2 text-right cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-black text-white truncate">#{t.id} · {t.subject}</div>
                        <div className="text-[10px] text-zinc-400 mt-0.5 truncate">
                          {t.messages[t.messages.length - 1]?.text}
                        </div>
                      </div>
                      <span className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold shrink-0 ${STATUS_BADGE[t.status].cls}`}>
                        {STATUS_BADGE[t.status].label}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
