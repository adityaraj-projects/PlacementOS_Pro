import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'

/**
 * Landing page for Supabase email-confirmation links.
 * Supabase redirects here with #access_token=... in the hash.
 * We exchange it for a session and drop the user into the app.
 */
export default function AuthCallbackPage() {
  const navigate = useNavigate()
  const [status, setStatus] = useState('verifying') // 'verifying' | 'success' | 'error'
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    // supabase-js v2 automatically reads the hash fragment and sets the session.
    // onAuthStateChange fires with SIGNED_IN once the token is consumed.
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' && session) {
        setStatus('success')
        // Give user a moment to see the success message, then go to dashboard
        setTimeout(() => navigate('/', { replace: true }), 1800)
      }
    })

    // Also attempt an explicit session exchange for token-hash style links (OTP flow)
    const hash = window.location.hash
    const params = new URLSearchParams(window.location.search)
    const tokenHash = params.get('token_hash')
    const type = params.get('type')

    if (tokenHash && type) {
      supabase.auth
        .verifyOtp({ token_hash: tokenHash, type })
        .then(({ error }) => {
          if (error) {
            setStatus('error')
            setErrorMsg(error.message)
          }
          // success case is handled by onAuthStateChange above
        })
    } else if (!hash.includes('access_token')) {
      // No token at all — probably a stale or already-used link
      setStatus('error')
      setErrorMsg('This confirmation link has already been used or has expired.')
    }

    return () => listener.subscription.unsubscribe()
  }, [navigate])

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--bg-base)',
      }}
    >
      <div
        className="panel"
        style={{
          maxWidth: 420,
          width: '100%',
          margin: '0 16px',
          padding: '40px 32px',
          textAlign: 'center',
        }}
      >
        {/* Brand mark */}
        <div style={{ marginBottom: 28 }}>
          <span className="shell-brand-mark" style={{ fontSize: 28, width: 52, height: 52 }}>
            P
          </span>
        </div>

        {status === 'verifying' && (
          <>
            <div
              style={{
                width: 40,
                height: 40,
                border: '3px solid var(--border-hairline)',
                borderTopColor: 'var(--signal-amber)',
                borderRadius: '50%',
                animation: 'spin 0.8s linear infinite',
                margin: '0 auto 20px',
              }}
            />
            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
            <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
              Verifying your email…
            </p>
          </>
        )}

        {status === 'success' && (
          <>
            <div
              style={{
                fontSize: 36,
                marginBottom: 16,
                color: 'var(--signal-teal)',
              }}
            >
              ✓
            </div>
            <h2
              style={{
                fontSize: 20,
                fontWeight: 700,
                color: 'var(--text-primary)',
                marginBottom: 10,
              }}
            >
              Email verified!
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
              Taking you to your dashboard…
            </p>
          </>
        )}

        {status === 'error' && (
          <>
            <div style={{ fontSize: 36, marginBottom: 16 }}>⚠️</div>
            <h2
              style={{
                fontSize: 18,
                fontWeight: 700,
                color: 'var(--text-primary)',
                marginBottom: 10,
              }}
            >
              Link expired or already used
            </h2>
            <p
              style={{
                color: 'var(--text-secondary)',
                fontSize: 13,
                marginBottom: 24,
                lineHeight: 1.5,
              }}
            >
              {errorMsg ||
                'This confirmation link has already been used. If you already verified your email, just sign in below.'}
            </p>
            <a
              href="/login"
              className="btn btn-primary"
              style={{ display: 'inline-flex', justifyContent: 'center', width: '100%' }}
            >
              Go to sign in
            </a>
          </>
        )}
      </div>
    </div>
  )
}
