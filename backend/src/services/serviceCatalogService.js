/*  nghiệp vụ:
   - Validations: Tên không rỗng; không trùng tên danh mục/món; price >= 0, stock_quantity >= 0
   - Dùng method adjustStock(quantity) trên instance của model ServiceItem.
   - Không cho phép xóa danh mục nếu đang chứa các món dịch vụ.
   - Hỗ trợ upload/thay thế/gỡ ảnh món dịch vụ trên Cloudinary kèm dọn ảnh rác an toàn.
*/
const serviceCatalogRepository = require('../repositories/serviceCatalogRepository');
const defaultMediaHelper = require('../config/cloudinary');
const {
  createHttpError,
  toBoolean,
  validateCreateItemPayload,
  validateUpdateItemName,
  validateUpdateCategoryId,
  applyItemPricingAndInventoryUpdates,
  buildUpdatedItemPayload,
  shouldCleanupOldImage,
  safeDeleteImage
} = require('./catalog/catalogItemHelper');

class ServiceCatalogService {
  constructor(repository = serviceCatalogRepository, mediaHelper = defaultMediaHelper) {
    this.repository = repository;
    this.mediaHelper = mediaHelper;
  }

  // --------------------- Service Category logic ------------------

  async getAllCategoriesWithItems() {
    try {
      return await this.repository.findAllCategoriesWithItems();
    } catch (error) {
      console.error('Lỗi khi lấy danh sách danh mục dịch vụ:', error);
      throw error;
    }
  }

  async getCategoryById(categoryId) {
    try {
      const category = await this.repository.findCategoryById(categoryId, true);
      if (!category) {
        throw createHttpError('Không tìm thấy danh mục dịch vụ', 404);
      }
      return category;
    } catch (error) {
      console.error('Lỗi khi lấy thông tin danh mục:', error);
      throw error;
    }
  }

  async createCategory({ name }) {
    try {
      if (!name || !name.trim()) {
        throw createHttpError('Tên danh mục không được để trống', 400);
      }

      const existing = await this.repository.findCategoryByName(name.trim());
      if (existing) {
        throw createHttpError('Tên danh mục đã tồn tại trong hệ thống', 409);
      }

      return await this.repository.createCategory({ name: name.trim() });
    } catch (error) {
      console.error('Lỗi khi tạo danh mục mới:', error);
      throw error;
    }
  }

  async updateCategory(categoryId, { name }) {
    try {
      if (!name || !name.trim()) {
        throw createHttpError('Tên danh mục không được để trống', 400);
      }

      const category = await this.repository.findCategoryById(categoryId);
      if (!category) {
        throw createHttpError('Không tìm thấy danh mục để cập nhật', 404);
      }

      const existing = await this.repository.findCategoryByName(name.trim());
      if (existing && existing.category_id !== Number.parseInt(categoryId, 10)) {
        throw createHttpError('Tên danh mục đã trùng với một danh mục khác', 409);
      }

      return await this.repository.updateCategory(category, { name: name.trim() });
    } catch (error) {
      console.error('Lỗi khi cập nhật danh mục:', error);
      throw error;
    }
  }

  async deleteCategory(categoryId) {
    try {
      const category = await this.repository.findCategoryById(categoryId);
      if (!category) {
        throw createHttpError('Không tìm thấy danh mục để xóa', 404);
      }

      const itemCount = await this.repository.countItemsByCategoryId(categoryId);
      if (itemCount > 0) {
        throw createHttpError(
          `Không thể xóa danh mục đang chứa ${itemCount} món dịch vụ. Vui lòng chuyển hoặc xóa các món dịch vụ trước.`,
          400
        );
      }

      await this.repository.deleteCategory(categoryId);
      return true;
    } catch (error) {
      console.error('Lỗi khi xóa danh mục:', error);
      throw error;
    }
  }

  // --------------------- Service Item logic ------------------

  async getAllItems(filter = {}) {
    try {
      return await this.repository.findAllItems(filter);
    } catch (error) {
      console.error('Lỗi khi lấy danh sách món dịch vụ:', error);
      throw error;
    }
  }

  async getItemById(itemId) {
    try {
      const item = await this.repository.findItemById(itemId);
      if (!item) {
        throw createHttpError('Không tìm thấy món dịch vụ', 404);
      }
      return item;
    } catch (error) {
      console.error('Lỗi khi lấy chi tiết món dịch vụ:', error);
      throw error;
    }
  }

  // Tạo món dịch vụ mới (hỗ trợ cả JSON thuần và multipart kèm ảnh)
  async createItem(data = {}, imageFile = null) {
    let uploadedMedia = null;
    try {
      const normalized = validateCreateItemPayload(data);

      const category = await this.repository.findCategoryById(normalized.category_id);
      if (!category) {
        throw createHttpError('Danh mục dịch vụ được chọn không tồn tại', 404);
      }

      const existing = await this.repository.findItemByName(normalized.name);
      if (existing) {
        throw createHttpError('Tên món dịch vụ đã tồn tại trong hệ thống', 409);
      }

      if (imageFile?.buffer) {
        uploadedMedia = await this.mediaHelper.uploadMenuItemImage(imageFile.buffer);
      }

      return await this.repository.createItem({
        ...normalized,
        image_url: uploadedMedia ? uploadedMedia.image_url : null,
        image_public_id: uploadedMedia ? uploadedMedia.image_public_id : null
      });
    } catch (error) {
      if (uploadedMedia?.image_public_id) {
        await safeDeleteImage(this.mediaHelper, uploadedMedia.image_public_id);
      }
      console.error('Lỗi khi tạo món dịch vụ:', error);
      throw error;
    }
  }

  // Cập nhật thông tin món dịch vụ (hỗ trợ thay ảnh mới hoặc gỡ ảnh cũ bằng remove_image)
  async updateItem(itemId, updateData = {}, imageFile = null) {
    let uploadedMedia = null;
    try {
      const item = await this.repository.findItemById(itemId);
      if (!item) {
        throw createHttpError('Không tìm thấy món dịch vụ để cập nhật', 404);
      }

      const oldPublicId = item.image_public_id || null;
      const shouldRemoveImage = toBoolean(updateData.remove_image, false);

      if (updateData.name !== undefined) {
        item.name = await validateUpdateItemName(this.repository, updateData.name, itemId);
      }
      if (updateData.category_id !== undefined) {
        item.category_id = await validateUpdateCategoryId(this.repository, updateData.category_id);
      }
      applyItemPricingAndInventoryUpdates(item, updateData);

      if (imageFile?.buffer) {
        uploadedMedia = await this.mediaHelper.uploadMenuItemImage(imageFile.buffer);
      }

      const updatePayload = buildUpdatedItemPayload(item, uploadedMedia, shouldRemoveImage);
      const updated = await this.repository.updateItem(item, updatePayload);

      if (shouldCleanupOldImage(oldPublicId, uploadedMedia, shouldRemoveImage)) {
        await safeDeleteImage(this.mediaHelper, oldPublicId);
      }
      return updated;
    } catch (error) {
      if (uploadedMedia?.image_public_id) {
        await safeDeleteImage(this.mediaHelper, uploadedMedia.image_public_id);
      }
      console.error('Lỗi khi cập nhật món dịch vụ:', error);
      throw error;
    }
  }

  // Hàm tăng giảm số lượng kho (dành cho nhập hàng hoặc xuất bán)
  async adjustStock(itemId, { quantity }) {
    try {
      const item = await this.repository.findItemById(itemId);
      if (!item) {
        throw createHttpError('Không tìm thấy món dịch vụ', 404);
      }
      if (!item.track_inventory) {
        throw createHttpError(
          'Món chế biến không quản lý số lượng tồn kho. Vui lòng bật/tắt trạng thái phục vụ thay thế.',
          400
        );
      }

      const adjQty = Number.parseInt(quantity, 10);
      if (Number.isNaN(adjQty)) {
        throw createHttpError('Số lượng thay đổi tồn kho không hợp lệ', 400);
      }

      const newStock = item.stock_quantity + adjQty;
      if (newStock < 0) {
        throw createHttpError(
          `Tồn kho không đủ để xuất (Hiện có: ${item.stock_quantity}, Cần xuất: ${Math.abs(adjQty)})`,
          400
        );
      }
      // Chỉ điều chỉnh tồn kho, không tự động ghi đè cờ bật/tắt thủ công is_available
      await item.adjustStock(adjQty);
      return item;
    } catch (error) {
      console.error('Lỗi khi điều chỉnh tồn kho:', error);
      throw error;
    }
  }

  // Xóa món dịch vụ (dọn ảnh trên Cloudinary sau khi xóa DB thành công)
  async deleteItem(itemId) {
    try {
      const item = await this.repository.findItemById(itemId);
      if (!item) {
        throw createHttpError('Không tìm thấy món dịch vụ để xóa', 404);
      }

      const oldPublicId = item.image_public_id || null;
      await this.repository.deleteItem(itemId);

      if (oldPublicId) {
        await safeDeleteImage(this.mediaHelper, oldPublicId);
      }
      return true;
    } catch (error) {
      console.error('Lỗi khi xóa món dịch vụ:', error);
      throw error;
    }
  }
}

module.exports = new ServiceCatalogService();
module.exports.ServiceCatalogService = ServiceCatalogService;