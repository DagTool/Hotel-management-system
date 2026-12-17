import { useState, useContext } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { AuthContext } from '../contexts/AuthContext';
import api from '../services/api';
import AuthLayout from '../components/AuthLayout';
import { KeyRound, User, Loader2 } from 'lucide-react';

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useContext(AuthContext);
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await api.post('/auth/login', { username, password });
      if (res.data.success) {
        const { user, accessToken, refreshToken, hotels } = res.data.data;
        login(user, accessToken, refreshToken, hotels || []);
        navigate('/');
      } else {
        setError(res.data.message || 'Đăng nhập thất bại');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể kết nối đến máy chủ');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Đăng nhập" description="Truy cập hệ thống quản lý khách sạn của bạn.">
      {error && (
        <div role="alert" className="mb-4 rounded-lg border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700">
          {error}
        </div>
      )}

      <form onSubmit={handleLogin} className="space-y-4">
        <div className="space-y-2">
          <label htmlFor="login-username" className="text-sm font-medium text-surface-800">Tên đăng nhập</label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-surface-400">
              <User size={18} />
            </div>
            <input
              type="text"
              id="login-username"
              autoComplete="username"
              className="input-field pl-10"
              placeholder="Nhập username..."
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label htmlFor="login-password" className="text-sm font-medium text-surface-800">Mật khẩu</label>
          </div>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-surface-400">
              <KeyRound size={18} />
            </div>
            <input
              type="password"
              id="login-password"
              autoComplete="current-password"
              className="input-field pl-10"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="btn-primary flex w-full items-center justify-center py-2.5"
        >
          {loading ? <Loader2 className="animate-spin" size={20} /> : 'Đăng nhập'}
        </button>
      </form>

      <div className="mt-6 text-center">
        <span className="text-surface-500 text-sm">Chưa có tài khoản? </span>
        <Link to="/register" className="text-primary-600 hover:text-primary-700 font-medium text-sm transition-colors">
          Đăng ký ngay
        </Link>
      </div>
    </AuthLayout>
  );
}
