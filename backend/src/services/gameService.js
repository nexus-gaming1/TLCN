// src/services/gameService.js
const gameRepository = require('../repositories/gameRepository');
const categoryService = require('./categoryService');
const defaultMediaHelper = require('../config/cloudinary');
const { ValidationError, NotFoundError, ConflictError } = require('../utils/errors');
const {
  parseBooleanField,
  validateCreateGamePayload,
  validateUpdateGameFields,
  buildUpdateGamePayload,
  safeDeleteGameCover
} = require('./gameMediaHelper');

class GameService {
  constructor(repository = gameRepository, catService, mediaHelper = defaultMediaHelper) {
    this.repository = repository;
    this.mediaHelper = mediaHelper;
    if (catService) {
      this.categoryService = catService;
    } else if (
      repository &&
      repository !== gameRepository &&
      typeof repository.findCategoryById === 'function'
    ) {
      this.categoryService = new categoryService.CategoryService(repository);
    } else {
      this.categoryService = categoryService;
    }
  }

  /**
   * Helper kiểm tra tính hợp lệ của ID (Tuân thủ DRY)
   */
  _validateId(id, entityName = 'game') {
    const parsedId = Number(id);
    if (!Number.isInteger(parsedId) || parsedId <= 0) {
      throw new ValidationError(`ID ${entityName} không hợp lệ`);
    }
    return parsedId;
  }

  /**
   * Lấy danh sách games kèm filter và metrics
   */
  async getGames(filter = {}) {
    const games = await this.repository.findAll(filter);
    const metrics = await this.repository.getMetrics();
    return {
      games,
      metrics
    };
  }

  /**
   * Lấy chi tiết game theo ID
   */
  async getGameById(id) {
    const parsedId = this._validateId(id, 'game');
    const game = await this.repository.findById(parsedId);
    if (!game) {
      throw new NotFoundError(`Không tìm thấy game với ID: ${parsedId}`);
    }
    return game;
  }

  async _persistCreatedGame(normalized, uploadedMedia, transaction) {
    const newGame = await this.repository.create(
      {
        name: normalized.name,
        category_id: normalized.category_id,
        cover_image_url: uploadedMedia ? uploadedMedia.image_url : normalized.cover_image_url,
        cover_image_public_id: uploadedMedia ? uploadedMedia.image_public_id : null,
        executable_path: normalized.executable_path,
        is_remote_supported: normalized.is_remote_supported,
        is_available: normalized.is_available
      },
      { transaction }
    );

    if (Array.isArray(normalized.computer_ids) && normalized.computer_ids.length > 0) {
      await this.repository.setComputersForGame(newGame.game_id, normalized.computer_ids, {
        transaction
      });
    }

    return await this.repository.findById(newGame.game_id, false, { transaction });
  }

  async _persistUpdatedGame(parsedId, options, transaction) {
    const { data, parsedComputerIds, uploadedMedia, shouldRemoveCover } = options;
    const game = await this.repository.findById(parsedId, false, { transaction });
    if (!game) {
      throw new NotFoundError(`Không tìm thấy game với ID: ${parsedId}`);
    }

    const oldPublicId = game.cover_image_public_id || null;
    const built = buildUpdateGamePayload(data, game, uploadedMedia, shouldRemoveCover);

    await this.repository.update(game, built.updatePayload, { transaction });

    if (Array.isArray(parsedComputerIds)) {
      await this.repository.setComputersForGame(parsedId, parsedComputerIds, { transaction });
    }

    const updatedGame = await this.repository.findById(parsedId, false, { transaction });
    return { updatedGame, oldPublicId, shouldCleanupOld: built.shouldCleanupOld };
  }

  /**
   * Tạo game mới (hỗ trợ cả JSON URL/Base64 cũ và multipart Cloudinary kèm rollback ảnh rác)
   */
  async createGame(data, imageFile = null) {
    const normalized = validateCreateGamePayload(data);

    // Xác thực thể loại & trùng tên TRƯỚC khi upload ảnh lên Cloudinary
    await this.categoryService.getCategoryById(normalized.category_id);

    const existingGame = await this.repository.findByName(normalized.name);
    if (existingGame) {
      throw new ConflictError(`Game với tên "${normalized.name}" đã tồn tại trong hệ thống`);
    }

    let uploadedMedia = null;
    try {
      if (imageFile?.buffer) {
        uploadedMedia = await this.mediaHelper.uploadGameCoverImage(imageFile.buffer);
      }

      return await this.repository.runInTransaction((transaction) =>
        this._persistCreatedGame(normalized, uploadedMedia, transaction)
      );
    } catch (error) {
      if (uploadedMedia?.image_public_id) {
        await safeDeleteGameCover(this.mediaHelper, uploadedMedia.image_public_id);
      }
      throw error;
    }
  }

  /**
   * Cập nhật thông tin game (hỗ trợ thay ảnh Cloudinary / remove_cover_image, chỉ xóa ảnh cũ sau khi commit)
   */
  async updateGame(id, data, imageFile = null) {
    const parsedId = this._validateId(id, 'game');
    const parsedComputerIds = await validateUpdateGameFields(
      this.repository,
      this.categoryService,
      parsedId,
      data
    );

    const existingBeforeUpload = await this.repository.findById(parsedId);
    if (!existingBeforeUpload) {
      throw new NotFoundError(`Không tìm thấy game với ID: ${parsedId}`);
    }

    const shouldRemoveCover = parseBooleanField(data?.remove_cover_image, false);
    let uploadedMedia = null;
    try {
      if (imageFile?.buffer) {
        uploadedMedia = await this.mediaHelper.uploadGameCoverImage(imageFile.buffer);
      }

      const { updatedGame, oldPublicId, shouldCleanupOld } = await this.repository.runInTransaction(
        (transaction) =>
          this._persistUpdatedGame(
            parsedId,
            { data, parsedComputerIds, uploadedMedia, shouldRemoveCover },
            transaction
          )
      );

      if (shouldCleanupOld && oldPublicId) {
        await safeDeleteGameCover(this.mediaHelper, oldPublicId);
      }

      return updatedGame;
    } catch (error) {
      if (uploadedMedia?.image_public_id) {
        await safeDeleteGameCover(this.mediaHelper, uploadedMedia.image_public_id);
      }
      throw error;
    }
  }

  /**
   * Bật/Tắt trạng thái hoạt động của game
   */
  async toggleAvailability(id) {
    const parsedId = this._validateId(id, 'game');
    const game = await this.repository.findById(parsedId);
    if (!game) {
      throw new NotFoundError(`Không tìm thấy game với ID: ${parsedId}`);
    }

    const nextStatus = !game.is_available;
    await this.repository.update(game, { is_available: nextStatus });

    return await this.repository.findById(parsedId);
  }

  /**
   * Xóa mềm game khỏi thư viện (Soft Delete — KHÔNG xóa ảnh Cloudinary để bảo toàn cho restoreGame)
   */
  async deleteGame(id) {
    const parsedId = this._validateId(id, 'game');
    const game = await this.repository.findById(parsedId);
    if (!game) {
      throw new NotFoundError(`Không tìm thấy game với ID: ${parsedId}`);
    }

    await this.repository.delete(parsedId);
    return { success: true, game_id: parsedId, message: 'Đã xóa trò chơi thành công' };
  }

  /**
   * Khôi phục game đã bị xóa mềm (Restore)
   */
  async restoreGame(id) {
    const parsedId = this._validateId(id, 'game');
    const game = await this.repository.findById(parsedId, true);
    if (!game) {
      throw new NotFoundError(`Không tìm thấy game với ID: ${parsedId}`);
    }

    await this.repository.restore(parsedId);
    return { success: true, game_id: parsedId, message: 'Đã khôi phục trò chơi thành công' };
  }

  /**
   * Lấy danh sách thể loại game (Ủy quyền CategoryService)
   */
  async getCategories(options = {}) {
    return await this.categoryService.getCategories(options);
  }

  /**
   * Tạo thể loại game mới (Ủy quyền CategoryService)
   */
  async createCategory(data, options = {}) {
    return await this.categoryService.createCategory(data, options);
  }

  /**
   * Lấy KPI metrics
   */
  async getMetrics() {
    return await this.repository.getMetrics();
  }
}

const defaultInstance = new GameService();
defaultInstance.GameService = GameService;
module.exports = defaultInstance;