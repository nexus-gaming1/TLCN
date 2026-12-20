const db = require('../models');
const { Op } = require('sequelize');


 // OrderRepository - Đảm nhiệm toàn bộ thao tác truy vấn CSDL cho ServiceOrder, ServiceOrderItem
 //Tuân thủ Dependency Inversion (DIP) & Repository Pattern
class OrderRepository {
  constructor(models = db) {
    this.models = models;
    this.sequelize = models.sequelize;
  }

  
// Mở Managed Transaction đảm bảo tính toàn vẹn dữ liệu ACID
  async runInTransaction(callback) {
    return await this.sequelize.transaction(callback);
  }

  
  // Tìm hội viên kèm Khóa bi quan (SELECT ... FOR UPDATE) và lấy đủ status, is_deleted để chặn tài khoản khóa/xóa
  findMemberByIdWithLock(memberId, transaction) {
    return this.models.Member.findByPk(memberId, {
      lock: transaction?.LOCK ? transaction.LOCK.UPDATE : true,
      transaction,
      include: [
        {
          model: this.models.User,
          as: 'userInfo',
          attributes: ['user_id', 'username', 'full_name', 'status', 'is_deleted']
        }
      ]
    });
  }

  //Tìm danh sách món ăn kèm Khóa bi quan (SELECT ... FOR UPDATE)
  // Chống lỗi bán quá tồn kho
  async findItemsByIdsWithLock(itemIds, transaction) {
    return await this.models.ServiceItem.findAll({
      where: {
        service_item_id: { [Op.in]: itemIds }
      },
      lock: transaction?.LOCK ? transaction.LOCK.UPDATE : true,
      transaction
    });
  }

  //Tạo bản ghi đơn hàng mới (ServiceOrder)
  async createOrder(orderData, options = {}) {
    return await this.models.ServiceOrder.create(orderData, options);
  }

  //Tạo hàng loạt chi tiết món trong đơn (ServiceOrderItem) với snapshot giá
  async bulkCreateOrderItems(itemsData, options = {}) {
    return await this.models.ServiceOrderItem.bulkCreate(itemsData, options);
  }

  //Tạo giao dịch tài chính ghi vào sổ (FinancialTransaction)
  async createFinancialTransaction(txData, options = {}) {
    return await this.models.FinancialTransaction.create(txData, options);
  }

  //Tìm đơn hàng theo ID kèm chi tiết món ăn, người đặt và nhân viên xử lý
  async findOrderById(orderId, options = {}) {
    return await this.models.ServiceOrder.findByPk(orderId, {
      include: [
        {
          model: this.models.ServiceOrderItem,
          as: 'orderItems',
          include: [
            {
              model: this.models.ServiceItem,
              as: 'serviceItem',
              attributes: ['service_item_id', 'track_inventory']
            }
          ]
        },
        {
          model: this.models.Member,
          as: 'member',
          include: [
            {
              model: this.models.User,
              as: 'userInfo',
              attributes: ['user_id', 'username', 'full_name']
            }
          ]
        },
        {
          model: this.models.User,
          as: 'processedBy',
          attributes: ['user_id', 'username', 'full_name', 'role']
        },
        {
          model: this.models.FinancialTransaction,
          as: 'transactions',
          required: false
        },
        {
          model: this.models.ComboPackage,
          as: 'comboPackage',
          attributes: ['combo_id', 'name'],
          required: false
        }
      ],
      ...options
    });
  }

  //Tìm đơn hàng theo ID kèm Lock để phục vụ cập nhật trạng thái / hủy đơn
  async findOrderByIdWithLock(orderId, transaction) {
    return await this.models.ServiceOrder.findByPk(orderId, {
      lock: transaction?.LOCK ? transaction.LOCK.UPDATE : true,
      transaction,
      include: [
        {
          model: this.models.ServiceOrderItem,
          as: 'orderItems'
        },
        {
          model: this.models.FinancialTransaction,
          as: 'transactions',
          required: false
        }
      ]
    });
  }

  //Lấy danh sách đơn hàng có phân trang và bộ lọc (Dùng cho Web Admin và Staff C#)
  async findOrders(filters = {}, pagination = {}) {
    const { status, excludeStatus, paymentStatus, startDate, endDate, search, memberId } = filters;
    const { limit = 20, offset = 0 } = pagination;

    const where = {};
    if (status && status !== 'ALL') {
      where.status = status;
    } else if (excludeStatus) {
      where.status = { [Op.ne]: excludeStatus };
    }
    if (paymentStatus && paymentStatus !== 'ALL') where.payment_status = paymentStatus;
    if (memberId) where.used_by = memberId;

    if (startDate || endDate) {
      const dateFilter = {};
      if (startDate) {
        const parsedStart = startDate instanceof Date ? startDate : new Date(startDate);
        if (!Number.isNaN(parsedStart.getTime())) {
          dateFilter[Op.gte] = parsedStart;
        }
      }
      if (endDate) {
        const parsedEnd = endDate instanceof Date ? endDate : new Date(endDate);
        if (!Number.isNaN(parsedEnd.getTime())) {
          // Nếu truyền dạng YYYY-MM-DD (10 ký tự), dùng ngày kế tiếp làm mốc exclusive (<)
          if (typeof endDate === 'string' && endDate.length <= 10) {
            parsedEnd.setDate(parsedEnd.getDate() + 1);
            dateFilter[Op.lt] = parsedEnd;
          } else {
            dateFilter[Op.lte] = parsedEnd;
          }
        }
      }
      if (Reflect.ownKeys(dateFilter).length > 0) {
        where.created_at = dateFilter;
      }
    }

    // Include để phục vụ search theo tên khách hoặc mã đơn
    const memberInclude = {
      model: this.models.Member,
      as: 'member',
      include: [
        {
          model: this.models.User,
          as: 'userInfo',
          attributes: ['user_id', 'username', 'full_name']
        }
      ]
    };

    const trimmedSearch = search ? String(search).trim() : '';
    if (trimmedSearch) {
      const q = `%${trimmedSearch}%`;
      const searchConditions = [
        { '$member.userInfo.full_name$': { [Op.like]: q } },
        { '$member.userInfo.username$': { [Op.like]: q } }
      ];
      const normalizedIdText = trimmedSearch.replace(/^#/, '');
      if (/^\d+$/.test(normalizedIdText)) {
        const parsedOrderId = Number.parseInt(normalizedIdText, 10);
        if (!Number.isNaN(parsedOrderId) && parsedOrderId > 0) {
          searchConditions.unshift({ order_id: parsedOrderId });
        }
      }
      where[Op.or] = searchConditions;
    }

    return await this.models.ServiceOrder.findAndCountAll({
      where,
      include: [
        {
          model: this.models.ServiceOrderItem,
          as: 'orderItems',
          include: [
            {
              model: this.models.ServiceItem,
              as: 'serviceItem',
              attributes: ['service_item_id', 'track_inventory']
            }
          ]
        },
        memberInclude,
        {
          model: this.models.User,
          as: 'processedBy', 
          attributes: ['user_id', 'username', 'full_name']
        },
        {
          model: this.models.FinancialTransaction,
          as: 'transactions',
          required: false
        },
        {
          model: this.models.ComboPackage,
          as: 'comboPackage',
          attributes: ['combo_id', 'name'],
          required: false
        }
      ],
      order: [['created_at', 'DESC']],
      limit: Number.parseInt(limit, 10),
      offset: Number.parseInt(offset, 10),
      distinct: true // Đảm bảo count chính xác khi có quan hệ 1-N (include items)
    });
  }


  // Đếm nhanh số đơn cho các badge trên thanh Tab quầy nhân viên
  async getStaffOrderCounts() {
    const [pending, preparing, unpaid] = await Promise.all([
      this.models.ServiceOrder.count({ where: { status: 'PENDING' } }),
      this.models.ServiceOrder.count({ where: { status: 'PREPARING' } }),
      this.models.ServiceOrder.count({
        where: {
          payment_status: 'UNPAID',
          status: { [Op.ne]: 'CANCELLED' }
        }
      })
    ]);
    return { pending, preparing, unpaid };
  }

  //Lưu thay đổi của entity (Member, ServiceItem, ServiceOrder)
  async save(instance, transaction = null) {
    return await instance.save(transaction ? { transaction } : undefined);
  }
}

module.exports = new OrderRepository();
module.exports.OrderRepository = OrderRepository;