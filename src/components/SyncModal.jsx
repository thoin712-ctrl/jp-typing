import { useState } from 'react'
import { Cloud, LogIn, LogOut, RefreshCw, X } from 'lucide-react'

function statusLabel(status) {
  if (status === 'loading') return 'Đang kiểm tra phiên đăng nhập…'
  if (status === 'syncing') return 'Đang đồng bộ…'
  if (status === 'synced') return 'Đã đồng bộ'
  if (status === 'error') return 'Đồng bộ gặp lỗi'
  return 'Chưa đăng nhập'
}

export default function SyncModal({ sync, onClose }) {
  const [mode, setMode] = useState('sign-in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    setFormError('')
    try {
      if (mode === 'sign-up') {
        const result = await sync.signUp(email.trim(), password)
        if (!result.session) setMessage('Đã tạo tài khoản. Hãy xác nhận email rồi đăng nhập để bật đồng bộ.')
      } else {
        await sync.signIn(email.trim(), password)
        setMessage('Đăng nhập thành công. Đang đồng bộ dữ liệu của bạn.')
      }
    } catch (error) {
      setFormError(error.message || 'Không thể đăng nhập.')
    } finally {
      setBusy(false)
    }
  }

  async function syncNow() {
    setBusy(true)
    setMessage('')
    setFormError('')
    try {
      await sync.syncNow()
      setMessage('Đã đồng bộ tiến độ và mục đã thêm/sửa.')
    } catch (error) {
      setFormError(error.message || 'Không thể đồng bộ.')
    } finally {
      setBusy(false)
    }
  }

  async function signOut() {
    setBusy(true)
    setMessage('')
    setFormError('')
    try {
      await sync.signOut()
      onClose()
    } catch (error) {
      setFormError(error.message || 'Không thể đăng xuất. Dữ liệu chưa đồng bộ được.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="modal-panel sync-modal" role="dialog" aria-modal="true" aria-labelledby="sync-title">
        <header className="modal-header">
          <div><div className="eyebrow">KOTOBA CLOUD</div><h2 id="sync-title"><Cloud size={19} /> Đồng bộ thiết bị</h2></div>
          <button className="icon-button" onClick={onClose} aria-label="Đóng"><X size={19} /></button>
        </header>
        <div className="sync-content">
          {!sync.configured ? (
            <div className="sync-notice" role="status">
              <strong>Chưa cấu hình Supabase</strong>
              <p>Để dùng kho từ vựng trực tiếp, hãy cấu hình dự án Supabase, chạy SQL trong <code>database/supabase_sync.sql</code>, rồi thêm <code>NEXT_PUBLIC_SUPABASE_URL</code> cùng <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> vào Vercel. Nếu bảng từ vựng chưa có dữ liệu, có thể nạp dữ liệu ban đầu bằng <code>npm run seed:supabase</code>.</p>
            </div>
          ) : sync.user ? (
            <>
              <div className="sync-account"><span>Tài khoản</span><strong>{sync.user.email}</strong></div>
              <div className={`sync-status sync-status-${sync.status}`} role="status">{statusLabel(sync.status)}</div>
              {sync.lastSyncedAt && <p className="sync-time">Lần đồng bộ gần nhất: {new Date(sync.lastSyncedAt).toLocaleString('vi-VN')}</p>}
              <p className="sync-description">Tiến độ được đồng bộ theo tài khoản. Mục bạn thêm hoặc sửa sẽ cập nhật vào kho từ chung và hiển thị với mọi người.</p>
              <div className="sync-actions">
                <button className="primary-small" onClick={syncNow} disabled={busy || sync.status === 'syncing'}><RefreshCw size={15} /> Đồng bộ ngay</button>
                <button className="secondary-button" onClick={signOut} disabled={busy}><LogOut size={15} /> Đăng xuất</button>
              </div>
            </>
          ) : (
            <>
              <p className="sync-description">Đăng nhập để sửa kho từ chung. Các thay đổi sẽ được chia sẻ với mọi người; tiến độ học được đồng bộ giữa các thiết bị của tài khoản này.</p>
              <form className="sync-form" onSubmit={submit}>
                <label>Email<input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
                <label>Mật khẩu<input type="password" autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'} minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
                <button className="primary-small" type="submit" disabled={busy}><LogIn size={15} /> {busy ? 'Đang xử lý…' : mode === 'sign-in' ? 'Đăng nhập' : 'Tạo tài khoản'}</button>
              </form>
              <button className="sync-mode-toggle" onClick={() => { setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in'); setFormError(''); setMessage('') }}>
                {mode === 'sign-in' ? 'Chưa có tài khoản? Tạo tài khoản' : 'Đã có tài khoản? Đăng nhập'}
              </button>
              <div className={`sync-status sync-status-${sync.status}`} role="status">{statusLabel(sync.status)}</div>
            </>
          )}
          {sync.error && <div className="inline-error" role="alert">{sync.error}</div>}
          {formError && <div className="inline-error" role="alert">{formError}</div>}
          {message && <div className="sync-message" role="status">{message}</div>}
        </div>
      </section>
    </div>
  )
}
