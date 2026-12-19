const { Model, DataTypes } = require('sequelize');

class AiChatSession extends Model {}

module.exports = (sequelize) => {
  AiChatSession.init(
    {
      session_id: {
        type: DataTypes.BIGINT,
        primaryKey: true,
        autoIncrement: true
      },
      member_id: {
        type: DataTypes.INTEGER,
        allowNull: false
      },
      title: {
        type: DataTypes.STRING(120),
        allowNull: false
      }
    },
    {
      sequelize,
      modelName: 'AiChatSession',
      tableName: 'ai_chat_sessions',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      indexes: [{ fields: ['member_id', 'updated_at'] }]
    }
  );

  AiChatSession.associate = (models) => {
    AiChatSession.belongsTo(models.Member, { foreignKey: 'member_id', as: 'member' });
    AiChatSession.hasMany(models.AiChatMessage, {
      foreignKey: 'session_id',
      as: 'messages',
      onDelete: 'CASCADE'
    });
  };

  return AiChatSession;
};
