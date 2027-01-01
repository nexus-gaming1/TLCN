import { apiClient } from './client';

/**
 * Chuẩn hóa payload tạo/cập nhật Game:
 * - Có tệp ảnh mới -> FormData (field 'cover_image', boolean dạng chuỗi, computer_ids dạng JSON string).
 * - Đánh dấu gỡ ảnh cũ -> JSON gửi remove_cover_image: 'true' và không gửi đè cover_image_url.
 * - Trường hợp còn lại -> JSON thuần giữ tương thích URL ngoài/ảnh cũ.
 */
export function buildGameSubmitPayload(
  formData,
  { coverImageFile = null, removeCoverImage = false } = {}
) {
  const baseFields = {
    name: String(formData.name || '').trim(),
    category_id: Number(formData.category_id),
    executable_path: String(formData.executable_path || '').trim(),
    is_remote_supported: Boolean(formData.is_remote_supported),
    is_available: Boolean(formData.is_available),
  };

  if (coverImageFile) {
    const fd = new FormData();
    fd.append('name', baseFields.name);
    fd.append('category_id', String(baseFields.category_id));
    fd.append('executable_path', baseFields.executable_path);
    fd.append('is_remote_supported', String(baseFields.is_remote_supported));
    fd.append('is_available', String(baseFields.is_available));
    if (Array.isArray(formData.computer_ids)) {
      fd.append('computer_ids', JSON.stringify(formData.computer_ids));
    }
    fd.append('cover_image', coverImageFile);
    return fd;
  }

  const jsonPayload = { ...baseFields };
  if (Array.isArray(formData.computer_ids)) {
    jsonPayload.computer_ids = formData.computer_ids;
  }
  if (removeCoverImage) {
    jsonPayload.remove_cover_image = 'true';
  } else {
    jsonPayload.cover_image_url = String(formData.cover_image_url || '').trim();
  }
  return jsonPayload;
}

class GameService {
  /**
   * Lấy danh sách game và số liệu KPI
   */
  async getGames(params = {}) {
    try {
      const query = new URLSearchParams();
      if (params.search) query.append('search', params.search);
      if (params.category_id && params.category_id !== 'all')
        query.append('category_id', params.category_id);
      if (params.is_remote_supported !== undefined && params.is_remote_supported !== 'all') {
        query.append('is_remote_supported', params.is_remote_supported);
      }
      if (params.is_available !== undefined && params.is_available !== 'all') {
        query.append('is_available', params.is_available);
      }

      const queryString = query.toString() ? `?${query.toString()}` : '';
      const response = await apiClient.get(`/games${queryString}`);

      return {
        games: response?.data || [],
        metrics: response?.metrics || null,
      };
    } catch (error) {
      console.error('Lỗi khi tải danh sách game:', error);
      throw error;
    }
  }

  /**
   * Lấy chi tiết game theo ID
   */
  async getGameById(id) {
    try {
      const response = await apiClient.get(`/games/${id}`);
      return response?.data || null;
    } catch (error) {
      console.error(`Lỗi khi tải chi tiết game #${id}:`, error);
      throw error;
    }
  }

  /**
   * Tạo game mới
   */
  async createGame(data) {
    try {
      const response = await apiClient.post('/games', data);
      return response?.data || null;
    } catch (error) {
      console.error('Lỗi khi tạo game mới:', error);
      throw error;
    }
  }

  /**
   * Cập nhật thông tin game
   */
  async updateGame(id, data) {
    try {
      const response = await apiClient.put(`/games/${id}`, data);
      return response?.data || null;
    } catch (error) {
      console.error(`Lỗi khi cập nhật game #${id}:`, error);
      throw error;
    }
  }

  /**
   * Bật/Tắt trạng thái hoạt động của game
   */
  async toggleAvailability(id) {
    try {
      const response = await apiClient.patch(`/games/${id}/toggle`, {});
      return response?.data || null;
    } catch (error) {
      console.error(`Lỗi khi đổi trạng thái game #${id}:`, error);
      throw error;
    }
  }

  /**
   * Xóa mềm game khỏi kho (Soft Delete)
   */
  async deleteGame(id) {
    try {
      const response = await apiClient.delete(`/games/${id}`);
      return response;
    } catch (error) {
      console.error(`Lỗi khi xóa game #${id}:`, error);
      throw error;
    }
  }

  /**
   * Khôi phục game đã bị xóa mềm (Restore)
   */
  async restoreGame(id) {
    try {
      const response = await apiClient.patch(`/games/${id}/restore`, {});
      return response?.data || null;
    } catch (error) {
      console.error(`Lỗi khi khôi phục game #${id}:`, error);
      throw error;
    }
  }

  /**
   * Lấy danh mục thể loại game
   */
  async getCategories() {
    try {
      const response = await apiClient.get('/games/categories');
      return response?.data || [];
    } catch (error) {
      console.error('Lỗi khi tải danh mục game:', error);
      throw error;
    }
  }

  /**
   * Tạo thể loại game mới
   */
  async createCategory(name) {
    try {
      const response = await apiClient.post('/games/categories', { name });
      return response?.data || null;
    } catch (error) {
      console.error('Lỗi khi tạo thể loại game mới:', error);
      throw error;
    }
  }

  /**
   * Lấy số liệu metrics
   */
  async getMetrics() {
    try {
      const response = await apiClient.get('/games/metrics');
      return response?.data || null;
    } catch (error) {
      console.error('Lỗi khi tải metrics game:', error);
      throw error;
    }
  }

  /**
   * ADMIN: Lấy danh sách máy tính đã liên kết / có thể liên kết với game
   */
  async getGameAssignments(gameId) {
    const response = await apiClient.get(`/games/${gameId}/computers`);
    return (
      response?.data || { game: null, assignedComputers: [], availableComputers: [], zones: [] }
    );
  }

  /**
   * ADMIN: Liên kết máy tính với game (single, batch, zone, all)
   */
  async assignComputers(gameId, payload) {
    const response = await apiClient.post(`/games/${gameId}/computers`, payload);
    return response?.data || null;
  }

  /**
   * ADMIN: Gỡ liên kết 1 máy tính khỏi game
   */
  async unassignComputer(gameId, computerId) {
    const response = await apiClient.delete(`/games/${gameId}/computers/${computerId}`);
    return response?.data || null;
  }

  /**
   * ADMIN: Gỡ liên kết nhiều máy tính khỏi game
   */
  async unassignComputers(gameId, computerIds) {
    const response = await apiClient.request(`/games/${gameId}/computers`, {
      method: 'DELETE',
      body: JSON.stringify({ computer_ids: computerIds }),
    });
    return response?.data || null;
  }

  /**
   * CUSTOMER: Lấy danh sách game theo trạng thái thuê máy & thể loại
   */
  async getCustomerGames(params = {}) {
    const response = await apiClient.get('/games/customer/catalog', { params });
    return response?.data || { games: [], categories: [], sessionContext: null };
  }

  /**
   * CUSTOMER: Yêu cầu mở game trên máy tính đang thuê
   */
  async launchCustomerGame(gameId) {
    const response = await apiClient.post(`/games/customer/${gameId}/launch`, {});
    return response?.data || response;
  }
}

export default new GameService();
