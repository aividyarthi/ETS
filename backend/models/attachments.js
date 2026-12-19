function defineAttachment(sequelize, DataTypes) {
  const Attachment = sequelize.define(
    'Attachment',
    {
      title: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      detail: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      filename: {
        type: DataTypes.STRING,
        allowNull: false,
      },
    },
    { tableName: 'attachments' }
  );

  Attachment.associate = (models) => {
    Attachment.belongsToMany(models.Case, {
      through: 'caseAttachments',
    });
    Attachment.belongsToMany(models.RunCase, {
      through: 'runCaseAttachments',
      foreignKey: 'attachmentId',
      otherKey: 'runCaseId',
    });
  };

  return Attachment;
}

export default defineAttachment;
