const reportService = require('../services/reportService');

class ReportController {
  constructor(service = reportService) {
    this.reportService = service;
  }

  // GET /api/reports/revenue?days=7 hoặc ?startDate=...&endDate=...
  async getRevenueReport(req, res, next) {
    try {
      const { days, startDate, endDate } = req.query;
      const data = await this.reportService.getRevenueReport(days, startDate, endDate);

      return res.json({
        status: 'success',
        data,
        message: 'Lấy báo cáo thống kê doanh thu thành công'
      });
    } catch (error) {
      return next(error);
    }
  }

  // GET /api/reports/details?tab=all&startDate=...&endDate=...
  async getDetailedReport(req, res, next) {
    try {
      const data = await this.reportService.getDetailedReport(req.query);

      return res.json({
        status: 'success',
        data,
        message: 'Lấy báo cáo tài chính chi tiết thành công'
      });
    } catch (error) {
      return next(error);
    }
  }

  // GET /api/reports/revenue/export?days=7&sections=overview,revenue,items,wallets,operations
  async exportRevenueReport(req, res, next) {
    try {
      const { days, startDate, endDate, sections, preset } = req.query;
      const { workbook, summary } = await this.reportService.exportRevenueExcel(
        days,
        startDate,
        endDate,
        sections,
        preset
      );

      const filename = `Bao_Cao_Doanh_Thu_NEXUS_${summary.startDate}_den_${summary.endDate}.xlsx`;

      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');

      await workbook.xlsx.write(res);
      res.end();
      return undefined;
    } catch (error) {
      if (res.headersSent || res.destroyed) {
        if (!res.destroyed) res.destroy(error);
        return undefined;
      }
      res.removeHeader('Content-Type');
      res.removeHeader('Content-Disposition');
      res.removeHeader('Access-Control-Expose-Headers');
      return next(error);
    }
  }
}

module.exports = new ReportController();
module.exports.ReportController = ReportController;