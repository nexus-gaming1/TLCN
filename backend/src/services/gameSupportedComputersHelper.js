const { Op } = require('sequelize');

/**
 * Truy vấn danh sách máy trạm đang được gán cho từng gameId.
 * @param {object} models
 * @param {number[]} gameIds
 * @returns {Promise<Map<number, Array<{ computer_id: number, computer_name: string }>>>}
 */
async function getSupportedComputersByGame(models, gameIds) {
  const result = new Map();
  if (!Array.isArray(gameIds) || gameIds.length === 0) return result;
  if (typeof models?.ComputerGame?.findAll !== 'function' || typeof models?.Computer?.findAll !== 'function') {
    return result;
  }

  const links = await models.ComputerGame.findAll({
    where: { game_id: { [Op.in]: gameIds } },
    attributes: ['game_id', 'computer_id']
  });
  if (!Array.isArray(links) || links.length === 0) return result;

  const computerIds = [...new Set(links.map((l) => Number(l.computer_id)).filter((id) => id > 0))];
  if (computerIds.length === 0) return result;

  const computers = await models.Computer.findAll({
    where: { computer_id: { [Op.in]: computerIds } },
    attributes: ['computer_id', 'computer_name'],
    order: [['computer_id', 'ASC']]
  });
  const computerNameMap = new Map(
    (computers || []).map((c) => [Number(c.computer_id), c.computer_name])
  );

  for (const link of links) {
    const gId = Number(link.game_id);
    const cId = Number(link.computer_id);
    const cName = computerNameMap.get(cId);
    if (!cName) continue;
    if (!result.has(gId)) result.set(gId, []);
    result.get(gId).push({ computer_id: cId, computer_name: cName });
  }

  for (const list of result.values()) {
    list.sort((a, b) => a.computer_id - b.computer_id);
  }

  return result;
}

module.exports = { getSupportedComputersByGame };
