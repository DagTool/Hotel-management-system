import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../services/api';
import AuthLayout from '../components/AuthLayout';
import { User, KeyRound, Mail, Hotel, Hash, Loader2 } from 'lucide-react';

export default function Register() {
  const [role, setRole] = useState('admin');
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    password: '',
    hotelName: '',
    inviteCode: ''
  });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      const res = await api.post('/auth/register', { ...formData, role });
      if (res.data.success) {
        setSuccess('Đăng ký thành công! Hãy đăng nhập.');
        setTimeout(() => navigate('/login'), 2000);
      } else {
        setError(res.data.message || 'Đăng ký thất bại');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể kết nối đến máy chủ');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Tạo tài khoản" wide>
      {/* Role Selection */}
      <div role="group" aria-label="Loại tài khoản" className="mb-5 flex rounded-lg border border-surface-200 bg-surface-100 p-1">
        <button
          type="button"
          aria-pressed={role === 'admin'}
          className={`flex-1 py-2 text-sm font-medium rounded-lg transition-all ${role === 'admin' ? 'bg-white text-primary-600 shadow-sm' : 'text-surface-600 hover:text-surface-900'}`}
          onClick={() => setRole('admin')}
        >
          Chủ khách sạn (Admin)
        </button>
        <button
          type="button"
          aria-pressed={role === 'staff'}
          className={`flex-1 py-2 text-sm font-medium rounded-lg transition-all ${role === 'staff' ? 'bg-white text-primary-600 shadow-sm' : 'text-surface-600 hover:text-surface-900'}`}
          onClick={() => setRole('staff')}
        >
          Nhân viên (Staff)
        </button>
      </div>

      {error && (
        <div role="alert" className="mb-4 rounded-lg border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700">
          {error}
        </div>
      )}

      {success && (
        <div role="status" className="mb-4 rounded-lg border border-success-200 bg-success-50 p-3 text-sm text-success-700">
          {success}
        </div>
      )}

      <form onSubmit={handleRegister} className="space-y-4">
        <div className="space-y-2">
          <label htmlFor="register-username" className="text-sm font-medium text-surface-800">Tên đăng nhập</label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-surface-400">
              <User size={18} />
            </div>
            <input
              type="text"
              name="username"
              id="register-username"
              autoComplete="username"
              className="input-field pl-10"
              placeholder="Nhập username..."
              value={formData.username}
              onChange={handleChange}
              required
            />
          </div>
        </div>

        <div className="space-y-2">
          <label htmlFor="register-email" className="text-sm font-medium text-surface-800">Email</label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-surface-400">
              <Mail size={18} />
            </div>
            <input
              type="email"
              name="email"
              id="register-email"
              autoComplete="email"
              className="input-field pl-10"
              placeholder="email@example.com"
              value={formData.email}
              onChange={handleChange}
              required
            />
          </div>
        </div>

        <div className="space-y-2">
          <label htmlFor="register-password" className="text-sm font-medium text-surface-800">Mật khẩu</label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-surface-400">
              <KeyRound size={18} />
            </div>
            <input
              type="password"
              name="password"
              id="register-password"
              autoComplete="new-password"
              className="input-field pl-10"
              placeholder="••••••••"
              value={formData.password}
              onChange={handleChange}
              required
            />
          </div>
        </div>

        {role === 'admin' && (
          <div className="space-y-2 animate-fade-in">
            <label htmlFor="register-hotel" className="text-sm font-medium text-surface-800">Tên khách sạn / chi nhánh</label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-surface-400">
                <Hotel size={18} />
              </div>
              <input
                type="text"
                name="hotelName"
                id="register-hotel"
                autoComplete="organization"
                className="input-field pl-10"
                placeholder="VD: Hotel Hương Trà"
                value={formData.hotelName}
                onChange={handleChange}
                required={role === 'admin'}
              />
            </div>
          </div>
        )}

        {role === 'staff' && (
          <div className="space-y-2 animate-fade-in">
            <label htmlFor="register-invite" className="text-sm font-medium text-surface-800">Mã mời</label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-surface-400">
                <Hash size={18} />
              </div>
              <input
                type="text"
                name="inviteCode"
                id="register-invite"
                className="input-field pl-10 uppercase"
                placeholder="INV-XXXXXX"
                value={formData.inviteCode}
                onChange={handleChange}
                required={role === 'staff'}
              />
            </div>
            <p className="text-xs text-surface-500 mt-1">Mã mời có thời hạn 7 ngày do Admin cung cấp.</p>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="btn-primary mt-2 flex w-full items-center justify-center py-2.5"
        >
          {loading ? <Loader2 className="animate-spin" size={20} /> : 'Đăng ký ngay'}
        </button>
      </form>

      <div className="mt-6 text-center">
        <span className="text-surface-500 text-sm">Đã có tài khoản? </span>
        <Link to="/login" className="text-primary-600 hover:text-primary-700 font-medium text-sm transition-colors">
          Đăng nhập
        </Link>
      </div>
    </AuthLayout>
  );
}
