import { apiClient } from './client';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  import.meta.env.VITE_API_URL ||
  'http://localhost:3001/api';

const OPTIONAL_QUERY_KEYS = [
  'tab',
  'preset',
  'page',
  'ordersPage',
  'comboOrdersPage',
  'orderKind',
  'limit',
  'category',
  'paymentMethod',
  'walletType',
  'movementType',
  'search',
  'realPage',
  'bonusPage',
  'supportType',
  'supportStatus',
  'supportPage',
  'feedbackPage',
  'refundPage',
  'sections'
];

export function normalizeDateTimeParam(rawValue, isEnd = false) {
  if (!rawValue) return '';
  const clean = String(rawValue).trim().replace(' ', 'T');
  if (clean.length === 10) {
    return `${clean}T${isEnd ? '23:59:59' : '00:00:00'}`;
  }
  if (clean.length === 16) {
    return `${clean}:${isEnd ? '59' : '00'}`;
  }
  return clean.slice(0, 19);
}

function extractFilenameFromDisposition(disposition, fallbackFilename) {
  if (!disposition) return fallbackFilename;
  const segments = String(disposition).split(';');
  for (const segment of segments) {
    const trimmed = segment.trim();
    const lower = trimmed.toLowerCase();
    if (lower.startsWith('filename=')) {
      const rawName = trimmed.slice('filename='.length).trim();
      const unquoted = rawName.replaceAll('"', '').replaceAll("'", '').trim();
      if (unquoted) return unquoted;
    }
  }
  return fallbackFilename;
}

class ReportService {
  buildQueryParams(params = 7) {
    const query = new URLSearchParams();
    if (typeof params !== 'object' || params === null) {
      if (params) query.set('days', String(params));
      return query.toString();
    }

    if (params.startDate && params.endDate) {
      query.set('startDate', normalizeDateTimeParam(params.startDate, false));
      query.set('endDate', normalizeDateTimeParam(params.endDate, true));
    } else if (params.days) {
      query.set('days', String(params.days));
    }

    for (const key of OPTIONAL_QUERY_KEYS) {
      const val = params[key];
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        query.set(key, String(val).trim());
      }
    }

    return query.toString();
  }

  async getRevenueReport(params = 7) {
    const qs = this.buildQueryParams(params);
    const response = await apiClient.get(`/reports/revenue?${qs}`);
    if (response && response.status === 'success') {
      return response.data;
    }
    return null;
  }

  async getDetailedReport(params = {}) {
    const qs = this.buildQueryParams(params);
    const response = await apiClient.get(`/reports/details?${qs}`);
    if (response && response.status === 'success') {
      return response.data;
    }
    return null;
  }

  async exportRevenueExcel(params = 7, signal) {
    const token = apiClient.getToken();
    const qs = this.buildQueryParams(params);
    const response = await fetch(`${API_BASE_URL}/reports/revenue/export?${qs}`, {
      method: 'GET',
      signal,
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });

    if (!response.ok) {
      let errMessage = `Xuất báo cáo thất bại (Mã lỗi: ${response.status})`;
      try {
        const errJson = await response.json();
        if (errJson?.message) errMessage = errJson.message;
      } catch {
        // Bỏ qua nếu response lỗi không phải JSON
      }
      throw new Error(errMessage);
    }

    const startTag =
      typeof params === 'object' && params?.startDate
        ? String(params.startDate).slice(0, 10)
        : String(params);
    const endTag =
      typeof params === 'object' && params?.endDate
        ? String(params.endDate).slice(0, 10)
        : 'ngay';
    const fallbackFilename = `Bao_Cao_Doanh_Thu_NEXUS_${startTag}_den_${endTag}.xlsx`;
    const disposition = response.headers.get('Content-Disposition');
    const filename = extractFilenameFromDisposition(disposition, fallbackFilename);
    const blob = await response.blob();
    return { blob, filename };
  }
}

export default new ReportService();