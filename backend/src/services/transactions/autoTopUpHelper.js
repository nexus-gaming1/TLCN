const {
  TransactionType,
  TransactionCategory,
  TransactionStatusEnum
} = require('../../constants/enums');
const { NotFoundError } = require('../../utils/errors');
const { validateAutoTopUpPayload } = require('./transactionValidator');

/**
 * Xử lý nạp tiền VietQR đảm bảo idempotency theo referenceCode (txn_code).
 */
async function executeAutoTopUp(
  { transactionRepo, memberRepo, config, syncMemberRankByPoints },
  payload = {}
) {
  const {
    parsedMemberId,
    parsedAmount,
    trimmedRef,
    safeDesc,
    safeNotes,
    resolvedMethod
  } = validateAutoTopUpPayload(payload);
  const safeLogRef = String(trimmedRef).replaceAll(/[\r\n]/g, '');

  try {
    const existingTxn = await transactionRepo.findByTxnCode(trimmedRef);
    if (existingTxn) {
      console.warn(`[AutoTopUp] Giao dịch ${safeLogRef} đã được xử lý trước đó. Bỏ qua.`);
      return {
        message: 'Giao dịch đã được xử lý trước đó',
        transaction_id: existingTxn.transaction_id,
        amount_added: 0,
        status: 'ignored'
      };
    }

    return await transactionRepo.runInTransaction(async (t) => {
      const member = await memberRepo.findMemberWithLock(parsedMemberId, t);

      if (!member) {
        throw new NotFoundError(`Hội viên #${parsedMemberId} không tồn tại trong hệ thống`);
      }

      const pointsAdded = Math.floor(parsedAmount / config.BONUS_POINT_RATE);
      member.real_balance = Number.parseFloat(member.real_balance || 0) + parsedAmount;
      member.point = (member.point || 0) + pointsAdded;
      await syncMemberRankByPoints(member, t);
      await memberRepo.saveMember(member, t);

      const newTxn = await transactionRepo.create({
        type: TransactionType.INCOME,
        category: TransactionCategory.MEMBER_TOPUP,
        amount: parsedAmount,
        payment_method: resolvedMethod,
        status: TransactionStatusEnum.COMPLETED,
        txn_code: trimmedRef,
        description:
          safeDesc ||
          `[Tự động nạp tiền] Nạp ${parsedAmount.toLocaleString('vi-VN')}đ cho hội viên #${parsedMemberId} (${member.userInfo ? member.userInfo.full_name : ''})`,
        notes: safeNotes,
        used_by: parsedMemberId,
        processed_by: null,
        created_at: new Date()
      }, { transaction: t });

      console.info(
        `[AutoTopUp] Success #${newTxn.transaction_id} | ref=${safeLogRef} | member=${parsedMemberId} | amount=${parsedAmount}`
      );
      return {
        transaction_id: newTxn.transaction_id,
        member_id: member.member_id,
        username: member.userInfo ? member.userInfo.username : '',
        full_name: member.userInfo ? member.userInfo.full_name : '',
        amount_added: parsedAmount,
        new_real_balance: Number.parseFloat(member.real_balance),
        points_added: pointsAdded
      };
    });
  } catch (error) {
    console.error(`[AutoTopUp] Failed for ref=${safeLogRef}:`, error.message);
    throw error;
  }
}

module.exports = {
  executeAutoTopUp
};