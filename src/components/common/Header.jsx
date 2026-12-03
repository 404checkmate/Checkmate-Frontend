import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import BrandLogo from '@/components/common/BrandLogo'
import NotificationBell from '@/components/common/NotificationBell'
import { clearClientSessionForLogout } from '@/utils/onboardingGate'
import { useAuth } from '@/hooks/useAuth'
import defaultProfileImg from '@/assets/default-profile.png'

const NAV_ITEMS = [
  { label: '홈', path: '/', match: (p) => p === '/' },
  { label: '서비스 소개', path: '/about', match: (p) => p === '/about' },
  {
    label: '나의 체크리스트',
    path: '/guide-archives',
    match: (p) => p.includes('/guide-archive'),
    requiresLogin: true,
  },
]

function Header() {
  const location = useLocation()
  const navigate = useNavigate()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false)
  const menuId = useId()
  const logoutDialogTitleId = useId()
  const menuRef = useRef(null)

  const closeMobileMenu = useCallback(() => setMobileMenuOpen(false), [])

  useEffect(() => {
    closeMobileMenu()
    setLogoutConfirmOpen(false)
  }, [location.pathname, closeMobileMenu])

  useEffect(() => {
    if (!mobileMenuOpen && !logoutConfirmOpen) return undefined
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return
      if (logoutConfirmOpen) setLogoutConfirmOpen(false)
      else closeMobileMenu()
    }
    document.addEventListener('keydown', onKeyDown)
    let prevBodyOverflow, prevHtmlOverflow
    if (logoutConfirmOpen) {
      prevBodyOverflow = document.body.style.overflow
      prevHtmlOverflow = document.documentElement.style.overflow
      document.body.style.overflow = 'hidden'
      document.documentElement.style.overflow = 'hidden'
    }
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      if (logoutConfirmOpen) {
        document.body.style.overflow = prevBodyOverflow
        document.documentElement.style.overflow = prevHtmlOverflow
      }
    }
  }, [mobileMenuOpen, logoutConfirmOpen, closeMobileMenu])

  useEffect(() => {
    if (!mobileMenuOpen) return
    const onClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        closeMobileMenu()
      }
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [mobileMenuOpen, closeMobileMenu])

  const handleConfirmLogout = useCallback(async () => {
    await clearClientSessionForLogout()
    setLogoutConfirmOpen(false)
    /** 웹(md+): 현재 페이지 유지, 헤더만 비로그인 UI로 전환. 모바일: 로그인 페이지로 이동 */
    const isDesktop =
      typeof window !== 'undefined' && window.matchMedia('(min-width: 1280px)').matches
    if (!isDesktop) {
      navigate('/login', { replace: true })
    }
  }, [navigate])

  const openLogoutConfirm = useCallback(() => {
    closeMobileMenu()
    setLogoutConfirmOpen(true)
  }, [closeMobileMenu])

  const { user, isLoggedIn, loading: authLoading } = useAuth()
  const { pathname } = location
  /** 소셜(구글/카카오) 프로필 이미지 — 없으면 기본 이미지 유지 */
  const socialAvatarUrl =
    user?.user_metadata?.avatar_url || user?.user_metadata?.picture || ''
  const isWebLoggedIn = isLoggedIn && pathname !== '/auth/consent'
  const logoutConfirmModal =
    logoutConfirmOpen && typeof document !== 'undefined'
      ? createPortal(
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
            <button
              type="button"
              className="absolute inset-0 bg-black/40"
              aria-label="로그아웃 확인 닫기"
              onClick={() => setLogoutConfirmOpen(false)}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby={logoutDialogTitleId}
              className="relative z-[1] w-full max-w-sm rounded-2xl border border-gray-100 bg-white px-5 py-5 shadow-xl"
            >
              <p id={logoutDialogTitleId} className="text-center text-base font-semibold text-gray-900">
                로그아웃하시겠습니까?
              </p>
              <div className="mt-6 flex gap-2">
                <button
                  type="button"
                  className="flex-1 rounded-xl border border-gray-200 bg-white py-2.5 text-sm font-semibold text-gray-800 transition-colors hover:bg-gray-50"
                  onClick={() => setLogoutConfirmOpen(false)}
                >
                  취소
                </button>
                <button
                  type="button"
                  className="flex-1 rounded-xl bg-red-600 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-700"
                  onClick={handleConfirmLogout}
                >
                  로그아웃
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null

  return (
    <header className="relative w-full border-b border-gray-100 bg-white pt-[env(safe-area-inset-top,0px)]">
      <div className="relative mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-3 md:px-6 lg:px-8">
        <div className="flex min-w-0 shrink-0 justify-start">
          <Link
            to="/"
            className="flex min-w-0 shrink-0 items-center rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40"
          >
            <BrandLogo className="h-7 w-auto md:h-8" />
          </Link>
        </div>

        {/* 데스크톱: 항상 중앙 네비 표시. 로그인 필요 항목(체크리스트)은 로그인 시에만 노출 */}
        <nav
          className="absolute left-1/2 top-1/2 hidden -translate-x-1/2 -translate-y-1/2 gap-12 lg:flex"
          aria-label="주요 메뉴"
        >
          {NAV_ITEMS.filter((item) => !item.requiresLogin || isWebLoggedIn).map((item) => (
            <Link
              key={item.label}
              to={item.path}
              className={`whitespace-nowrap pb-0.5 text-sm transition-colors ${
                item.match(pathname)
                  ? 'border-b-2 border-teal-600 font-semibold text-teal-600'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex min-w-0 shrink-0 items-center justify-end gap-2 sm:gap-3">
          {/* 알림 벨 — 모바일/데스크탑 공통, 로그인 시에만 */}
          {isWebLoggedIn && <NotificationBell />}
          {isWebLoggedIn ? (
            <>
              <button
                type="button"
                onClick={openLogoutConfirm}
                className="hidden shrink-0 rounded-lg px-2 py-1.5 text-sm font-semibold text-red-600 transition-colors hover:bg-red-50 lg:inline-flex"
              >
                로그아웃
              </button>
              <button
                type="button"
                onClick={() => navigate('/mypage')}
                className="hidden h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-gray-100 bg-gray-100 transition-colors hover:bg-gray-200 lg:flex"
                aria-label="마이페이지"
              >
                <img
                  src={socialAvatarUrl || defaultProfileImg}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                  onError={(e) => { e.currentTarget.src = defaultProfileImg }}
                  aria-hidden
                />
              </button>
            </>
          ) : authLoading ? null : (
            // 세션 확인 전에 '로그인'을 그리면 로그인한 사용자에게 잠깐 보였다 바뀐다 (QA B7)
            <>
              <Link
                to="/login"
                className={`hidden rounded-lg px-2 py-1.5 text-sm font-semibold transition-colors lg:inline-flex ${
                  pathname === '/login' || pathname === '/signup'
                    ? 'text-teal-700'
                    : 'text-gray-700 hover:text-gray-900'
                }`}
              >
                로그인
              </Link>
            </>
          )}

          {/* 모바일/태블릿: 항상 햄버거 버튼 표시 */}
          <div ref={menuRef} className="relative lg:hidden">
            <button
              type="button"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 text-gray-700 transition-colors hover:border-teal-200 hover:bg-teal-50/50"
              aria-expanded={mobileMenuOpen}
              aria-controls={menuId}
              aria-haspopup="true"
              aria-label={mobileMenuOpen ? '메뉴 닫기' : '메뉴 열기'}
              onClick={() => setMobileMenuOpen((o) => !o)}
            >
              {mobileMenuOpen ? (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
                </svg>
              ) : (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" d="M4 7h16M4 12h16M4 17h16" />
                </svg>
              )}
            </button>

            {mobileMenuOpen ? (
              <div
                id={menuId}
                className="absolute right-0 top-full z-[70] mt-2 w-56 max-w-[85vw] overflow-hidden rounded-2xl border border-gray-100 bg-white py-2 shadow-xl"
                role="menu"
              >
                <Link
                  to="/about"
                  role="menuitem"
                  className="block w-full px-4 py-3 text-left text-sm font-semibold text-gray-900 hover:bg-teal-50/80"
                  onClick={closeMobileMenu}
                >
                  서비스 소개
                </Link>
                {isWebLoggedIn ? (
                  <>
                    <Link
                      to="/guide-archives"
                      role="menuitem"
                      className="block w-full px-4 py-3 text-left text-sm font-semibold text-gray-900 hover:bg-teal-50/80"
                      onClick={closeMobileMenu}
                    >
                      나의 체크리스트
                    </Link>
                    <button
                      type="button"
                      role="menuitem"
                      className="w-full px-4 py-3 text-left text-sm font-semibold text-gray-900 hover:bg-teal-50/80"
                      onClick={() => {
                        closeMobileMenu()
                        navigate('/mypage')
                      }}
                    >
                      프로필
                    </button>
                    <div className="mx-4 my-1 border-t border-gray-100" role="separator" />
                    <button
                      type="button"
                      role="menuitem"
                      className="w-full px-4 py-3 text-left text-sm font-semibold text-red-600 hover:bg-red-50"
                      onClick={openLogoutConfirm}
                    >
                      로그아웃
                    </button>
                  </>
                ) : (
                  <Link
                    to="/login"
                    role="menuitem"
                    className="block w-full px-4 py-3 text-left text-sm font-semibold text-gray-900 hover:bg-teal-50/80"
                    onClick={closeMobileMenu}
                  >
                    로그인
                  </Link>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {logoutConfirmModal}
    </header>
  )
}

export default Header
