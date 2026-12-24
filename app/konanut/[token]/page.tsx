'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';

export default function KonanutRedirectPage() {
  const params = useParams();
  const token = params.token as string;
  const [status, setStatus] = useState('מעביר לטופס השיבוץ...');

  useEffect(() => {
    const gasBase = process.env.NEXT_PUBLIC_GAS_WEB_APP_URL || '';
    if (!gasBase) {
      setStatus('שגיאה: חסר קישור למערכת השיבוץ. פנו למנהל.');
      return;
    }
    const target = `${gasBase}?page=form&t=${encodeURIComponent(token)}`;
    // Small delay so the user sees the nice page
    const timer = setTimeout(() => {
      window.location.href = target;
    }, 1200);
    return () => clearTimeout(timer);
  }, [token]);

  return (
    <div dir="rtl" style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'linear-gradient(135deg, #f0f4f9 0%, #e0e7ff 100%)',
      fontFamily: 'Segoe UI, system-ui, sans-serif',
      padding: '20px'
    }}>
      <div style={{
        background: 'white',
        borderRadius: '24px',
        padding: '40px 32px',
        maxWidth: '420px',
        width: '100%',
        textAlign: 'center',
        boxShadow: '0 20px 50px rgba(15,23,42,0.12)',
        border: '1px solid rgba(255,255,255,0.8)'
      }}>
        <div style={{
          width: '72px',
          height: '72px',
          borderRadius: '20px',
          background: 'linear-gradient(145deg, #3b82f6, #1d4ed8)',
          display: 'grid',
          placeItems: 'center',
          margin: '0 auto 20px',
          fontSize: '32px',
          color: 'white',
          boxShadow: '0 10px 24px rgba(37,99,235,0.3)'
        }}>
          ⚡
        </div>
        <h1 style={{ margin: '0 0 8px', fontSize: '22px', fontWeight: 800, color: '#0b1220' }}>
          טופס שיבוץ כוננויות
        </h1>
        <p style={{ margin: '0 0 24px', color: '#64748b', fontSize: '15px', lineHeight: 1.5 }}>
          {status}
        </p>
        <div style={{
          width: '40px',
          height: '40px',
          border: '3px solid #e2e8f0',
          borderTopColor: '#3b82f6',
          borderRadius: '50%',
          animation: 'spin 0.8s linear infinite',
          margin: '0 auto'
        }} />
        <style>{`
          @keyframes spin { to { transform: rotate(360deg); } }
        `}</style>
      </div>
    </div>
  );
}
