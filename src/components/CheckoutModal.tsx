import React, { useCallback, useEffect, useState } from 'react';
import {
  X,
  Check,
  Copy,
  ShieldCheck,
  Sparkles,
  AlertCircle,
  ExternalLink,
  Layers,
  Unlock,
  RefreshCw,
  Mail,
  Webhook,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  KOFI_PROFILE_URL,
  KOFI_HANDLE,
  BUNDLE_PRICE_USD,
  PER_SHEET_PRICE_USD,
  STANDARD_BOOKLET_SHEETS,
  formatUsd,
  getKofiCheckoutUrl,
} from '../utils/pricing';
import { apiUrl } from '../utils/api';

interface CheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUnlockPro: (refNumber: string) => void;
  onUnlockSheets?: (sheets: number[], refNumber: string) => void;
  unlockedSheets?: number[];
  initialSheet?: number | null;
  totalSheets?: number;
  language: 'en' | 'fil';
}

type PurchaseMode = 'per-sheet' | 'bundle';

interface KofiStatusResponse {
  webhookConfigured: boolean;
  webhookPath: string;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  isOpen,
  onClose,
  onUnlockPro,
  onUnlockSheets,
  unlockedSheets = [],
  initialSheet = null,
  totalSheets = STANDARD_BOOKLET_SHEETS,
  language,
}) => {
  const effectiveSheetCount = Math.max(STANDARD_BOOKLET_SHEETS, totalSheets);
  const unlockedSet = new Set<number>(unlockedSheets);

  const [purchaseMode, setPurchaseMode] = useState<PurchaseMode>(
    initialSheet ? 'per-sheet' : 'bundle'
  );
  const [selectedSheets, setSelectedSheets] = useState<number[]>([]);
  const [lookupInput, setLookupInput] = useState('');
  const [supporterName, setSupporterName] = useState('');
  const [refNumber, setRefNumber] = useState('');
  const [autoFilledNotice, setAutoFilledNotice] = useState('');
  const [isRequestingCode, setIsRequestingCode] = useState(false);
  const [isWaitingForKofi, setIsWaitingForKofi] = useState(false);
  const [webhookConfigured, setWebhookConfigured] = useState<boolean | null>(null);
  const [showWebhookSetup, setShowWebhookSetup] = useState(false);
  const [copiedHandle, setCopiedHandle] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [error, setError] = useState('');
  const [verifying, setVerifying] = useState(false);

  const webhookUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/kofi-webhook`
      : '/api/kofi-webhook';

  const triggerSuccessConfetti = () => {
    try {
      confetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#B88E3C', '#2C2523', '#E6C687', '#10B981'],
      });
    } catch {
      // Confetti fallback
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setAutoFilledNotice('');
    if (initialSheet && initialSheet >= 1 && initialSheet <= effectiveSheetCount) {
      setPurchaseMode('per-sheet');
      setSelectedSheets(unlockedSet.has(initialSheet) ? [] : [initialSheet]);
    } else {
      const firstLocked = Array.from({ length: effectiveSheetCount }, (_, idx) => idx + 1).find(
        (num) => !unlockedSet.has(num) && num > 1
      );
      setSelectedSheets(firstLocked ? [firstLocked] : []);
      setPurchaseMode('bundle');
    }

    fetch(apiUrl('/api/kofi/status'))
      .then((res) => (res.ok ? res.json() : null))
      .then((data: KofiStatusResponse | null) => {
        if (data && typeof data.webhookConfigured === 'boolean') {
          setWebhookConfigured(data.webhookConfigured);
        }
      })
      .catch(() => {
        setWebhookConfigured(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialSheet, effectiveSheetCount]);

  const applyServerEntitlement = useCallback(
    (unlockAll: boolean, sheets: number[], unlockCode: string) => {
      triggerSuccessConfetti();
      if (unlockAll) {
        onUnlockPro(unlockCode);
      } else if (onUnlockSheets && sheets.length > 0) {
        onUnlockSheets(sheets, unlockCode);
      } else {
        onUnlockPro(unlockCode);
      }
      onClose();
    },
    [onClose, onUnlockPro, onUnlockSheets]
  );

  const handleRequestCode = useCallback(
    async (silent = false) => {
      const query = lookupInput.trim();
      const isEmail = query.includes('@');
      if (!query || (isEmail && !supporterName.trim())) {
        if (!silent) {
          setError(
            language === 'fil'
              ? 'Ilagay ang Ko-fi Transaction ID, O ang parehong Email at Pangalan na ginamit sa Ko-fi.'
              : 'Enter your Ko-fi Transaction ID, OR both the Email and Display Name used on Ko-fi.'
          );
        }
        return false;
      }

      if (!silent) {
        setIsRequestingCode(true);
        setError('');
      }

      try {
        const res = await fetch(apiUrl('/api/kofi/request-code'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            isEmail
              ? { email: query, fromName: supporterName.trim() }
              : { transactionId: query }
          ),
        });

        const data = await res.json();
        if (!res.ok || !data?.found || !data?.unlockCode) {
          if (!silent) {
            setError(
              data?.error ||
                (language === 'fil'
                  ? 'Wala pang natatanggap na bayad mula sa Ko-fi para diyan. Siguraduhing tapos na ang bayad sa Ko-fi.'
                  : 'No confirmed Ko-fi webhook payment found yet for that email/transaction ID.')
            );
          }
          return false;
        }

        setRefNumber(data.unlockCode);
        setIsWaitingForKofi(false);
        setError('');
        const unlockedScopeLabel = data.unlockAll
          ? language === 'fil'
            ? 'All Sheets (PRO)'
            : 'All Sheets (PRO)'
          : `Sheet ${(data.sheets as number[]).join(', ')}`;
        setAutoFilledNotice(
          language === 'fil'
            ? `Auto-filled mula sa Ko-fi: ${data.unlockCode} (${unlockedScopeLabel})`
            : `Auto-filled from Ko-fi: ${data.unlockCode} (${unlockedScopeLabel})`
        );
        return true;
      } catch {
        if (!silent) {
          setError(
            language === 'fil'
              ? 'Hindi makakonekta sa Ko-fi verification server.'
              : 'Could not reach the Ko-fi verification server.'
          );
        }
        return false;
      } finally {
        if (!silent) {
          setIsRequestingCode(false);
        }
      }
    },
    [language, lookupInput, supporterName]
  );

  // Live auto-poll Ko-fi webhook code every 5s when user clicked "Pay on Ko-fi" with lookup filled
  useEffect(() => {
    const q = lookupInput.trim();
    if (!isOpen || !isWaitingForKofi || !q) return;
    if (q.includes('@') && !supporterName.trim()) return;
    const timer = window.setInterval(() => {
      void handleRequestCode(true);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [isOpen, isWaitingForKofi, lookupInput, supporterName, handleRequestCode]);

  if (!isOpen) return null;

  const toggleSheetSelection = (sheetNum: number) => {
    if (unlockedSet.has(sheetNum)) return;
    setError('');
    setSelectedSheets((prev) =>
      prev.includes(sheetNum) ? prev.filter((s) => s !== sheetNum) : [...prev, sheetNum].sort((a, b) => a - b)
    );
  };

  const selectRemainingSheets = () => {
    const remaining: number[] = [];
    for (let i = 1; i <= effectiveSheetCount; i++) {
      if (!unlockedSet.has(i)) remaining.push(i);
    }
    setSelectedSheets(remaining);
    setError('');
  };

  const computedPerSheetTotal = Number((selectedSheets.length * PER_SHEET_PRICE_USD).toFixed(2));
  const amountDueUsd =
    purchaseMode === 'bundle'
      ? BUNDLE_PRICE_USD
      : selectedSheets.length >= effectiveSheetCount
      ? BUNDLE_PRICE_USD
      : computedPerSheetTotal;

  const kofiNote =
    purchaseMode === 'bundle'
      ? `[ALL] Sovereign Cross Stitch Full 9-Sheet Unlock (${formatUsd(BUNDLE_PRICE_USD, true)} USD)`
      : `[SHEETS:${selectedSheets.join(',')}] Sovereign Cross Stitch (${formatUsd(amountDueUsd, true)} USD)`;

  const kofiCheckoutHref = getKofiCheckoutUrl(kofiNote);

  const handleCopyHandle = () => {
    navigator.clipboard.writeText(KOFI_PROFILE_URL);
    setCopiedHandle(true);
    setTimeout(() => setCopiedHandle(false), 2500);
  };

  const handleCopyWebhookUrl = () => {
    navigator.clipboard.writeText(webhookUrl);
    setCopiedWebhook(true);
    setTimeout(() => setCopiedWebhook(false), 2500);
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!refNumber.trim()) {
      setError(
        language === 'fil'
          ? 'Paki-request o ilagay muna ang inyong Ko-fi Unlock Code.'
          : 'Please request or enter your Ko-fi Unlock Code.'
      );
      return;
    }

    setVerifying(true);
    setError('');

    try {
      const res = await fetch(apiUrl('/api/kofi/verify-code'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: refNumber.trim() }),
      });

      const data = await res.json();
      if (!res.ok || !data?.valid) {
        setError(
          data?.error ||
            (language === 'fil'
              ? 'Hindi balido o wala pang kumpirmasyon mula sa Ko-fi ang code na ito.'
              : 'Invalid or unconfirmed Ko-fi unlock code.')
        );
        return;
      }

      applyServerEntitlement(
        Boolean(data.unlockAll),
        Array.isArray(data.sheets) ? data.sheets : [],
        data.unlockCode || refNumber.trim()
      );
    } catch {
      setError(
        language === 'fil'
          ? 'Nagkaroon ng problema sa pag-verify ng Ko-fi code sa server.'
          : 'Failed to verify the Ko-fi unlock code with the server.'
      );
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto">
      <div className="relative w-full max-w-xl bg-[#FAF7F2] rounded-xl border border-[#E8E1D5] shadow-2xl overflow-hidden my-auto">
        {/* Header banner */}
        <div className="bg-[#2C2523] text-white p-6 pb-5 relative">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 text-[#C5BCB6] hover:text-white transition-colors p-1 cursor-pointer"
            aria-label={language === 'fil' ? 'Isara' : 'Close checkout'}
          >
            <X className="w-5 h-5" />
          </button>
          <div className="flex flex-wrap items-center gap-2 text-[#E6C687] text-xs font-semibold tracking-wider uppercase mb-1">
            <Sparkles className="w-4 h-4" />
            <span>Ko-fi USD Auto-Code & Webhook Verification</span>
            {webhookConfigured !== null && (
              <span
                className={`ml-auto mr-6 px-2 py-0.5 rounded text-[10px] font-mono ${
                  webhookConfigured
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                    : 'bg-amber-500/20 text-amber-200 border border-amber-400/30'
                }`}
              >
                {webhookConfigured ? 'Webhook Live' : 'Setup Token Required'}
              </span>
            )}
          </div>
          <h3 className="font-serif text-2xl font-bold tracking-tight text-white">
            {language === 'fil'
              ? 'I-unlock Per Sheet o Buong 9-Sheet Bundle'
              : 'Unlock Per Sheet or All 9 Sheets'}
          </h3>
          <p className="text-xs text-[#D7CFC7] mt-1">
            {language === 'fil'
              ? `Direktang bayad sa USD via Ko-fi: ${formatUsd(PER_SHEET_PRICE_USD, true)} bawat sheet (${formatUsd(BUNDLE_PRICE_USD, true)} ≈ ₱1,299 ÷ 9) o ${formatUsd(BUNDLE_PRICE_USD, true)} minsanan.`
              : `Direct USD payment via Ko-fi: ${formatUsd(PER_SHEET_PRICE_USD, true)} per sheet (${formatUsd(BUNDLE_PRICE_USD, true)} ≈ ₱1,299 ÷ 9) or ${formatUsd(BUNDLE_PRICE_USD, true)} one-time.`}
          </p>
        </div>

        <div className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* Payment Mode Selector: Per Sheet vs Unlock All */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                setPurchaseMode('per-sheet');
                setError('');
              }}
              className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                purchaseMode === 'per-sheet'
                  ? 'bg-white border-[#B88E3C] ring-2 ring-[#B88E3C]/25 shadow-xs'
                  : 'bg-[#F3EFE7] border-[#E0D7C9] hover:bg-white/80'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#2C2523] flex items-center gap-1.5">
                  <Unlock className="w-3.5 h-3.5 text-[#B88E3C]" />
                  <span>Per-Sheet Unlock</span>
                </span>
                <span className="font-mono text-xs font-bold text-[#8C6B1B] bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                  {formatUsd(PER_SHEET_PRICE_USD, true)}/sh
                </span>
              </div>
              <p className="text-[11px] text-[#7A6E65] mt-1">
                {language === 'fil'
                  ? `Hati sa 9 sheets (${formatUsd(BUNDLE_PRICE_USD, true)} ÷ 9 · ~₱1,299 equiv.).`
                  : `Split across 9 sheets (${formatUsd(BUNDLE_PRICE_USD, true)} ÷ 9 · ~₱1,299 equiv.).`}
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setPurchaseMode('bundle');
                setError('');
              }}
              className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer relative ${
                purchaseMode === 'bundle'
                  ? 'bg-white border-[#2C2523] ring-2 ring-[#2C2523]/20 shadow-xs'
                  : 'bg-[#F3EFE7] border-[#E0D7C9] hover:bg-white/80'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#2C2523] flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#B88E3C]" />
                  <span>{language === 'fil' ? 'Unlock All (Minsanan)' : 'Unlock All Sheets'}</span>
                </span>
                <span className="font-mono text-xs font-bold text-white bg-[#2C2523] px-2 py-0.5 rounded">
                  {formatUsd(BUNDLE_PRICE_USD, true)} USD
                </span>
              </div>
              <p className="text-[11px] text-[#7A6E65] mt-1">
                {language === 'fil'
                  ? 'Isang bayad para sa Sheets 1–9, Stitcher Kit ZIP & commercial rights.'
                  : 'One-time full unlock for Sheets 1–9, Stitcher Kit ZIP & commercial license.'}
              </p>
            </button>
          </div>

          {/* Interactive Sheet 1–9 Selector (when in per-sheet mode) */}
          {purchaseMode === 'per-sheet' && (
            <div className="bg-white border border-[#E8E1D5] rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-[#2C2523]">
                    {language === 'fil'
                      ? `Piliin ang mga Sheet (1–${effectiveSheetCount})`
                      : `Select Pattern Sheets (1–${effectiveSheetCount})`}
                  </div>
                  <div className="text-[11px] text-[#7A6E65]">
                    {language === 'fil'
                      ? `Ilagay sa Ko-fi message ang [SHEETS:${selectedSheets.join(',') || '2'}] para awtomatikong ma-unlock ang napili.`
                      : `Include [SHEETS:${selectedSheets.join(',') || '2'}] in your Ko-fi message to auto-unlock those exact sheets.`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={selectRemainingSheets}
                  className="text-[11px] font-semibold text-[#8C6B1B] hover:underline cursor-pointer shrink-0"
                >
                  {language === 'fil' ? 'Lahat' : 'Select All'}
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {Array.from({ length: effectiveSheetCount }, (_, idx) => idx + 1).map((sheetNum) => {
                  const alreadyUnlocked = unlockedSet.has(sheetNum);
                  const isSelected = selectedSheets.includes(sheetNum);

                  return (
                    <button
                      key={sheetNum}
                      type="button"
                      disabled={alreadyUnlocked}
                      onClick={() => toggleSheetSelection(sheetNum)}
                      className={`px-2.5 py-2 rounded-lg border text-xs font-medium flex items-center justify-between transition-all ${
                        alreadyUnlocked
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800 cursor-default'
                          : isSelected
                          ? 'bg-[#2C2523] border-[#2C2523] text-white cursor-pointer shadow-xs'
                          : 'bg-[#FAF7F2] border-[#D7CBB9] text-[#2C2523] hover:border-[#B88E3C] cursor-pointer'
                      }`}
                    >
                      <span className="font-serif font-bold">Sheet {sheetNum}</span>
                      {alreadyUnlocked ? (
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                      ) : isSelected ? (
                        <Check className="w-3.5 h-3.5 text-[#E6C687]" />
                      ) : (
                        <span className="font-mono text-[10px] text-[#7A6E65]">
                          {formatUsd(PER_SHEET_PRICE_USD, true)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[#F0ECE1] text-xs">
                <span className="text-[#5F554F]">
                  {selectedSheets.length} sheet(s) selected
                </span>
                <span className="font-mono font-bold text-sm text-[#2C2523]">
                  Total: {formatUsd(amountDueUsd, true)} USD
                </span>
              </div>
            </div>
          )}

          {/* Step 1: Pay on Ko-fi */}
          <div className="bg-[#F3EFE7] border border-[#E0D7C9] rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#5F554F]">
                {language === 'fil' ? 'Hakbang 1 · Magbayad sa Ko-fi (USD):' : 'Step 1 · Pay via Ko-fi (USD):'}
              </span>
              <span className="text-xs font-bold text-[#2C2523] bg-white px-2.5 py-0.5 rounded border border-[#E0D7C9]">
                ko-fi.com/{KOFI_HANDLE}
              </span>
            </div>

            <div className="bg-white p-3.5 rounded-lg border border-[#E0D7C9] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <div className="text-[11px] text-[#7A6E65]">
                  {language === 'fil' ? 'Halagang babayaran sa Ko-fi:' : 'Amount to send on Ko-fi:'}
                </div>
                <div className="font-mono text-base font-bold text-[#2C2523]">
                  {formatUsd(amountDueUsd, true)} USD
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyHandle}
                  className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#2C2523] bg-[#FAF7F2] hover:bg-[#EAE2D5] border border-[#D7CBB9] rounded transition-colors cursor-pointer"
                >
                  {copiedHandle ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy URL</span>
                    </>
                  )}
                </button>

                <a
                  href={kofiCheckoutHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    if (lookupInput.trim()) {
                      setIsWaitingForKofi(true);
                    }
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-[#FF5E5B] hover:bg-[#E54D4A] rounded shadow-xs transition-colors"
                >
                  <span>{language === 'fil' ? 'Magbayad sa Ko-fi' : 'Pay on Ko-fi'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>

          {/* Step 2: Request & Auto-Fill Code from Ko-fi Webhook */}
          <div className="bg-white border border-[#E8E1D5] rounded-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#2C2523]">
                <Mail className="w-3.5 h-3.5 text-[#B88E3C]" />
                <span>
                  {language === 'fil'
                    ? 'Hakbang 2 · Mag-request & Auto-Fill ng Ko-fi Code'
                    : 'Step 2 · Request & Auto-Fill Ko-fi Code'}
                </span>
              </div>
              {isWaitingForKofi && (
                <span className="text-[10px] font-mono text-amber-700 animate-pulse">
                  Checking Ko-fi...
                </span>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                placeholder={
                  language === 'fil'
                    ? 'Transaction ID o Email sa Ko-fi'
                    : 'Ko-fi Transaction ID or Email'
                }
                value={lookupInput}
                onChange={(e) => setLookupInput(e.target.value)}
                className="flex-1 px-3 py-2 text-xs bg-[#FAF7F2] border border-[#D7CBB9] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#B88E3C]"
              />
              {lookupInput.includes('@') && (
                <input
                  type="text"
                  placeholder={
                    language === 'fil'
                      ? 'Pangalan sa Ko-fi'
                      : 'Ko-fi Display Name'
                  }
                  value={supporterName}
                  onChange={(e) => setSupporterName(e.target.value)}
                  className="sm:w-40 px-3 py-2 text-xs bg-[#FAF7F2] border border-[#D7CBB9] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#B88E3C]"
                />
              )}
              <button
                type="button"
                disabled={isRequestingCode}
                onClick={() => void handleRequestCode(false)}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold text-[#2C2523] bg-[#F3EFE7] hover:bg-[#EAE2D5] border border-[#C8B9A3] transition-colors flex items-center justify-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#8C6B1B] ${isRequestingCode ? 'animate-spin' : ''}`} />
                <span>
                  {isRequestingCode
                    ? language === 'fil'
                      ? 'Kinukuha...'
                      : 'Requesting...'
                    : language === 'fil'
                    ? 'Request & Auto-Fill'
                    : 'Request & Auto-Fill'}
                </span>
              </button>
            </div>

            {autoFilledNotice && (
              <div className="flex items-center gap-1.5 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 font-medium">
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>{autoFilledNotice}</span>
              </div>
            )}
          </div>

          {/* Step 3: Verify Auto-Filled Unlock Code */}
          <form onSubmit={handleVerify} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-[#2C2523] mb-1">
                {language === 'fil'
                  ? 'Auto-Generated Ko-fi Unlock Code:'
                  : 'Auto-Generated Ko-fi Unlock Code:'}
              </label>
              <input
                type="text"
                placeholder="KOFI-XXXX-XXXX-XXXX"
                value={refNumber}
                onChange={(e) => setRefNumber(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-white border border-[#D7CBB9] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#B88E3C] focus:border-transparent font-mono"
              />
              {error && (
                <div className="flex items-center gap-1.5 mt-1.5 text-xs text-red-600">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={verifying}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#2C2523] hover:bg-[#433936] active:scale-[0.99] rounded-lg shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70"
            >
              <ShieldCheck className="w-4 h-4 text-[#E6C687]" />
              <span>
                {verifying
                  ? language === 'fil'
                    ? 'Bine-verify sa Ko-fi server...'
                    : 'Verifying with Ko-fi server...'
                  : language === 'fil'
                  ? 'I-verify at I-unlock Ngayon'
                  : 'Verify Code & Unlock'}
              </span>
            </button>
          </form>

          {/* Creator Webhook Setup Drawer */}
          <div className="border-t border-[#E8E1D5] pt-3">
            <button
              type="button"
              onClick={() => setShowWebhookSetup((v) => !v)}
              className="w-full flex items-center justify-between text-[11px] font-semibold text-[#7A6E65] hover:text-[#2C2523] cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <Webhook className="w-3.5 h-3.5 text-[#B88E3C]" />
                <span>
                  {language === 'fil'
                    ? 'Creator Setup: Ko-fi Webhook Endpoint'
                    : 'Creator Setup: Ko-fi Webhook Endpoint'}
                </span>
              </span>
              {showWebhookSetup ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>

            {showWebhookSetup && (
              <div className="mt-2.5 p-3 rounded-lg bg-[#F3EFE7] border border-[#E0D7C9] space-y-2 text-[11px] text-[#5F554F]">
                <p>
                  {language === 'fil'
                    ? 'Ilagay ang URL na ito sa Ko-fi Dashboard → Settings → Webhooks at ilagay ang Verification Token sa KOFI_VERIFICATION_TOKEN:'
                    : 'Paste this URL in Ko-fi Dashboard → API / Webhooks and save your Ko-fi Verification Token as KOFI_VERIFICATION_TOKEN in Secrets:'}
                </p>
                <div className="flex items-center gap-2 bg-white px-2.5 py-1.5 rounded border border-[#D7CBB9]">
                  <code className="flex-1 font-mono text-[10px] text-[#2C2523] truncate">
                    {webhookUrl}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyWebhookUrl}
                    className="text-[10px] font-semibold text-[#8C6B1B] hover:underline shrink-0 cursor-pointer"
                  >
                    {copiedWebhook ? 'Copied!' : 'Copy'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
