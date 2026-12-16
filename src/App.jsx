import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Star,
  Plus,
  CheckCircle2,
  FileDown,
  Send,
  ArrowLeft,
  ArrowRight,
  Loader2,
  UserPlus,
  Pencil,
  ClipboardList,
  QrCode,
  ScanLine,
  ShieldCheck,
  Download,
  UserCheck,
  AlertCircle,
  Lock,
  Search,
  X,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import { QRCodeCanvas } from 'qrcode.react';
import { Html5Qrcode } from 'html5-qrcode';
import { supabase } from './lib/supabase';
import { CATEGORIES, COURSES, STUDENTS } from './data/studentsData';

const STORAGE_KEY = 'designnxt_2026_session_v2';
const VOLUNTEER_PIN = '2026';

const INITIAL_CLIENT = {
  clientName: '',
  companyStudio: '',
  emailId: '',
  whatsappNo: '',
};

const INITIAL_FEEDBACK = {
  category: '',
  course: '',
  studentName: '',
  feedback: '',
  overallRating: 0,
  callForInterview: 'Yes',
};

const INITIAL_REG = {
  recruiterName: '',
  companyStudio: '',
  emailId: '',
  phoneNo: '',
};

function generateBadgeCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 5; i++) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `DNXT26-${suffix}`;
}

/* Geometric dark-navy facets matching the DesignNXT 2026 poster background */
function PosterGeometricBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden z-0 bg-[#0038A8]"
    >
      <svg
        className="w-full h-full"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <polygon points="820,0 1440,0 1440,560 980,560 720,300" fill="#002266" opacity="0.72" />
        <polygon points="0,420 560,420 820,680 820,900 0,900" fill="#00287A" opacity="0.65" />
        <line x1="720" y1="300" x2="1440" y2="300" stroke="#F37021" strokeWidth="1.5" opacity="0.35" />
        <line x1="0" y1="420" x2="560" y2="420" stroke="#FFFFFF" strokeWidth="1" opacity="0.15" />
      </svg>
    </div>
  );
}

function BrandHeader({ activeStage, onSwitchStage }) {
  const [imgError, setImgError] = useState(false);

  return (
    <header className="flex flex-col items-center justify-center pt-7 pb-6 relative z-10 space-y-4">
      {!imgError ? (
        <img
          src="/designnxt-logo.png"
          alt="DesignNXT 2026"
          onError={() => setImgError(true)}
          className="h-16 sm:h-20 w-auto object-contain"
        />
      ) : (
        <div className="px-7 py-4 rounded-xl border-2 border-white/85 bg-[#002266]/85 backdrop-blur-xs text-center shadow-md">
          <div className="flex items-baseline justify-center gap-2">
            <span className="text-2xl sm:text-3xl font-extrabold tracking-widest uppercase text-white">
              DESIGN<span className="text-[#F37021]">NXT</span>
            </span>
            <span className="text-xs sm:text-sm font-bold tracking-wider bg-[#F37021] text-white px-2 py-0.5 rounded">
              2026
            </span>
          </div>
          <p className="text-[11px] font-medium tracking-[0.22em] uppercase text-white/80 mt-1">
            École Intuit Lab
          </p>
        </div>
      )}

      {/* Two-Stage Recruiter Stepper (hidden when volunteer is on #gate) */}
      {activeStage !== 'gate' && (
        <nav className="inline-flex items-center gap-1.5 bg-[#001B52]/95 border border-white/25 p-1.5 rounded-xl shadow-md">
          <button
            type="button"
            onClick={() => onSwitchStage('register', '')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold tracking-wide transition-colors cursor-pointer ${
              activeStage === 'register'
                ? 'bg-[#F37021] text-white'
                : 'text-white/80 hover:text-white hover:bg-white/10'
            }`}
          >
            Stage 01 • Entry Pass
          </button>

          <button
            type="button"
            onClick={() => onSwitchStage('feedback', '#feedback')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold tracking-wide transition-colors cursor-pointer ${
              activeStage === 'feedback'
                ? 'bg-[#F37021] text-white'
                : 'text-white/80 hover:text-white hover:bg-white/10'
            }`}
          >
            Stage 02 • Student Feedback
          </button>
        </nav>
      )}
    </header>
  );
}

/* ============================================================================
   STAGE 01: INDUSTRY PARTNER REGISTRATION & LIVE-VERIFIED QR GATE PASS
   ============================================================================ */
function StageOneRegistrationView({
  issuedBadge,
  onBadgeIssued,
  onResetBadge,
  onProceedToFeedback,
}) {
  const [regForm, setRegForm] = useState(INITIAL_REG);
  const [isRegistering, setIsRegistering] = useState(false);
  const [regError, setRegError] = useState('');
  const [verificationInfo, setVerificationInfo] = useState(() =>
    issuedBadge?.checked_in
      ? {
          verified: true,
          checkedInAt: issuedBadge.checked_in_at || null,
          verifiedBy: issuedBadge.verified_by || 'Gate Volunteer',
        }
      : { verified: false, checkedInAt: null, verifiedBy: '' }
  );
  const qrCanvasWrapperRef = useRef(null);

  // Listen live (Supabase Realtime + 4s polling fallback) for volunteer gate approval
  useEffect(() => {
    if (!issuedBadge?.badge_code) {
      setVerificationInfo({ verified: false, checkedInAt: null, verifiedBy: '' });
      return;
    }

    let isMounted = true;

    const applyVerifiedRow = (row) => {
      if (!isMounted || !row?.checked_in) return;
      setVerificationInfo({
        verified: true,
        checkedInAt: row.checked_in_at || new Date().toISOString(),
        verifiedBy: row.verified_by || 'Gate Volunteer',
      });
      onBadgeIssued({
        ...issuedBadge,
        checked_in: true,
        checked_in_at: row.checked_in_at,
        verified_by: row.verified_by,
      });
    };

    const checkVerificationStatus = async () => {
      const { data } = await supabase
        .from('recruiter_registrations')
        .select('checked_in, checked_in_at, verified_by')
        .eq('badge_code', issuedBadge.badge_code)
        .maybeSingle();

      if (data?.checked_in) {
        applyVerifiedRow(data);
      }
    };

    // Immediate check + 4-second polling fallback for mobile browsers
    checkVerificationStatus();
    const pollInterval = setInterval(checkVerificationStatus, 4000);

    // Instant push update via Supabase Realtime
    const channel = supabase
      .channel(`badge-verify-${issuedBadge.badge_code}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'recruiter_registrations',
          filter: `badge_code=eq.${issuedBadge.badge_code}`,
        },
        (payload) => {
          if (payload.new?.checked_in) {
            applyVerifiedRow(payload.new);
          }
        }
      )
      .subscribe();

    return () => {
      isMounted = false;
      clearInterval(pollInterval);
      supabase.removeChannel(channel);
    };
  }, [issuedBadge?.badge_code]);

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setRegError('');
    setIsRegistering(true);

    try {
      const badgeCode = generateBadgeCode();
      const cleanRecord = {
        badge_code: badgeCode,
        recruiter_name: regForm.recruiterName.trim(),
        company_studio: regForm.companyStudio.trim(),
        email_id: regForm.emailId.trim(),
        phone_no: regForm.phoneNo.trim(),
      };

      const { error: dbError } = await supabase
        .from('recruiter_registrations')
        .insert([cleanRecord]);

      if (dbError) throw dbError;

      setVerificationInfo({ verified: false, checkedInAt: null, verifiedBy: '' });
      onBadgeIssued(cleanRecord);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      console.error(err);
      setRegError(err.message || 'Registration failed. Please check your connection and try again.');
    } finally {
      setIsRegistering(false);
    }
  };

  const handleDownloadBadgePng = () => {
    const qrCanvas = qrCanvasWrapperRef.current?.querySelector('canvas');
    if (!qrCanvas || !issuedBadge) return;

    const card = document.createElement('canvas');
    card.width = 640;
    card.height = 860;
    const ctx = card.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, card.width, card.height);
    ctx.strokeStyle = '#F37021';
    ctx.lineWidth = 12;
    ctx.strokeRect(6, 6, card.width - 12, card.height - 12);

    ctx.fillStyle = '#002266';
    ctx.fillRect(12, 12, card.width - 24, 175);
    ctx.fillStyle = '#F37021';
    ctx.fillRect(12, 184, card.width - 24, 6);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 38px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DESIGNNXT 2026', card.width / 2, 92);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 18px sans-serif';
    ctx.fillText('ÉCOLE INTUIT LAB • INDUSTRY PARTNER PASS', card.width / 2, 136);

    ctx.fillStyle = '#0038A8';
    ctx.font = 'bold 36px sans-serif';
    ctx.fillText(issuedBadge.recruiter_name, card.width / 2, 265);

    ctx.fillStyle = '#F37021';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(issuedBadge.company_studio, card.width / 2, 310);

    const qrSize = 310;
    const qrX = (card.width - qrSize) / 2;
    const qrY = 355;
    ctx.strokeStyle = '#0038A8';
    ctx.lineWidth = 4;
    ctx.strokeRect(qrX - 16, qrY - 16, qrSize + 32, qrSize + 32);
    ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);

    ctx.fillStyle = '#0038A8';
    ctx.fillRect(170, 715, 300, 52);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px monospace';
    ctx.fillText(issuedBadge.badge_code, card.width / 2, 750);

    ctx.fillStyle = '#64748b';
    ctx.font = '16px sans-serif';
    ctx.fillText('Present this QR pass to the volunteer at the entry gate', card.width / 2, 810);

    const link = document.createElement('a');
    link.download = `DesignNXT_2026_Pass_${issuedBadge.badge_code}.png`;
    link.href = card.toDataURL('image/png');
    link.click();
  };

  const darkInputClass =
    'w-full rounded-xl border-2 border-white/25 bg-[#0038A8]/65 text-white placeholder-white/50 px-3.5 py-2.5 text-sm focus:border-[#F37021] focus:outline-none transition-colors';

  if (issuedBadge) {
    const isVerified = verificationInfo.verified;

    return (
      <div
        className={`rounded-2xl overflow-hidden bg-white border-2 ${
          isVerified ? 'border-emerald-600' : 'border-[#F37021]'
        } text-[#0b1938] shadow-xl text-center transition-colors`}
      >
        <div className="bg-[#002266] text-white py-7 px-6 border-b-2 border-[#F37021]">
          <div
            className={`inline-flex items-center gap-2 px-3 py-1 rounded-full ${
              isVerified ? 'bg-emerald-600' : 'bg-[#F37021]'
            } text-white text-xs font-bold uppercase tracking-wider mb-3`}
          >
            <CheckCircle2 className="w-4 h-4" />
            {isVerified ? 'Entry Approved • Welcome Inside' : 'Stage 01 Complete • Pass Ready'}
          </div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-white">
            Your Digital Gate Pass
          </h1>
          <p className="text-xs text-white/80 mt-1.5 max-w-md mx-auto">
            {isVerified ? (
              <>
                Your pass has been verified at the gate. Tap{' '}
                <strong>Stage 02: Student Feedback</strong> below while exploring portfolios.
              </>
            ) : (
              <>
                Show this QR code to a volunteer at the entrance for approval. Once inside, tap{' '}
                <strong>Stage 02: Student Feedback</strong> below.
              </>
            )}
          </p>
        </div>

        <div className="p-7 sm:p-9 space-y-6 bg-white">
          <div>
            <h2 className="font-editorial text-2xl font-bold text-[#0038A8]">
              {issuedBadge.recruiter_name}
            </h2>
            <p className="text-sm font-bold text-[#F37021] mt-0.5">
              {issuedBadge.company_studio}
            </p>
          </div>

          {isVerified ? (
            /* Replaces QR Code with "Status: Verified" once volunteer approves entry */
            <div className="max-w-xs mx-auto p-6 rounded-2xl border-2 border-emerald-600 bg-emerald-50 space-y-3 shadow-xs">
              <div className="w-16 h-16 mx-auto rounded-full bg-emerald-600 text-white flex items-center justify-center">
                <ShieldCheck className="w-9 h-9" />
              </div>

              <div className="space-y-1">
                <p className="text-xl font-extrabold tracking-wide text-emerald-900">
                  Status: Verified
                </p>
                {verificationInfo.checkedInAt && (
                  <p className="text-xs font-medium text-emerald-800">
                    Approved at{' '}
                    {new Date(verificationInfo.checkedInAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                )}
              </div>

              <span className="inline-block px-4 py-1 rounded-lg bg-emerald-700 text-white font-mono text-xs font-bold tracking-widest">
                {issuedBadge.badge_code}
              </span>
            </div>
          ) : (
            /* Scannable QR Code Frame (before gate verification) */
            <div
              ref={qrCanvasWrapperRef}
              className="inline-flex flex-col items-center p-5 rounded-2xl border-2 border-[#0038A8] bg-white shadow-xs"
            >
              <QRCodeCanvas
                value={issuedBadge.badge_code}
                size={210}
                bgColor="#ffffff"
                fgColor="#002266"
                level="H"
              />
              <span className="mt-3 px-4 py-1 rounded-lg bg-[#0038A8] text-white font-mono text-sm font-bold tracking-widest">
                {issuedBadge.badge_code}
              </span>
              <span className="mt-2 text-[11px] font-semibold text-slate-500">
                Status: Awaiting Gate Scan...
              </span>
            </div>
          )}

          <div className="flex flex-col items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onProceedToFeedback}
              className="w-full sm:w-80 inline-flex items-center justify-center gap-2 rounded-xl border-2 border-[#F37021] bg-[#F37021] hover:bg-[#d95d14] px-5 py-3.5 text-xs font-bold tracking-widest uppercase text-white transition-colors cursor-pointer"
            >
              Stage 02: Student Feedback
              <ArrowRight className="w-4 h-4" />
            </button>

            {!isVerified && (
              <button
                type="button"
                onClick={handleDownloadBadgePng}
                className="w-full sm:w-80 inline-flex items-center justify-center gap-2 rounded-xl border-2 border-[#0038A8] bg-white hover:bg-[#0038A8] text-[#0038A8] hover:text-white px-5 py-2.5 text-xs font-bold tracking-widest uppercase transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Save Pass Image (PNG)
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onResetBadge();
                setVerificationInfo({ verified: false, checkedInAt: null, verifiedBy: '' });
                setRegForm(INITIAL_REG);
              }}
              className="text-xs font-semibold text-slate-500 hover:text-[#0038A8] underline pt-1 cursor-pointer"
            >
              Register another visitor
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleRegisterSubmit}
      className="rounded-2xl overflow-hidden bg-white border-2 border-[#F37021] text-[#0b1938] shadow-xl"
    >
      {/* Top Deep Blue Header Block */}
      <div className="p-6 sm:p-8 bg-[#002266] text-white border-b-2 border-[#F37021] space-y-5">
        <div className="border-b-2 border-[#F37021] pb-4 flex items-center justify-between gap-3">
          <div>
            <span className="inline-block text-[10px] font-bold uppercase tracking-widest px-2.5 py-0.5 rounded bg-[#F37021] text-white mb-1.5">
              Stage 01 • Visitor Entry
            </span>
            <h1 className="font-editorial text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Industry Partner Registration
            </h1>
            <p className="text-xs mt-1 text-white/75">
              Fill in your details to generate your instant DesignNXT 2026 entry QR badge.
            </p>
          </div>
          <QrCode className="w-9 h-9 text-[#F37021] shrink-0" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider mb-1.5 text-white/90">
              Full Name *
            </label>
            <input
              type="text"
              required
              value={regForm.recruiterName}
              onChange={(e) => setRegForm({ ...regForm, recruiterName: e.target.value })}
              placeholder="Enter your full name"
              className={darkInputClass}
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider mb-1.5 text-white/90">
              Studio / Company *
            </label>
            <input
              type="text"
              required
              value={regForm.companyStudio}
              onChange={(e) => setRegForm({ ...regForm, companyStudio: e.target.value })}
              placeholder="Studio or organization name"
              className={darkInputClass}
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider mb-1.5 text-white/90">
              Email ID *
            </label>
            <input
              type="email"
              required
              value={regForm.emailId}
              onChange={(e) => setRegForm({ ...regForm, emailId: e.target.value })}
              placeholder="name@studio.com"
              className={darkInputClass}
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider mb-1.5 text-white/90">
              Phone Number *
            </label>
            <input
              type="tel"
              required
              value={regForm.phoneNo}
              onChange={(e) => setRegForm({ ...regForm, phoneNo: e.target.value })}
              placeholder="+91 98765 43210"
              className={darkInputClass}
            />
          </div>
        </div>
      </div>

      {/* Bottom Crisp White Submit Section */}
      <div className="p-6 sm:p-8 bg-white space-y-4 text-center">
        {regError && (
          <p className="text-sm font-medium text-[#F37021] bg-[#F37021]/15 border-2 border-[#F37021] rounded-xl px-3.5 py-2.5 text-left">
            {regError}
          </p>
        )}

        <button
          type="submit"
          disabled={isRegistering}
          className="w-full sm:w-72 inline-flex items-center justify-center gap-2 rounded-xl border-2 border-[#F37021] bg-[#F37021] hover:bg-[#d95d14] disabled:opacity-60 px-6 py-3.5 text-xs font-bold tracking-widest uppercase text-white transition-colors cursor-pointer"
        >
          {isRegistering ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Generating Badge...
            </>
          ) : (
            <>
              <QrCode className="w-4 h-4" />
              Generate Entry Badge
            </>
          )}
        </button>
      </div>
    </form>
  );
}

/* ============================================================================
   VOLUNTEER GATE QR SCANNER & EXPLICIT ENTRY APPROVAL (/#gate)
   ============================================================================ */
function GateScannerView() {
  const [unlocked, setUnlocked] = useState(
    () => sessionStorage.getItem('dnxt_gate_unlocked') === 'true'
  );
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [volunteerName, setVolunteerName] = useState(
    () => sessionStorage.getItem('dnxt_volunteer_name') || ''
  );

  const [scanning, setScanning] = useState(false);
  const [manualCode, setManualCode] = useState('');
  // status: 'pending_approval' | 'approved' | 'already' | 'camera_error' | 'invalid'
  const [scanState, setScanState] = useState(null);
  const [isApproving, setIsApproving] = useState(false);

  const [recentCheckIns, setRecentCheckIns] = useState([]);
  const [totalStats, setTotalStats] = useState({ total: 0, checkedIn: 0 });

  const scannerRef = useRef(null);
  const lookupLockRef = useRef(false);

  const fetchStatsAndRecent = async () => {
    const { data, error } = await supabase
      .from('recruiter_registrations')
      .select('*')
      .order('checked_in_at', { ascending: false, nullsFirst: false });

    if (!error && data) {
      const checked = data.filter((r) => r.checked_in);
      setTotalStats({ total: data.length, checkedIn: checked.length });
      setRecentCheckIns(checked.slice(0, 10));
    }
  };

  useEffect(() => {
    if (unlocked) {
      fetchStatsAndRecent();
    }
  }, [unlocked]);

  useEffect(() => {
    return () => {
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, []);

  const handleUnlock = (e) => {
    e.preventDefault();
    if (pinInput.trim() === VOLUNTEER_PIN) {
      sessionStorage.setItem('dnxt_gate_unlocked', 'true');
      sessionStorage.setItem('dnxt_volunteer_name', volunteerName.trim() || 'Gate Volunteer');
      setUnlocked(true);
      setPinError('');
    } else {
      setPinError('Incorrect Gate PIN.');
    }
  };

  const lookupBadgeCode = async (rawCode) => {
    const code = rawCode.trim().toUpperCase();
    if (!code || lookupLockRef.current) return;
    lookupLockRef.current = true;

    try {
      const { data: visitor, error } = await supabase
        .from('recruiter_registrations')
        .select('*')
        .eq('badge_code', code)
        .maybeSingle();

      if (error) throw error;

      if (!visitor) {
        setScanState({
          status: 'invalid',
          message: `No registration found for badge code "${code}".`,
        });
        return;
      }

      if (visitor.checked_in) {
        setScanState({
          status: 'already',
          visitor,
          message: `Entry was already approved at ${new Date(
            visitor.checked_in_at
          ).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`,
        });
        return;
      }

      if (scannerRef.current) {
        await scannerRef.current.stop().catch(() => {});
        scannerRef.current = null;
        setScanning(false);
      }

      setScanState({
        status: 'pending_approval',
        visitor,
        message: 'Confirm details below and tap Approve & Grant Entry.',
      });
    } catch (err) {
      setScanState({
        status: 'invalid',
        message: err.message || 'Lookup failed.',
      });
    } finally {
      setTimeout(() => {
        lookupLockRef.current = false;
      }, 1000);
    }
  };

  const handleApproveEntry = async () => {
    if (!scanState?.visitor) return;
    setIsApproving(true);
    try {
      const nowIso = new Date().toISOString();
      const { data: updated, error } = await supabase
        .from('recruiter_registrations')
        .update({
          checked_in: true,
          checked_in_at: nowIso,
          verified_by: volunteerName.trim() || 'Gate Volunteer',
        })
        .eq('id', scanState.visitor.id)
        .select('*')
        .single();

      if (error) throw error;

      setScanState({
        status: 'approved',
        visitor: updated,
        message: 'Entry approved & visitor pass updated to Status: Verified!',
      });
      setManualCode('');
      fetchStatsAndRecent();
    } catch (err) {
      setScanState({
        status: 'invalid',
        message: err.message || 'Could not approve entry.',
      });
    } finally {
      setIsApproving(false);
    }
  };

  const startCameraScanner = async () => {
    setScanState(null);

    if (!window.isSecureContext && window.location.hostname !== 'localhost') {
      setScanState({
        status: 'camera_error',
        message:
          'Camera access requires HTTPS on mobile browsers. Open your Vercel HTTPS URL or use the manual badge lookup box below.',
      });
      return;
    }

    setScanning(true);

    await new Promise((resolve) => requestAnimationFrame(resolve));

    try {
      const html5Qr = new Html5Qrcode('gate-qr-reader');
      scannerRef.current = html5Qr;

      const qrConfig = { fps: 10, qrbox: { width: 230, height: 230 } };
      const onScanSuccess = (decodedText) => {
        lookupBadgeCode(decodedText);
      };

      try {
        await html5Qr.start(
          { facingMode: 'environment' },
          qrConfig,
          onScanSuccess,
          () => {}
        );
      } catch {
        const cameras = await Html5Qrcode.getCameras();
        if (!cameras || cameras.length === 0) {
          throw new Error('No camera detected on this device.');
        }
        await html5Qr.start(cameras[0].id, qrConfig, onScanSuccess, () => {});
      }
    } catch (err) {
      console.error('Camera start error:', err);
      setScanning(false);
      setScanState({
        status: 'camera_error',
        message:
          err?.message ||
          'Camera permission was denied or blocked. Tap the lock/settings icon in your browser address bar, set Camera to Allow, and reload.',
      });
    }
  };

  const stopCameraScanner = async () => {
    if (scannerRef.current) {
      await scannerRef.current.stop().catch(() => {});
      scannerRef.current = null;
    }
    setScanning(false);
  };

  if (!unlocked) {
    return (
      <form
        onSubmit={handleUnlock}
        className="max-w-md mx-auto rounded-2xl overflow-hidden bg-white border-2 border-[#F37021] shadow-xl"
      >
        <div className="p-6 bg-[#002266] text-white border-b-2 border-[#F37021] text-center">
          <Lock className="w-8 h-8 text-[#F37021] mx-auto mb-2" />
          <h1 className="font-editorial text-2xl font-bold">Volunteer Gate Access</h1>
          <p className="text-xs text-white/75 mt-1">
            Enter the event gate PIN to scan & approve visitor passes.
          </p>
        </div>

        <div className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#0038A8] mb-1">
              Volunteer Name
            </label>
            <input
              type="text"
              value={volunteerName}
              onChange={(e) => setVolunteerName(e.target.value)}
              placeholder="e.g., Main Gate Desk"
              className="w-full rounded-xl border-2 border-[#0038A8]/25 px-3.5 py-2.5 text-sm text-[#0b1938] focus:border-[#F37021] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#0038A8] mb-1">
              Gate PIN *
            </label>
            <input
              type="password"
              required
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="Enter PIN (2026)"
              className="w-full rounded-xl border-2 border-[#0038A8]/25 px-3.5 py-2.5 text-sm text-[#0b1938] focus:border-[#F37021] focus:outline-none"
            />
          </div>

          {pinError && <p className="text-xs font-bold text-[#F37021]">{pinError}</p>}

          <button
            type="submit"
            className="w-full rounded-xl bg-[#F37021] hover:bg-[#d95d14] py-3 text-xs font-bold tracking-widest uppercase text-white transition-colors cursor-pointer"
          >
            Unlock Gate Scanner
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl overflow-hidden bg-white border-2 border-[#F37021] text-[#0b1938] shadow-xl">
        {/* Top Blue Banner with Live Visitor Counter */}
        <div className="p-6 bg-[#002266] text-white border-b-2 border-[#F37021] flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-editorial text-2xl font-bold flex items-center gap-2">
              <ShieldCheck className="w-6 h-6 text-[#F37021]" />
              Volunteer Gate Verification
            </h1>
            <p className="text-xs text-white/75 mt-0.5">
              Scan visitor QR badge → verify details → approve entry.
            </p>
          </div>

          <div className="bg-[#0038A8] border border-white/25 px-4 py-2 rounded-xl text-right">
            <span className="block text-[10px] uppercase tracking-wider text-white/75">
              Inside Facility
            </span>
            <span className="text-lg font-extrabold text-[#F37021]">
              {totalStats.checkedIn}{' '}
              <span className="text-xs font-normal text-white">/ {totalStats.total}</span>
            </span>
          </div>
        </div>

        <div className="p-6 space-y-5">
          {/* Camera Viewport */}
          <div className="flex flex-col items-center">
            <div
              id="gate-qr-reader"
              className={`w-full max-w-xs overflow-hidden rounded-xl border-2 border-[#0038A8] ${
                scanning ? 'min-h-[250px]' : 'hidden'
              }`}
            />

            {!scanning ? (
              <button
                type="button"
                onClick={startCameraScanner}
                className="w-full sm:w-72 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0038A8] hover:bg-[#002266] px-5 py-3.5 text-xs font-bold tracking-widest uppercase text-white transition-colors cursor-pointer"
              >
                <ScanLine className="w-4 h-4 text-[#F37021]" />
                Scan Visitor QR Pass
              </button>
            ) : (
              <button
                type="button"
                onClick={stopCameraScanner}
                className="mt-3 rounded-lg border-2 border-[#0038A8] px-4 py-1.5 text-xs font-bold text-[#0038A8] cursor-pointer"
              >
                Stop Camera
              </button>
            )}
          </div>

          {/* Scanned Visitor Card with Approve Action */}
          {scanState && (
            <div
              className={`rounded-xl border-2 p-5 space-y-3 ${
                scanState.status === 'pending_approval'
                  ? 'border-[#0038A8] bg-[#0038A8]/5 text-[#0b1938]'
                  : scanState.status === 'approved'
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-950'
                  : scanState.status === 'already'
                  ? 'border-amber-500 bg-amber-50 text-amber-950'
                  : 'border-[#F37021] bg-[#F37021]/10 text-[#0b1938]'
              }`}
            >
              <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider">
                {scanState.status === 'approved' ? (
                  <UserCheck className="w-5 h-5 text-emerald-600" />
                ) : scanState.status === 'pending_approval' ? (
                  <ShieldCheck className="w-5 h-5 text-[#0038A8]" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-[#F37021]" />
                )}
                <span>
                  {scanState.status === 'pending_approval'
                    ? 'Badge Scanned — Awaiting Approval'
                    : scanState.status === 'approved'
                    ? 'Entry Granted'
                    : scanState.status === 'already'
                    ? 'Already Checked In'
                    : scanState.status === 'camera_error'
                    ? 'Camera Access Needed'
                    : 'Invalid Badge'}
                </span>
              </div>

              {scanState.visitor && (
                <div className="bg-white rounded-lg border border-slate-200 p-3.5 space-y-1">
                  <p className="text-lg font-extrabold text-[#0038A8]">
                    {scanState.visitor.recruiter_name}
                  </p>
                  <p className="text-sm font-bold text-[#F37021]">
                    {scanState.visitor.company_studio}
                  </p>
                  <p className="text-xs text-slate-600 pt-1">
                    Badge: <strong className="font-mono">{scanState.visitor.badge_code}</strong> •{' '}
                    {scanState.visitor.phone_no} • {scanState.visitor.email_id}
                  </p>
                </div>
              )}

              <p className="text-xs font-medium">{scanState.message}</p>

              {scanState.status === 'pending_approval' && (
                <div className="flex flex-wrap gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={handleApproveEntry}
                    disabled={isApproving}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 px-4 py-3 text-xs font-bold tracking-widest uppercase text-white transition-colors cursor-pointer"
                  >
                    {isApproving ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Approving...
                      </>
                    ) : (
                      <>
                        <UserCheck className="w-4 h-4" />
                        Approve & Grant Entry
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setScanState(null)}
                    className="rounded-xl border-2 border-slate-300 bg-white px-4 py-3 text-xs font-bold uppercase text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Manual Badge Code Fallback */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              lookupBadgeCode(manualCode);
            }}
            className="pt-2 border-t border-slate-200 flex gap-2"
          >
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Or type badge code (e.g. DNXT26-XXXXX)"
              className="flex-1 rounded-xl border-2 border-[#0038A8]/25 px-3.5 py-2 text-sm uppercase font-mono focus:border-[#F37021] focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-xl bg-[#F37021] hover:bg-[#d95d14] px-4 py-2 text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
            >
              Lookup
            </button>
          </form>
        </div>
      </div>

      {/* Live Checked-In Visitors Log */}
      {recentCheckIns.length > 0 && (
        <div className="rounded-2xl bg-white border-2 border-white p-5 shadow-lg space-y-3">
          <h2 className="font-editorial text-lg font-bold text-[#0038A8]">
            Approved Visitors ({totalStats.checkedIn})
          </h2>
          <div className="divide-y divide-slate-200">
            {recentCheckIns.map((v) => (
              <div
                key={v.id}
                className="py-2.5 flex items-center justify-between text-xs gap-2"
              >
                <div>
                  <span className="font-bold text-[#0b1938]">{v.recruiter_name}</span>{' '}
                  <span className="text-[#F37021] font-semibold">({v.company_studio})</span>
                  <span className="block text-[11px] text-slate-500 font-mono">
                    {v.badge_code} • Approved by {v.verified_by || 'Volunteer'}
                  </span>
                </div>
                <span className="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 font-bold shrink-0">
                  {new Date(v.checked_in_at).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
   MAIN APP SHELL: STAGE 01 (REGISTRATION) -> STAGE 02 (FEEDBACK) + GATE (#gate)
   ============================================================================ */
export default function App() {
  const getInitialStage = () => {
    const hash = window.location.hash.toLowerCase();
    if (hash.includes('gate')) return 'gate';
    if (hash.includes('feedback')) return 'feedback';
    return 'register';
  };

  const [activeStage, setActiveStage] = useState(getInitialStage);
  const [issuedBadge, setIssuedBadge] = useState(null);

  const [page, setPage] = useState('form'); // 'form' | 'thank-you'
  const [client, setClient] = useState(INITIAL_CLIENT);
  const [entry, setEntry] = useState(INITIAL_FEEDBACK);
  const [hoverRating, setHoverRating] = useState(0);

  const [studentSearch, setStudentSearch] = useState('');
  const [isStudentDropdownOpen, setIsStudentDropdownOpen] = useState(false);
  const studentPickerRef = useRef(null);

  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [uploadedPhotoUrl, setUploadedPhotoUrl] = useState('');

  const [submittedEntries, setSubmittedEntries] = useState([]);
  const [editingId, setEditingId] = useState(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const onHashChange = () => setActiveStage(getInitialStage());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        studentPickerRef.current &&
        !studentPickerRef.current.contains(event.target)
      ) {
        setIsStudentDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.issuedBadge) setIssuedBadge(parsed.issuedBadge);
        if (parsed.client) setClient(parsed.client);
        if (Array.isArray(parsed.submittedEntries)) {
          setSubmittedEntries(parsed.submittedEntries);
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ issuedBadge, client, submittedEntries })
      );
    } catch {
      // Ignore storage errors
    }
  }, [issuedBadge, client, submittedEntries]);

  const handleSwitchStage = (stageId, hash) => {
    window.location.hash = hash;
    setActiveStage(stageId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBadgeIssued = (badgeRecord) => {
    setIssuedBadge(badgeRecord);
    setClient({
      clientName: badgeRecord.recruiter_name,
      companyStudio: badgeRecord.company_studio,
      emailId: badgeRecord.email_id,
      whatsappNo: badgeRecord.phone_no,
    });
  };

  const availableCourses = useMemo(() => {
    if (entry.category === 'Post Graduates') return ['Post Graduates'];
    if (entry.category === 'Year 4') {
      return COURSES.filter((c) => c !== 'Post Graduates');
    }
    return COURSES;
  }, [entry.category]);

  const filteredStudents = useMemo(() => {
    const query = studentSearch.trim().toLowerCase();
    return STUDENTS.filter((s) => {
      const matchesCategory = !entry.category || s.category === entry.category;
      const matchesCourse = !entry.course || s.course === entry.course;
      const matchesQuery =
        !query ||
        s.name.toLowerCase().includes(query) ||
        s.course.toLowerCase().includes(query);
      return matchesCategory && matchesCourse && matchesQuery;
    });
  }, [entry.category, entry.course, studentSearch]);

  const handlePhotoChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const handleEditEntry = (item) => {
    setEditingId(item.id);
    setEntry({
      category: item.category || item.lab || '',
      course: item.course,
      studentName: item.studentName,
      feedback: item.feedback,
      overallRating: item.overallRating,
      callForInterview: item.callForInterview,
    });
    setStudentSearch(item.studentName || '');
    setIsStudentDropdownOpen(false);
    setPhotoFile(null);
    setUploadedPhotoUrl(item.photoUrl || '');
    setPhotoPreview(item.photoUrl || '');
    setErrorMsg('');
    setPage('form');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartNewStudent = () => {
    setEditingId(null);
    setEntry(INITIAL_FEEDBACK);
    setStudentSearch('');
    setIsStudentDropdownOpen(false);
    setPhotoFile(null);
    setPhotoPreview('');
    setUploadedPhotoUrl('');
    setErrorMsg('');
    setPage('form');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const loadImageForPdf = (src) =>
    new Promise((resolve) => {
      if (!src) return resolve(null);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || 400;
          canvas.height = img.naturalHeight || 300;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0);
          resolve({
            dataUrl: canvas.toDataURL('image/jpeg', 0.85),
            width: canvas.width,
            height: canvas.height,
          });
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = src;
    });

  const handleSaveAsPdf = async () => {
    setIsGeneratingPdf(true);
    try {
      const doc = new jsPDF();
      doc.setFontSize(18);
      doc.text('DesignNXT 2026 - Student Feedback Summary', 14, 22);

      doc.setFontSize(12);
      doc.setFont(undefined, 'bold');
      doc.text('CLIENT DETAILS', 14, 34);
      doc.setFont(undefined, 'normal');
      doc.setFontSize(11);
      doc.text(`Name: ${client.clientName || '-'}`, 14, 42);
      doc.text(`Company / Studio: ${client.companyStudio || '-'}`, 14, 49);
      doc.text(`Email ID: ${client.emailId || '-'}`, 14, 56);
      doc.text(`WhatsApp No.: ${client.whatsappNo || '-'}`, 14, 63);

      doc.line(14, 69, 196, 69);

      const listToExport = [...submittedEntries];
      if (entry.studentName && !editingId) {
        listToExport.push({
          ...entry,
          id: 'draft',
          photoUrl: photoPreview || uploadedPhotoUrl || '',
        });
      } else if (editingId) {
        const idx = listToExport.findIndex((item) => item.id === editingId);
        if (idx !== -1) {
          listToExport[idx] = {
            ...listToExport[idx],
            ...entry,
            photoUrl: photoPreview || uploadedPhotoUrl || '',
          };
        }
      }

      if (listToExport.length === 0) {
        doc.text('No student feedback entries recorded yet.', 14, 80);
      } else {
        let y = 78;
        const MAX_IMG_W = 44;
        const MAX_IMG_H = 33;

        for (let idx = 0; idx < listToExport.length; idx++) {
          const item = listToExport[idx];
          const loadedImg = await loadImageForPdf(item.photoUrl);

          const textWidth = loadedImg ? 132 : 180;
          const feedbackLines = doc.splitTextToSize(
            `Feedback: ${item.feedback || '-'}`,
            textWidth
          );

          const textBlockHeight = 20 + feedbackLines.length * 5;
          const entryBlockHeight = Math.max(
            textBlockHeight,
            loadedImg ? MAX_IMG_H + 4 : 0
          );

          if (y + entryBlockHeight > 280) {
            doc.addPage();
            y = 20;
          }

          const blockStartY = y;

          doc.setFontSize(12);
          doc.setFont(undefined, 'bold');
          doc.text(`${idx + 1}. ${item.studentName}`, 14, y);
          y += 6.5;

          const itemCategory = item.category || item.lab || '-';
          doc.setFontSize(10);
          doc.setFont(undefined, 'normal');
          doc.text(`Category: ${itemCategory}   |   Course: ${item.course}`, 14, y);
          y += 5.5;
          doc.text(
            `Overall Rating: ${item.overallRating} / 5   |   Call for Interview Later?: ${item.callForInterview}`,
            14,
            y
          );
          y += 6;
          doc.text(feedbackLines, 14, y);

          if (loadedImg) {
            const ratio = Math.min(
              MAX_IMG_W / loadedImg.width,
              MAX_IMG_H / loadedImg.height
            );
            const drawW = loadedImg.width * ratio;
            const drawH = loadedImg.height * ratio;
            const boxX = 196 - MAX_IMG_W;
            const imgX = boxX + (MAX_IMG_W - drawW) / 2;
            const imgY = blockStartY - 3 + (MAX_IMG_H - drawH) / 2;

            doc.setDrawColor(220, 220, 220);
            doc.rect(boxX, blockStartY - 3, MAX_IMG_W, MAX_IMG_H);
            doc.addImage(loadedImg.dataUrl, 'JPEG', imgX, imgY, drawW, drawH);
          }

          y = blockStartY + entryBlockHeight + 4;
          doc.setDrawColor(235, 235, 235);
          doc.line(14, y - 2, 196, y - 2);
          y += 4;
        }
      }

      const safeName = (client.clientName || 'Visitor').replace(/\s+/g, '_');
      doc.save(`DesignNXT_2026_Feedbacks_${safeName}.pdf`);
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!entry.studentName) {
      setErrorMsg('Please select a student from the search list before submitting.');
      return;
    }

    if (!entry.overallRating) {
      setErrorMsg('Please select an overall star rating before submitting.');
      return;
    }

    setIsSubmitting(true);
    try {
      let finalPhotoUrl = uploadedPhotoUrl;

      if (photoFile) {
        const ext = photoFile.name.split('.').pop();
        const fileName = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from('feedback-photos')
          .upload(fileName, photoFile);

        if (uploadError) throw uploadError;

        const { data: publicUrlData } = supabase.storage
          .from('feedback-photos')
          .getPublicUrl(fileName);

        finalPhotoUrl = publicUrlData.publicUrl;
        setUploadedPhotoUrl(finalPhotoUrl);
        setPhotoFile(null);
      }

      const payload = {
        client_name: client.clientName.trim(),
        company_studio: client.companyStudio.trim(),
        email_id: client.emailId.trim(),
        whatsapp_no: client.whatsappNo.trim(),
        lab: entry.category,
        course: entry.course,
        student_name: entry.studentName,
        feedback: entry.feedback.trim(),
        overall_rating: entry.overallRating,
        call_for_interview: entry.callForInterview === 'Yes',
        photo_url: finalPhotoUrl || null,
      };

      if (editingId) {
        const { error } = await supabase
          .from('designnxt_feedback')
          .update(payload)
          .eq('id', editingId);
        if (error) throw error;

        setSubmittedEntries((prev) =>
          prev.map((item) =>
            item.id === editingId
              ? {
                  id: editingId,
                  category: entry.category,
                  course: entry.course,
                  studentName: entry.studentName,
                  feedback: entry.feedback.trim(),
                  overallRating: entry.overallRating,
                  callForInterview: entry.callForInterview,
                  photoUrl: finalPhotoUrl || '',
                }
              : item
          )
        );
      } else {
        const { data, error } = await supabase
          .from('designnxt_feedback')
          .insert([payload])
          .select('id')
          .single();
        if (error) throw error;

        const newRecord = {
          id: data.id,
          category: entry.category,
          course: entry.course,
          studentName: entry.studentName,
          feedback: entry.feedback.trim(),
          overallRating: entry.overallRating,
          callForInterview: entry.callForInterview,
          photoUrl: finalPhotoUrl || '',
        };

        setSubmittedEntries((prev) => [...prev, newRecord]);
      }

      setEditingId(null);
      setEntry(INITIAL_FEEDBACK);
      setStudentSearch('');
      setPhotoFile(null);
      setPhotoPreview('');
      setUploadedPhotoUrl('');

      setPage('thank-you');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      console.error(err);
      setErrorMsg(
        err.message || 'Failed to save feedback. Please check your connection and try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const darkInputClass =
    'w-full rounded-xl border-2 border-white/25 bg-[#0038A8]/65 text-white placeholder-white/50 px-3.5 py-2.5 text-sm focus:border-[#F37021] focus:outline-none transition-colors';

  const lightInputClass =
    'w-full rounded-xl border-2 border-[#0038A8]/25 bg-white text-[#0b1938] px-3.5 py-2.5 text-sm focus:border-[#F37021] focus:outline-none transition-colors';

  return (
    <div className="min-h-screen relative pb-16">
      <PosterGeometricBackground />

      {/* Top Tangerine Orange accent bar */}
      <div className="w-full h-2 bg-[#F37021] relative z-10" />

      <div className="max-w-2xl mx-auto px-4 relative z-10">
        <BrandHeader activeStage={activeStage} onSwitchStage={handleSwitchStage} />

        {activeStage === 'gate' ? (
          <GateScannerView />
        ) : activeStage === 'register' ? (
          <StageOneRegistrationView
            issuedBadge={issuedBadge}
            onBadgeIssued={handleBadgeIssued}
            onResetBadge={() => setIssuedBadge(null)}
            onProceedToFeedback={() => handleSwitchStage('feedback', '#feedback')}
          />
        ) : page === 'form' ? (
          <div className="space-y-6">
            {/* Previously Reviewed Students Panel */}
            {submittedEntries.length > 0 && (
              <section className="rounded-2xl p-5 sm:p-6 space-y-4 bg-white border-2 border-white text-[#0b1938] shadow-lg">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#0038A8]/15 pb-3">
                  <div className="flex items-center gap-2">
                    <ClipboardList className="w-5 h-5 text-[#F37021]" />
                    <h2 className="font-editorial text-lg font-bold text-[#0038A8]">
                      Previously Reviewed Students ({submittedEntries.length})
                    </h2>
                  </div>

                  {editingId && (
                    <button
                      type="button"
                      onClick={handleStartNewStudent}
                      className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-lg border border-[#F37021] text-[#F37021] hover:bg-[#F37021] hover:text-white transition-colors cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      + Add New Student
                    </button>
                  )}
                </div>

                <div className="divide-y divide-[#0038A8]/15">
                  {submittedEntries.map((item, index) => {
                    const isCurrentlyEditing = editingId === item.id;
                    const itemCategory = item.category || item.lab;
                    return (
                      <div
                        key={item.id}
                        className={`py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          isCurrentlyEditing
                            ? 'bg-[#F37021]/10 -mx-3 px-3 rounded-xl'
                            : ''
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-bold text-[#0038A8]">
                              {index + 1}. {item.studentName}
                            </span>
                            <span className="text-xs px-2.5 py-0.5 rounded-md border border-[#0038A8]/30 text-[#0038A8] font-medium">
                              {itemCategory === 'Post Graduates'
                                ? 'Post Graduates'
                                : `${itemCategory} • ${item.course}`}
                            </span>
                          </div>

                          <div className="flex items-center gap-3 text-xs text-slate-600">
                            <span className="font-bold text-[#F37021]">
                              {item.overallRating}/5 ★
                            </span>
                            <span>•</span>
                            <span>
                              Interview Call:{' '}
                              <strong
                                className={
                                  item.callForInterview === 'Yes'
                                    ? 'text-[#0038A8]'
                                    : 'text-slate-600'
                                }
                              >
                                {item.callForInterview}
                              </strong>
                            </span>
                          </div>

                          <p className="text-xs text-slate-600 line-clamp-2">
                            {item.feedback}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleEditEntry(item)}
                          className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border-2 border-[#0038A8] bg-white px-3.5 py-1.5 text-xs font-bold text-[#0038A8] hover:bg-[#0038A8] hover:text-white transition-colors cursor-pointer self-start sm:self-center"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          {isCurrentlyEditing ? 'Editing...' : 'Edit'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Split Blue & White Stage 02 Feedback Form Card */}
            <form
              onSubmit={handleSubmit}
              className="rounded-2xl overflow-hidden bg-white border-2 border-[#F37021] text-[#0b1938] shadow-xl"
            >
              {/* Top Section: Deep Navy-Blue Header & Client Details */}
              <div className="p-6 sm:p-8 space-y-6 bg-[#002266] text-white border-b-2 border-[#F37021]">
                <div className="border-b-2 border-[#F37021] pb-4 flex items-center justify-between gap-2">
                  <div>
                    <span className="inline-block text-[10px] font-bold uppercase tracking-widest px-2.5 py-0.5 rounded bg-[#F37021] text-white mb-1.5">
                      Stage 02 • Portfolio Review
                    </span>
                    <h1 className="font-editorial text-2xl sm:text-3xl font-bold tracking-tight text-white">
                      {editingId ? 'Edit Student Feedback' : 'Feedback Form'}
                    </h1>
                    <p className="text-xs mt-1 text-white/75">
                      Share your evaluation for student portfolios and interview shortlisting.
                    </p>
                  </div>

                  {editingId && (
                    <span className="text-xs font-bold px-3 py-1 rounded-lg bg-[#F37021] text-white shrink-0">
                      Editing Entry
                    </span>
                  )}
                </div>

                {/* Section 1: CLIENT DETAILS */}
                <section className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#F37021]" />
                      <h2 className="font-editorial text-lg font-bold text-white">
                        Client Details
                      </h2>
                    </div>
                    {issuedBadge && (
                      <span className="text-[11px] font-mono text-white/75">
                        Pass: {issuedBadge.badge_code}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider mb-1.5 text-white/90">
                        Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={client.clientName}
                        onChange={(e) => setClient({ ...client, clientName: e.target.value })}
                        placeholder="Enter your full name"
                        className={darkInputClass}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider mb-1.5 text-white/90">
                        Company / Studio *
                      </label>
                      <input
                        type="text"
                        required
                        value={client.companyStudio}
                        onChange={(e) =>
                          setClient({ ...client, companyStudio: e.target.value })
                        }
                        placeholder="Organization or studio name"
                        className={darkInputClass}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider mb-1.5 text-white/90">
                        Email ID *
                      </label>
                      <input
                        type="email"
                        required
                        value={client.emailId}
                        onChange={(e) => setClient({ ...client, emailId: e.target.value })}
                        placeholder="name@company.com"
                        className={darkInputClass}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider mb-1.5 text-white/90">
                        WhatsApp No. *
                      </label>
                      <input
                        type="tel"
                        required
                        value={client.whatsappNo}
                        onChange={(e) =>
                          setClient({ ...client, whatsappNo: e.target.value })
                        }
                        placeholder="+91 98765 43210"
                        className={darkInputClass}
                      />
                    </div>
                  </div>
                </section>
              </div>

              {/* Bottom Section: Crisp White Student Feedbacks & Actions */}
              <div className="p-6 sm:p-8 space-y-6 bg-white">
                <section className="space-y-5">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#0038A8]" />
                    <h2 className="font-editorial text-lg font-bold text-[#0038A8]">
                      Student Feedbacks
                    </h2>
                  </div>

                  {/* Category & Course Row */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider mb-1.5 text-[#0038A8]">
                        Category *
                      </label>
                      <select
                        required
                        value={entry.category}
                        onChange={(e) => {
                          const nextCategory = e.target.value;
                          setEntry({
                            ...entry,
                            category: nextCategory,
                            course: nextCategory === 'Post Graduates' ? 'Post Graduates' : '',
                            studentName: '',
                          });
                          setStudentSearch('');
                        }}
                        className={lightInputClass}
                      >
                        <option value="">Select Category</option>
                        {CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider mb-1.5 text-[#0038A8]">
                        Course *
                      </label>
                      <select
                        required
                        value={entry.course}
                        onChange={(e) => {
                          const nextCourse = e.target.value;
                          const autoCategory =
                            nextCourse === 'Post Graduates'
                              ? 'Post Graduates'
                              : nextCourse
                              ? 'Year 4'
                              : entry.category;
                          setEntry({
                            ...entry,
                            category: autoCategory,
                            course: nextCourse,
                            studentName: '',
                          });
                          setStudentSearch('');
                        }}
                        className={lightInputClass}
                      >
                        <option value="">Select Course</option>
                        {availableCourses.map((course) => (
                          <option key={course} value={course}>
                            {course}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Search-Match Student Name Picker */}
                  <div ref={studentPickerRef} className="relative">
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-bold uppercase tracking-wider text-[#0038A8]">
                        Student Name *
                      </label>
                      <span className="text-[11px] font-semibold text-slate-500">
                        {filteredStudents.length} matching
                      </span>
                    </div>

                    <div className="relative">
                      <Search className="w-4 h-4 text-[#0038A8]/60 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        required
                        value={studentSearch}
                        onFocus={() => setIsStudentDropdownOpen(true)}
                        onChange={(e) => {
                          setStudentSearch(e.target.value);
                          setEntry({ ...entry, studentName: '' });
                          setIsStudentDropdownOpen(true);
                        }}
                        placeholder="Type student name to search (e.g. Aaryan, Siddharth, Tanvi)..."
                        className={`${lightInputClass} pl-10 pr-9`}
                      />
                      {studentSearch && (
                        <button
                          type="button"
                          onClick={() => {
                            setStudentSearch('');
                            setEntry({ ...entry, studentName: '' });
                            setIsStudentDropdownOpen(true);
                          }}
                          aria-label="Clear student search"
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#F37021] cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {isStudentDropdownOpen && (
                      <ul className="absolute z-30 mt-1.5 w-full max-h-60 overflow-y-auto rounded-xl border-2 border-[#0038A8] bg-white shadow-xl divide-y divide-slate-100">
                        {filteredStudents.length === 0 ? (
                          <li className="px-4 py-3 text-xs text-slate-500">
                            No matching students found. Try clearing Category/Course or check spelling.
                          </li>
                        ) : (
                          filteredStudents.map((student) => {
                            const isSelected = entry.studentName === student.name;
                            return (
                              <li key={student.id}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEntry({
                                      ...entry,
                                      category: student.category,
                                      course: student.course,
                                      studentName: student.name,
                                    });
                                    setStudentSearch(student.name);
                                    setIsStudentDropdownOpen(false);
                                  }}
                                  className={`w-full text-left px-4 py-2.5 flex items-center justify-between gap-2 text-sm transition-colors cursor-pointer ${
                                    isSelected
                                      ? 'bg-[#F37021] text-white font-bold'
                                      : 'hover:bg-[#0038A8]/10 text-[#0b1938]'
                                  }`}
                                >
                                  <span className="font-semibold">{student.name}</span>
                                  <span
                                    className={`text-[11px] px-2 py-0.5 rounded font-medium shrink-0 ${
                                      isSelected
                                        ? 'bg-white/20 text-white'
                                        : 'bg-slate-100 text-slate-600'
                                    }`}
                                  >
                                    {student.category === 'Post Graduates'
                                      ? 'Post Graduates'
                                      : `${student.category} • ${student.course}`}
                                  </span>
                                </button>
                              </li>
                            );
                          })
                        )}
                      </ul>
                    )}
                  </div>

                  {/* Feedback Textarea */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider mb-1.5 text-[#0038A8]">
                      Feedback *
                    </label>
                    <textarea
                      required
                      rows={4}
                      value={entry.feedback}
                      onChange={(e) => setEntry({ ...entry, feedback: e.target.value })}
                      placeholder="Type here..."
                      className={lightInputClass}
                    />
                  </div>

                  {/* Overall Rating (5 Tangerine Orange Stars) */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="block text-xs font-bold uppercase tracking-wider text-[#0038A8]">
                        Overall Rating *
                      </label>
                      {entry.overallRating > 0 && (
                        <span className="text-xs font-bold px-2.5 py-0.5 rounded-md border border-[#F37021] text-[#F37021]">
                          {entry.overallRating} / 5
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {[1, 2, 3, 4, 5].map((star) => {
                        const active = (hoverRating || entry.overallRating) >= star;
                        return (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setEntry({ ...entry, overallRating: star })}
                            onMouseEnter={() => setHoverRating(star)}
                            onMouseLeave={() => setHoverRating(0)}
                            className="p-1 transition-transform hover:scale-110 focus:outline-none cursor-pointer"
                            aria-label={`Rate ${star} out of 5`}
                          >
                            <Star
                              size={30}
                              fill={active ? '#F37021' : 'none'}
                              color={active ? '#F37021' : '#94a3b8'}
                              strokeWidth={2}
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Call Student for Interview Later? */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider mb-2.5 text-[#0038A8]">
                      Call student for interview later? *
                    </label>
                    <div className="flex flex-wrap gap-3">
                      {['Yes', 'No'].map((option) => {
                        const selected = entry.callForInterview === option;
                        return (
                          <label
                            key={option}
                            className={`inline-flex items-center gap-2.5 px-4 py-2 rounded-xl border-2 text-sm font-bold cursor-pointer transition-colors ${
                              selected
                                ? option === 'Yes'
                                  ? 'border-[#F37021] bg-[#F37021] text-white'
                                  : 'border-[#0038A8] bg-[#0038A8] text-white'
                                : 'border-[#0038A8]/25 bg-white text-slate-600 hover:border-[#0038A8]'
                            }`}
                          >
                            <input
                              type="radio"
                              name="callForInterview"
                              value={option}
                              checked={selected}
                              onChange={(e) =>
                                setEntry({ ...entry, callForInterview: e.target.value })
                              }
                              className="w-4 h-4 accent-[#F37021]"
                            />
                            <span>{option}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Upload Photo */}
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider mb-2 text-[#0038A8]">
                      Upload Photo
                    </label>
                    <div className="flex items-center gap-4">
                      <label className="w-20 h-20 border-2 border-dashed border-[#0038A8] rounded-xl flex flex-col items-center justify-center cursor-pointer hover:bg-[#0038A8]/5 bg-white transition-colors">
                        <Plus className="w-6 h-6 text-[#F37021]" />
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handlePhotoChange}
                          className="hidden"
                        />
                      </label>

                      {photoPreview && (
                        <div className="relative">
                          <img
                            src={photoPreview}
                            alt="Uploaded preview"
                            className="w-20 h-20 object-cover rounded-xl border-2 border-[#F37021]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setPhotoFile(null);
                              setPhotoPreview('');
                              setUploadedPhotoUrl('');
                            }}
                            className="text-xs font-bold text-[#F37021] hover:underline mt-1 block cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </section>

                {errorMsg && (
                  <p className="text-sm font-medium text-[#F37021] bg-[#F37021]/15 border-2 border-[#F37021] rounded-xl px-3.5 py-2.5">
                    {errorMsg}
                  </p>
                )}

                {/* Action Buttons: SAVE AS PDF & SUBMIT */}
                <div className="pt-4 flex flex-col items-center gap-3">
                  <button
                    type="button"
                    onClick={handleSaveAsPdf}
                    disabled={isGeneratingPdf}
                    className="w-full sm:w-64 inline-flex items-center justify-center gap-2 rounded-xl border-2 border-[#0038A8] bg-white px-5 py-2.5 text-xs font-bold tracking-widest uppercase text-[#0038A8] hover:bg-[#0038A8] hover:text-white disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {isGeneratingPdf ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Preparing PDF...
                      </>
                    ) : (
                      <>
                        <FileDown className="w-4 h-4" />
                        Save as PDF
                      </>
                    )}
                  </button>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full sm:w-64 inline-flex items-center justify-center gap-2 rounded-xl border-2 border-[#F37021] bg-[#F37021] hover:bg-[#d95d14] hover:border-[#d95d14] disabled:opacity-60 px-5 py-3 text-xs font-bold tracking-widest uppercase text-white transition-colors cursor-pointer"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        {editingId ? 'Update & Submit' : 'Submit'}
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
        ) : (
          /* Page 2: THANK YOU PAGE */
          <div className="rounded-2xl overflow-hidden bg-white border-2 border-[#F37021] text-[#0b1938] shadow-xl text-center">
            <div className="bg-[#002266] text-white py-8 px-6 border-b-2 border-[#F37021]">
              <div className="w-16 h-16 mx-auto rounded-2xl border-2 border-[#F37021] bg-[#F37021]/15 flex items-center justify-center mb-4">
                <CheckCircle2 className="w-8 h-8 text-[#F37021]" />
              </div>
              <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-white leading-snug">
                Thank you for your responses.
              </h1>
            </div>

            <div className="p-8 sm:p-10 space-y-6 bg-white">
              <div className="space-y-3 max-w-md mx-auto">
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                  They have been saved and the students selected for interview will be notified soon.
                </p>
                <div className="pt-2">
                  <span className="inline-block text-xs font-bold px-3.5 py-1 rounded-lg border border-[#0038A8] text-[#0038A8]">
                    Students reviewed so far: {submittedEntries.length}
                  </span>
                </div>
              </div>

              <div className="pt-2 flex flex-col items-center gap-3">
                <button
                  type="button"
                  onClick={handleStartNewStudent}
                  className="w-full sm:w-72 inline-flex items-center justify-center gap-2 rounded-xl border-2 border-[#0038A8] bg-white px-6 py-3 text-xs font-bold tracking-widest uppercase text-[#0038A8] hover:bg-[#0038A8] hover:text-white transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Check My Form ({submittedEntries.length})
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

