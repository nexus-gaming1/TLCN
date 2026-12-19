const { Model, DataTypes } = require('sequelize');

class AiChatMessage extends Model {}

module.exports = (sequelize) => {
  AiChatMessage.init(
    {
      message_id: {
        type: DataTypes.BIGINT,
        primaryKey: true,
        autoIncrement: true
      },
      session_id: {
        type: DataTypes.BIGINT,
        allowNull: false
      },
      sender: {
        type: DataTypes.ENUM('user', 'bot'),
        allowNull: false
      },
      content: {
        type: DataTypes.TEXT,
        allowNull: false
      }
    },
    {
      sequelize,
      modelName: 'AiChatMessage',
      tableName: 'ai_chat_messages',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: false,
      indexes: [{ fields: ['session_id', 'created_at'] }]
    }
  );

  AiChatMessage.associate = (models) => {
    AiChatMessage.belongsTo(models.AiChatSession, {
      foreignKey: 'session_id',
      as: 'session',
      onDelete: 'CASCADE'
    });
  };

  return AiChatMessage;
};
