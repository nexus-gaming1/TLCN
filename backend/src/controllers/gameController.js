// src/controllers/gameController.js
const gameService = require('../services/gameService');
const gameAssignmentService = require('../services/gameAssignmentService');
const categoryController = require('./categoryController');
const asyncHandler = require('../utils/asyncHandler');

function sanitizeGameOutput(game) {
  if (!game || typeof game !== 'object') return game;
  const plain = typeof game.toJSON === 'function' ? game.toJSON() : { ...game };
  delete plain.cover_image_public_id;
  return plain;
}

class GameController {
  constructor(service = gameService, assignmentService = gameAssignmentService) {
    this.service = service;
    this.assignmentService = assignmentService;
  }

  getGames = asyncHandler(async (req, res) => {
    const { search, category_id, is_remote_supported, is_available } = req.query;

    // Chuẩn hóa kiểu dữ liệu từ chuỗi query params (Type Safety & Defensive Parsing)
    const filter = {
      search: search ? String(search).trim() : undefined,
      category_id: category_id && category_id !== 'all' ? Number(category_id) : undefined,
      is_remote_supported: is_remote_supported !== undefined && is_remote_supported !== 'all'
        ? (is_remote_supported === 'true' || is_remote_supported === true)
        : undefined,
      is_available: is_available !== undefined && is_available !== 'all'
        ? (is_available === 'true' || is_available === true)
        : undefined
    };

    const result = await this.service.getGames(filter);

    return res.json({
      status: 'success',
      data: Array.isArray(result.games) ? result.games.map(sanitizeGameOutput) : result.games,
      metrics: result.metrics,
      message: 'Lấy danh sách trò chơi thành công'
    });
  });

  /**
   * Lấy chi tiết trò chơi theo ID
   */
  getGameById = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const game = await this.service.getGameById(id);
    return res.json({
      status: 'success',
      data: sanitizeGameOutput(game),
      message: 'Lấy thông tin trò chơi thành công'
    });
  });

  /**
   * Thêm trò chơi mới (hỗ trợ cả JSON thuần lẫn multipart kèm ảnh bìa)
   */
  createGame = asyncHandler(async (req, res) => {
    const newGame = await this.service.createGame(req.body, req.file || null);
    return res.status(201).json({
      status: 'success',
      data: sanitizeGameOutput(newGame),
      message: 'Thêm trò chơi mới thành công'
    });
  });

  updateGame = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const updatedGame = await this.service.updateGame(id, req.body, req.file || null);
    return res.json({
      status: 'success',
      data: sanitizeGameOutput(updatedGame),
      message: 'Cập nhật trò chơi thành công'
    });
  });

  toggleAvailability = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const updatedGame = await this.service.toggleAvailability(id);
    return res.json({
      status: 'success',
      data: sanitizeGameOutput(updatedGame),
      message: `Đã ${updatedGame.is_available ? 'kích hoạt' : 'tạm ngưng'} trò chơi thành công`
    });
  });

  deleteGame = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const result = await this.service.deleteGame(id);
    return res.json({
      status: 'success',
      data: result,
      message: 'Xóa trò chơi thành công'
    });
  });


  restoreGame = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const result = await this.service.restoreGame(id);
    return res.json({
      status: 'success',
      data: result,
      message: 'Khôi phục trò chơi thành công'
    });
  });

  /**
   * Lấy số liệu KPI kho game
   */
  getMetrics = asyncHandler(async (req, res) => {
    const metrics = await this.service.getMetrics();
    return res.json({
      status: 'success',
      data: metrics,
      message: 'Lấy chỉ số KPI kho game thành công'
    });
  });

  // Ủy quyền sang CategoryController chuyên trách (đảm bảo Backward Compatibility)
  getCategories = categoryController.getCategories;
  createCategory = categoryController.createCategory;

  // =========================================================================
  // ADMIN: QUẢN LÝ LIÊN KẾT GAME - COMPUTER
  // =========================================================================

  getGameAssignments = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const data = await this.assignmentService.getGameAssignments(id);
    return res.json({
      status: 'success',
      data,
      message: 'Lấy danh sách liên kết máy tính thành công'
    });
  });

  assignComputers = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const result = await this.assignmentService.assignComputers(id, req.body);
    return res.json({
      status: 'success',
      data: result,
      message: result.preview
        ? 'Xem trước số lượng máy tính theo khu vực thành công'
        : `Đã liên kết ${result.assignedCount} máy tính với trò chơi`
    });
  });

  unassignComputer = asyncHandler(async (req, res) => {
    const { id, computerId } = req.params;
    const result = await this.assignmentService.unassignComputer(id, computerId);
    return res.json({
      status: 'success',
      data: result,
      message: 'Đã gỡ liên kết máy tính thành công'
    });
  });

  unassignComputers = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { computer_ids } = req.body || {};
    const result = await this.assignmentService.unassignComputers(id, computer_ids);
    return res.json({
      status: 'success',
      data: result,
      message: `Đã gỡ ${result.removedCount} liên kết máy tính thành công`
    });
  });

  // =========================================================================
  // CUSTOMER: DANH SÁCH GAME & MỞ GAME TRÊN COMPUTER ĐANG THUÊ
  // =========================================================================

  getCustomerGames = asyncHandler(async (req, res) => {
    const memberId = req.user?.member_id || req.user?.user_id || req.user?.id;
    const { search, category_id, scope } = req.query;
    const data = await this.assignmentService.getCustomerGames(memberId, { search, category_id, scope });
    return res.json({
      status: 'success',
      data,
      message: 'Lấy danh sách game cho khách hàng thành công'
    });
  });

  launchCustomerGame = asyncHandler(async (req, res) => {
    const memberId = req.user?.member_id || req.user?.user_id || req.user?.id;
    const { id } = req.params;
    const result = await this.assignmentService.launchCustomerGame(memberId, id);
    return res.json({
      status: 'success',
      data: result,
      message: result.message
    });
  });
}

const defaultInstance = new GameController();
defaultInstance.GameController = GameController;
module.exports = defaultInstance;
