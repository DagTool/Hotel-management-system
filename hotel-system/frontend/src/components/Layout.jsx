import { useContext, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { AuthContext } from '../contexts/AuthContext';
import {
  LayoutDashboard, Users, DoorOpen, LogOut,
  ReceiptText, Coffee, ChevronRight, Settings,
  UserCheck, Clock, Menu, X
} from 'lucide-react';
import HotelSwitcher from './HotelSwitcher';

const PAGE_TITLES = {
  '/':         'Sơ đồ phòng',
  '/guests':   'Khách hàng',
  '/rooms':    'Phòng & Giá',
  '/services': 'Dịch vụ',
  '/payments': 'Thanh toán',
  '/staff':    'Nhân viên',
  '/history':  'Lịch sử hoạt động',
  '/settings': 'Cài đặt',
};

export default function Layout() {
  const { user, logout } = useContext(AuthContext);
  const location = useLocation();
  const [navigationOpen, setNavigationOpen] = useState(false);
  const navigationButton = useRef(null);

  const pageTitle = PAGE_TITLES[location.pathname] || 'Trang chủ';

  const menuItems = [
    { name: 'Sơ đồ phòng', icon: LayoutDashboard, path: '/' },
    { name: 'Khách hàng',  icon: Users,           path: '/guests' },
    { name: 'Phòng & Giá', icon: DoorOpen,        path: '/rooms' },
    { name: 'Dịch vụ',     icon: Coffee,          path: '/services' },
    { name: 'Thanh toán',  icon: ReceiptText,     path: '/payments' },
    { name: 'Nhân viên',   icon: UserCheck,       path: '/staff' },
    { name: 'Lịch sử',     icon: Clock,           path: '/history' },
    { name: 'Cài đặt',     icon: Settings,        path: '/settings' },
  ];

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-surface-50">
      <header className="relative z-30 flex h-14 shrink-0 items-center gap-3 border-b border-primary-800 bg-primary-900 px-4 text-white sm:px-6">
        <button
          ref={navigationButton}
          type="button"
          aria-label={navigationOpen ? 'Đóng điều hướng' : 'Mở điều hướng'}
          aria-expanded={navigationOpen}
          aria-controls="workspace-sidebar"
          onClick={() => setNavigationOpen((open) => !open)}
          className="rounded-lg p-2 text-primary-100 hover:bg-primary-800 md:hidden"
        >
          {navigationOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
        <NavLink to="/" onClick={() => setNavigationOpen(false)} className="flex shrink-0 items-center gap-2.5 rounded-lg font-bold">
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary-100 text-primary-900" aria-hidden="true">
            <span className="app-logo size-6" />
          </span>
          <span className="text-sm">Hotel System</span>
        </NavLink>
        <ChevronRight size={14} className="shrink-0 text-primary-300" aria-hidden="true" />
        <span className="min-w-0 truncate text-xs font-medium text-primary-100 sm:text-sm">{pageTitle}</span>
      </header>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <aside
          id="workspace-sidebar"
          className={`${navigationOpen ? 'flex' : 'hidden'} relative z-20 max-h-[56dvh] shrink-0 flex-col border-b border-surface-200 bg-surface-100 md:flex md:max-h-none md:w-56 md:border-r md:border-b-0`}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && navigationOpen) {
              setNavigationOpen(false);
              navigationButton.current?.focus();
            }
          }}
        >
          {user?.role === 'admin' && (
            <div className="shrink-0 border-b border-surface-200 px-3 py-3">
              <p className="mb-1.5 px-1 text-[11px] font-semibold text-surface-600">Khách sạn đang quản lý</p>
              <HotelSwitcher />
            </div>
          )}

          <nav aria-label="Điều hướng chính" className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-3">
            {menuItems.map(({ name, icon: Icon, path }) => (
              <NavLink
                key={path}
                to={path}
                end={path === '/'}
                onClick={() => setNavigationOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors ${
                    isActive
                      ? 'bg-white font-semibold text-primary-800 shadow-sm ring-1 ring-inset ring-surface-200'
                      : 'font-medium text-surface-600 hover:bg-surface-200 hover:text-surface-900'
                  }`
                }
              >
                <Icon size={17} className="shrink-0" aria-hidden="true" />
                {name}
              </NavLink>
            ))}
          </nav>

          <div className="shrink-0 border-t border-surface-200 p-3">
            <div className="flex items-center gap-2.5 rounded-lg bg-white px-3 py-2 ring-1 ring-inset ring-surface-200">
              <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-100 text-xs font-bold text-primary-800" aria-hidden="true">
                {user?.username?.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-surface-900">{user?.username}</p>
                <p className="truncate text-[11px] text-surface-500">{user?.role === 'admin' ? 'Quản trị viên' : 'Nhân viên'}</p>
              </div>
            </div>
            <button onClick={logout} className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-surface-600 hover:bg-danger-50 hover:text-danger-700">
              <LogOut size={15} />
              Đăng xuất
            </button>
          </div>
        </aside>

        <main className="workspace min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-7xl p-4 sm:p-6 lg:p-8">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
