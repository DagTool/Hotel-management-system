import React, { useState, useEffect, useContext } from 'react';
import { Settings, AlertCircle, Trash2, Loader2 } from 'lucide-react';
import { AuthContext } from '../contexts/AuthContext';
import api from '../services/api';

export default function SettingsPage() {
  const { user, logout } = useContext(AuthContext);
  const [branchData, setBranchData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deletingHotel, setDeletingHotel] = useState(false);

  const fetchBranchSettings = async () => {
    try {
      const response = await api.get('/auth/branch');
      if (response.data.success) {
        setBranchData(response.data.data);
      } else {
        setError(response.data.message);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Lỗi kết nối máy chủ');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBranchSettings();
  }, []);

  const handleDeleteHotel = async () => {
    if (!window.confirm('Bạn có chắc chắn muốn xóa hoàn toàn khách sạn này? TẤT CẢ chi nhánh, nhân viên và dữ liệu liên quan sẽ bị xóa! Hành động này KHÔNG THỂ hoàn tác.')) {
      return;
    }
    
    const confirmText = window.prompt(`Để xác nhận, vui lòng gõ chữ "XOA" (viết hoa) vào ô bên dưới:`);
    if (confirmText !== 'XOA') {
      return;
    }

    setDeletingHotel(true);
    try {
      const response = await api.delete(`/auth/hotels/${user.hotel_id}`);
      if (response.data.success) {
        alert('Đã xóa khách sạn thành công. Hệ thống sẽ tiến hành đăng xuất.');
        logout();
      } else {
        alert(response.data.message);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Lỗi kết nối tới máy chủ');
    } finally {
      setDeletingHotel(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-full">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-surface-900 flex items-center">
          <Settings className="mr-3 text-primary-600" /> Cài đặt hệ thống
        </h1>
      </div>

      {error && (
        <div className="bg-danger-50 text-danger-600 p-4 rounded-xl flex items-center">
          <AlertCircle className="mr-2 h-5 w-5" />
          {error}
        </div>
      )}

      <div className="bg-white rounded-2xl shadow-sm border border-surface-200 overflow-hidden">
        <div className="p-6 border-b border-surface-200 bg-surface-50">
          <h2 className="text-lg font-semibold text-surface-900">Chi nhánh: {branchData?.name || 'Đang tải...'}</h2>
          <p className="text-surface-500 text-sm mt-1">Quản lý các thiết lập dành cho chi nhánh này.</p>
        </div>

        <div className="p-6 space-y-6">
          {/* Delete Hotel Section (Admin only) */}
          {user?.role === 'admin' && (
            <div>
              <h3 className="text-md font-semibold text-danger-600 mb-3 flex items-center">
                <Trash2 size={18} className="mr-2" /> Xóa khách sạn
              </h3>
              <p className="text-sm text-surface-500 mb-4">
                Hành động này sẽ xóa hoàn toàn khách sạn hiện tại, tất cả chi nhánh và dữ liệu nhân viên liên quan. Hành động này không thể hoàn tác!
              </p>
              <button
                onClick={handleDeleteHotel}
                disabled={deletingHotel}
                className="flex items-center px-4 py-2.5 bg-danger-50 text-danger-600 border border-danger-200 rounded-xl hover:bg-danger-100 hover:text-danger-700 transition-colors text-sm font-semibold disabled:opacity-70"
              >
                {deletingHotel ? <Loader2 size={16} className="animate-spin mr-2" /> : <Trash2 size={16} className="mr-2" />}
                Xóa khách sạn này
              </button>
            </div>
          )}

          {user?.role === 'admin' && <hr className="border-surface-200" />}

          {/* Other settings can go here */}
          <div>
            <h3 className="text-md font-semibold text-surface-800 mb-3">Thông tin khác</h3>
            <p className="text-sm text-surface-500 mb-4">Các tính năng cấu hình đang được phát triển...</p>
          </div>
        </div>
      </div>
    </div>
  );
}
