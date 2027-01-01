import { apiClient } from './client';

const CUSTOMER_TXN_QUERY_KEYS = [
  'page',
  'limit',
  'category',
  'type',
  'paymentMethod',
  'status',
  'startDate',
  'endDate',
];

/**
 * TransactionService (Frontend API Client)
 * Connects frontend features STRICTLY to /api/transactions backend endpoint.
 */
class TransactionService {
  /**
   * Lấy lịch sử nạp tiền & biến động ví của chính hội viên đang đăng nhập (chống IDOR: không gửi memberId/used_by/search)
   */
  async getMyTransactions(params = {}) {
    try {
      const searchParams = new URLSearchParams();
      for (const key of CUSTOMER_TXN_QUERY_KEYS) {
        const value = params[key];
        if (value !== undefined && value !== null) {
          const text = String(value).trim();
          if (text && text.toLowerCase() !== 'all') {
            searchParams.append(key, text);
          }
        }
      }

      const qs = searchParams.toString();
      const endpoint = qs ? `/transactions/my-transactions?${qs}` : '/transactions/my-transactions';
      const response = await apiClient.get(endpoint);

      return {
        items: Array.isArray(response?.data) ? response.data : [],
        pagination: response?.pagination || {
          page: 1,
          limit: 10,
          totalItems: 0,
          totalPages: 0,
        },
        summary: response?.summary || {
          totalTopUp: 0,
          totalWalletSpent: 0,
          totalDirectSpent: 0,
          totalRefunded: 0,
          totalCount: 0,
        },
      };
    } catch (error) {
      console.error('Lỗi khi tải lịch sử ví từ /api/transactions/my-transactions:', error);
      throw error;
    }
  }

  /**
   * Lấy tất cả giao dịch tài chính & metrics từ CSDL MySQL
   */
  async getTransactions(params = {}) {
    try {
      const response = await apiClient.get('/transactions', { params });
      if (response && response.status === 'success') {
        const transactionsList = Array.isArray(response.data) ? response.data : [];
        return {
          transactions: transactionsList,
          total: response.total || 0,
          page: response.page || 1,
          totalPages: response.totalPages || 1,
          metrics: response.metrics || null,
        };
      }
      return { transactions: [], metrics: null, total: 0, page: 1, totalPages: 1 };
    } catch (error) {
      console.error('Lỗi khi tải giao dịch từ backend API /api/transactions:', error);
      throw error;
    }
  }

  /**
   * Nạp tiền tại quầy cho hội viên
   */
  async createTopUp(data) {
    try {
      const response = await apiClient.post('/transactions/topup', data);
      return response.data;
    } catch (error) {
      console.error('Lỗi khi tạo giao dịch nạp tiền tại quầy:', error);
      throw error;
    }
  }

  /**
   * Rút tiền tại quầy cho hội viên
   */
  async createWithdraw(data) {
    try {
      const response = await apiClient.post('/transactions/withdraw', data);
      return response.data;
    } catch (error) {
      console.error('Lỗi khi tạo giao dịch rút tiền tại quầy:', error);
      throw error;
    }
  }

  /**
   * Tặng tiền miễn phí cho hội viên
   */
  async createBonusTopUp(data) {
    try {
      const response = await apiClient.post('/transactions/bonus-topup', data);
      return response.data;
    } catch (error) {
      console.error('Lỗi khi tặng tiền miễn phí:', error);
      throw error;
    }
  }

  /**
   * Trừ tiền miễn phí của hội viên
   */
  async createBonusWithdraw(data) {
    try {
      const response = await apiClient.post('/transactions/bonus-withdraw', data);
      return response.data;
    } catch (error) {
      console.error('Lỗi khi trừ tiền miễn phí:', error);
      throw error;
    }
  }

  /**
   * Hoàn tiền giao dịch
   */
  async refundTransaction(id, reason) {
    try {
      const response = await apiClient.post(`/transactions/${id}/refund`, { reason });
      return response.data;
    } catch (error) {
      console.error('Lỗi khi hoàn tiền giao dịch:', error);
      throw error;
    }
  }
}

export default new TransactionService();
