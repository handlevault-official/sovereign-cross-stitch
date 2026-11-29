import React, { useCallback, useEffect, useState } from 'react';
import {
  X,
  KeyRound,
  ShieldCheck,
  Check,
  Copy,
  Link2,
  PlusCircle,
  LogOut,
  RefreshCw,
  AlertCircle,
  Lock,
} from 'lucide-react';
import { apiUrl } from '../utils/api';
import {
  BUNDLE_PRICE_USD,
  PER_SHEET_PRICE_USD,
  STANDARD_BOOKLET_SHEETS,
  formatUsd,
} from '../utils/pricing';

interface CreatorPanelModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: 'en' | 'fil';
}

interface CreatorOrderItem {
  unlockCode: string;
  kofiTransactionId: string;
  email: string;
  fromName: string;
  amountUsd: number;
  unlockAll: boolean;
  sheets: number[];
  source: 'kofi-webhook' | 'creator-manual';
  createdAt: string;
}

export const CreatorPanelModal: React.FC<CreatorPanelModalProps> = ({
  isOpen,
  onClose,
  language,
}) => {
  // Session token lives strictly in React memory (never persisted to localStorage)
  const [bearerToken, setBearerToken] = useState<string>('');
  const [requiresInitialSetup, setRequiresInitialSetup] = useState<boolean>(false);
  const [passcodeInput, setPasscodeInput] = useState<string>('');
  const [confirmPasscodeInput, setConfirmPasscodeInput] = useState<string>('');
  const [authError, setAuthError] = useState<string>('');
  const [isAuthenticating, setIsAuthenticating] = useState<boolean>(false);

  // Orders & manual code issuance state
  const [orders, setOrders] = useState<CreatorOrderItem[]>([]);
  const [isLoadingOrders, setIsLoadingOrders] = useState<boolean>(false);
  const [buyerName, setBuyerName] = useState<string>('');
  const [buyerEmail, setBuyerEmail] = useState<string>('');
  const [txReference, setTxReference] = useState<string>('');
  const [issueAll, setIssueAll] = useState<boolean>(true);
  const [selectedSheets, setSelectedSheets] = useState<number[]>([1]);
  const [isIssuing, setIsIssuing] = useState<boolean>(false);
  const [issueError, setIssueError] = useState<string>('');
  const [newlyIssued, setNewlyIssued] = useState<CreatorOrderItem | null>(null);
  const [copiedId, setCopiedId] = useState<string>('');

  const fetchOrders = useCallback(async (token: string) => {
    setIsLoadingOrders(true);
    try {
      const res = await fetch(apiUrl('/api/creator/orders'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        setBearerToken('');
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data?.orders)) {
        setOrders(data.orders);
      }
    } catch {
      // Ignore transient errors
    } finally {
      setIsLoadingOrders(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setAuthError('');
    setIssueError('');

    fetch(apiUrl('/api/creator/status'))
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data.requiresInitialSetup === 'boolean') {
          setRequiresInitialSetup(data.requiresInitialSetup);
        }
      })
      .catch(() => {});

    if (bearerToken) {
      void fetchOrders(bearerToken);
    }
  }, [isOpen, bearerToken, fetchOrders]);

  if (!isOpen) return null;

  const handleSetupOrLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');

    if (!passcodeInput.trim()) {
      setAuthError(language === 'fil' ? 'Ilagay ang creator passcode.' : 'Enter your creator passcode.');
      return;
    }

    if (requiresInitialSetup && passcodeInput.trim() !== confirmPasscodeInput.trim()) {
      setAuthError(
        language === 'fil' ? 'Hindi tugma ang dalawang passcode.' : 'Passcodes do not match.'
      );
      return;
    }

    setIsAuthenticating(true);
    try {
      const endpoint = requiresInitialSetup ? '/api/creator/setup' : '/api/creator/login';
      const res = await fetch(apiUrl(endpoint), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcodeInput.trim() }),
      });

      const data = await res.json();
      if (!res.ok || !data?.token) {
        setAuthError(data?.error || 'Authentication failed.');
        return;
      }

      setBearerToken(data.token);
      setRequiresInitialSetup(false);
      setPasscodeInput('');
      setConfirmPasscodeInput('');
      await fetchOrders(data.token);
    } catch {
      setAuthError('Could not connect to server.');
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleLogout = async () => {
    if (bearerToken) {
      fetch(apiUrl('/api/creator/logout'), {
        method: 'POST',
        headers: { Authorization: `Bearer ${bearerToken}` },
      }).catch(() => {});
    }
    setBearerToken('');
    setOrders([]);
    setNewlyIssued(null);
  };

  const toggleSheet = (num: number) => {
    setSelectedSheets((prev) =>
      prev.includes(num) ? prev.filter((s) => s !== num) : [...prev, num].sort((a, b) => a - b)
    );
  };

  const handleIssueCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bearerToken) return;
    setIssueError('');

    if (!issueAll && selectedSheets.length === 0) {
      setIssueError(
        language === 'fil'
          ? 'Pumili ng kahit isang sheet o piliin ang Unlock All.'
          : 'Select at least one sheet or choose Unlock All.'
      );
      return;
    }

    setIsIssuing(true);
    try {
      const res = await fetch(apiUrl('/api/creator/issue-code'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify({
          fromName: buyerName.trim() || 'Ko-fi Buyer',
          email: buyerEmail.trim(),
          transactionId: txReference.trim(),
          unlockAll: issueAll,
          sheets: selectedSheets,
        }),
      });

      if (res.status === 401) {
        setBearerToken('');
        return;
      }

      const data = await res.json();
      if (!res.ok || !data?.order) {
        setIssueError(data?.error || 'Could not generate unlock code.');
        return;
      }

      setNewlyIssued(data.order);
      setBuyerName('');
      setBuyerEmail('');
      setTxReference('');
      setOrders((prev) => [data.order, ...prev]);
    } catch {
      setIssueError('Server error while creating unlock code.');
    } finally {
      setIsIssuing(false);
    }
  };

  const copyText = (id: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedId(id);
    setTimeout(() => setCopiedId(''), 2000);
  };

  const buildMagicUnlockLink = (code: string) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return `${origin}/?kofi_code=${encodeURIComponent(code)}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-[#FAF7F2] rounded-xl border border-[#E8E1D5] shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="bg-[#2C2523] text-white p-5 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2 text-[#E6C687] text-xs font-semibold uppercase tracking-wider">
              <KeyRound className="w-4 h-4" />
              <span>Creator Orders & Unlock Code Generator</span>
            </div>
            <h3 className="font-serif text-xl font-bold mt-0.5">
              {language === 'fil'
                ? 'Mag-fill & Gumawa ng Unlock Code para sa Buyer'
                : 'Issue Buyer Unlock Codes & Track Ko-fi Orders'}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            {bearerToken && (
              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center gap-1 px-2.5 py-1 rounded text-xs bg-white/10 hover:bg-white/20 text-[#FAF7F2] cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1 text-[#C5BCB6] hover:text-white cursor-pointer"
              aria-label="Close Creator Portal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 max-h-[80vh] overflow-y-auto space-y-5">
          {!bearerToken ? (
            <form onSubmit={handleSetupOrLogin} className="bg-white border border-[#E8E1D5] rounded-xl p-5 space-y-4 max-w-md mx-auto">
              <div className="flex items-center gap-2 text-sm font-bold text-[#2C2523]">
                <Lock className="w-4 h-4 text-[#B88E3C]" />
                <span>
                  {requiresInitialSetup
                    ? language === 'fil'
                      ? 'Unang Setup: Gumawa ng Creator Passcode'
                      : 'First-Run Setup: Create Creator Passcode'
                    : language === 'fil'
                    ? 'Mag-login bilang Creator'
                    : 'Creator Portal Sign In'}
                </span>
              </div>
              <p className="text-xs text-[#7A6E65]">
                {requiresInitialSetup
                  ? language === 'fil'
                    ? 'Wala pang naka-set na ADMIN_PASSCODE. Pumili ng passcode (min. 6 characters) para ikaw lang ang makakagawa ng buyer codes.'
                    : 'No ADMIN_PASSCODE secret is set yet. Choose your creator passcode (min. 6 chars) to protect code generation.'
                  : language === 'fil'
                  ? 'Ilagay ang iyong creator passcode para makagawa ng unlock codes at makita ang Ko-fi orders.'
                  : 'Enter your creator passcode to issue buyer codes and view confirmed Ko-fi orders.'}
              </p>

              <div className="space-y-3">
                <input
                  type="password"
                  placeholder={language === 'fil' ? 'Creator Passcode' : 'Creator Passcode'}
                  value={passcodeInput}
                  onChange={(e) => setPasscodeInput(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-[#FAF7F2] border border-[#D7CBB9] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#B88E3C]"
                />
                {requiresInitialSetup && (
                  <input
                    type="password"
                    placeholder={
                      language === 'fil' ? 'Ulitin ang Passcode' : 'Confirm Passcode'
                    }
                    value={confirmPasscodeInput}
                    onChange={(e) => setConfirmPasscodeInput(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm bg-[#FAF7F2] border border-[#D7CBB9] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#B88E3C]"
                  />
                )}
              </div>

              {authError && (
                <div className="flex items-center gap-1.5 text-xs text-red-600">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isAuthenticating}
                className="w-full py-2.5 px-4 rounded-lg bg-[#2C2523] hover:bg-[#433936] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {isAuthenticating
                  ? 'Processing...'
                  : requiresInitialSetup
                  ? language === 'fil'
                    ? 'I-save at Buksan ang Creator Portal'
                    : 'Claim Passcode & Open Portal'
                  : language === 'fil'
                  ? 'Buksan ang Creator Portal'
                  : 'Unlock Creator Portal'}
              </button>
            </form>
          ) : (
            <>
              {/* Quick Buyer Code Generator Form */}
              <form
                onSubmit={handleIssueCode}
                className="bg-white border border-[#E8E1D5] rounded-xl p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h4 className="font-serif font-bold text-base text-[#2C2523] flex items-center gap-1.5">
                    <PlusCircle className="w-4 h-4 text-[#B88E3C]" />
                    <span>
                      {language === 'fil'
                        ? 'I-fill Kapag May Bumili (Generate Buyer Unlock Code)'
                        : 'Fill Buyer Purchase & Generate Unlock Code'}
                    </span>
                  </h4>
                  <span className="font-mono text-xs font-bold text-[#8C6B1B]">
                    {issueAll
                      ? `${formatUsd(BUNDLE_PRICE_USD, true)} USD (All 9)`
                      : `${formatUsd(selectedSheets.length * PER_SHEET_PRICE_USD, true)} USD`}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    placeholder={language === 'fil' ? 'Pangalan ng Buyer' : 'Buyer Name'}
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    className="px-3 py-2 text-xs bg-[#FAF7F2] border border-[#D7CBB9] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#B88E3C]"
                  />
                  <input
                    type="email"
                    placeholder={language === 'fil' ? 'Email ng Buyer (optional)' : 'Buyer Email (optional)'}
                    value={buyerEmail}
                    onChange={(e) => setBuyerEmail(e.target.value)}
                    className="px-3 py-2 text-xs bg-[#FAF7F2] border border-[#D7CBB9] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#B88E3C]"
                  />
                  <input
                    type="text"
                    placeholder="Ko-fi Ref # (optional)"
                    value={txReference}
                    onChange={(e) => setTxReference(e.target.value)}
                    className="px-3 py-2 text-xs bg-[#FAF7F2] border border-[#D7CBB9] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#B88E3C] font-mono"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setIssueAll(true)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        issueAll
                          ? 'bg-[#2C2523] text-white border-[#2C2523]'
                          : 'bg-[#FAF7F2] text-[#5F554F] border-[#D7CBB9]'
                      }`}
                    >
                      Unlock All 9 Sheets ({formatUsd(BUNDLE_PRICE_USD, true)})
                    </button>
                    <button
                      type="button"
                      onClick={() => setIssueAll(false)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        !issueAll
                          ? 'bg-[#2C2523] text-white border-[#2C2523]'
                          : 'bg-[#FAF7F2] text-[#5F554F] border-[#D7CBB9]'
                      }`}
                    >
                      Specific Sheets ({formatUsd(PER_SHEET_PRICE_USD, true)}/sh)
                    </button>
                  </div>

                  {!issueAll && (
                    <div className="grid grid-cols-3 sm:grid-cols-9 gap-1.5 pt-1">
                      {Array.from({ length: STANDARD_BOOKLET_SHEETS }, (_, i) => i + 1).map((num) => {
                        const active = selectedSheets.includes(num);
                        return (
                          <button
                            key={num}
                            type="button"
                            onClick={() => toggleSheet(num)}
                            className={`py-1.5 rounded border text-xs font-mono font-bold cursor-pointer ${
                              active
                                ? 'bg-[#B88E3C] text-white border-[#B88E3C]'
                                : 'bg-[#FAF7F2] text-[#5F554F] border-[#D7CBB9]'
                            }`}
                          >
                            S{num}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {issueError && (
                  <div className="text-xs text-red-600 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>{issueError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isIssuing}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#2C2523] hover:bg-[#433936] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <ShieldCheck className="w-4 h-4 text-[#E6C687]" />
                  <span>
                    {isIssuing
                      ? 'Generating...'
                      : language === 'fil'
                      ? 'Gumawa ng Unlock Code & Auto-Link'
                      : 'Generate Unlock Code & Auto-Unlock Link'}
                  </span>
                </button>
              </form>

              {/* Newly Generated Code Banner */}
              {newlyIssued && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-900">
                      ✓ Handa na ang Code para kay {newlyIssued.fromName}!
                    </span>
                    <span className="font-mono text-xs font-bold text-emerald-800">
                      {newlyIssued.unlockAll
                        ? 'All Sheets'
                        : `Sheets ${newlyIssued.sheets.join(', ')}`}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="px-3 py-1.5 rounded bg-white border border-emerald-300 font-mono text-sm font-bold text-[#2C2523]">
                      {newlyIssued.unlockCode}
                    </code>
                    <button
                      type="button"
                      onClick={() => copyText('new-code', newlyIssued.unlockCode)}
                      className="px-2.5 py-1.5 rounded bg-white border border-emerald-300 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 flex items-center gap-1 cursor-pointer"
                    >
                      {copiedId === 'new-code' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>Copy Code</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => copyText('new-link', buildMagicUnlockLink(newlyIssued.unlockCode))}
                      className="px-2.5 py-1.5 rounded bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 flex items-center gap-1 cursor-pointer"
                    >
                      {copiedId === 'new-link' ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                      <span>Copy Auto-Unlock Link</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Recent Orders & Issued Codes List */}
              <div className="bg-white border border-[#E8E1D5] rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-serif font-bold text-sm text-[#2C2523]">
                    {language === 'fil'
                      ? `Mga Bayad at Ginawang Code (${orders.length})`
                      : `Confirmed Orders & Issued Codes (${orders.length})`}
                  </h4>
                  <button
                    type="button"
                    onClick={() => void fetchOrders(bearerToken)}
                    className="text-xs text-[#8C6B1B] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${isLoadingOrders ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                </div>

                {orders.length === 0 ? (
                  <p className="text-xs text-[#7A6E65] py-4 text-center">
                    {language === 'fil'
                      ? 'Wala pang naka-save na orders. Gamitin ang form sa itaas kapag may bumili!'
                      : 'No orders recorded yet. Use the form above or Ko-fi webhook when someone buys.'}
                  </p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {orders.map((order) => (
                      <div
                        key={`${order.kofiTransactionId}-${order.unlockCode}`}
                        className="p-2.5 rounded-lg bg-[#FAF7F2] border border-[#E8E1D5] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-[#2C2523]">
                              {order.unlockCode}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-white border border-[#D7CBB9] text-[10px] font-mono">
                              {order.unlockAll ? 'ALL 9' : `S${order.sheets.join(',')}`}
                            </span>
                            <span className="text-[10px] text-[#7A6E65]">
                              {formatUsd(order.amountUsd, true)}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#7A6E65]">
                            {order.fromName}
                            {order.email ? ` · ${order.email}` : ''} ·{' '}
                            {order.source === 'creator-manual' ? 'Manual' : 'Ko-fi Webhook'}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => copyText(order.unlockCode, order.unlockCode)}
                            className="px-2 py-1 rounded bg-white border border-[#D7CBB9] text-[11px] font-medium hover:bg-[#EFE9DF] cursor-pointer"
                          >
                            {copiedId === order.unlockCode ? 'Copied' : 'Code'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              copyText(`link-${order.unlockCode}`, buildMagicUnlockLink(order.unlockCode))
                            }
                            className="px-2 py-1 rounded bg-white border border-[#D7CBB9] text-[11px] font-medium hover:bg-[#EFE9DF] cursor-pointer"
                          >
                            {copiedId === `link-${order.unlockCode}` ? 'Copied!' : 'Auto-Link'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
