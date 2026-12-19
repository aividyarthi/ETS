import express from 'express';
const router = express.Router();
import { DataTypes } from 'sequelize';
import defineAttachment from '../../models/attachments.js';
import defineCaseAttachment from '../../models/caseAttachments.js';
import { uploadFiles } from '../../config/upload.js';
import authMiddleware from '../../middleware/auth.js';
import editableMiddleware from '../../middleware/verifyEditable.js';

export default function (sequelize) {
  const Attachment = defineAttachment(sequelize, DataTypes);
  const CaseAttachment = defineCaseAttachment(sequelize, DataTypes);
  const { verifySignedIn } = authMiddleware(sequelize);
  const { verifyProjectDeveloperFromCaseId } = editableMiddleware(sequelize);

  // permission is checked before multer writes anything to disk
  router.post('/', verifySignedIn, verifyProjectDeveloperFromCaseId, uploadFiles, async (req, res) => {
    const caseId = req.query.caseId;
    const files = req.files;
    if (files.length === 0) {
      return res.status(400).json({ error: 'No files uploaded' });
    }

    const t = await sequelize.transaction();
    try {
      const attachmentsData = files.map((file) => ({
        title: file.originalname,
        filename: file.filename,
      }));

      const newAttachments = await Attachment.bulkCreate(attachmentsData, {
        transaction: t,
      });

      const caseAttachmentsData = newAttachments.map((attachment) => ({
        caseId: caseId,
        attachmentId: attachment.id,
      }));
      await CaseAttachment.bulkCreate(caseAttachmentsData, { transaction: t });
      await t.commit();
      res.json(newAttachments);
    } catch (error) {
      console.error(error);
      await t.rollback();
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  return router;
}
