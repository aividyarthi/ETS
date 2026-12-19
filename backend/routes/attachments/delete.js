import fs from 'fs';
import path from 'path';
import express from 'express';
const router = express.Router();
import { DataTypes } from 'sequelize';
import defineAttachment from '../../models/attachments.js';
import authMiddleware from '../../middleware/auth.js';
import editableMiddleware from '../../middleware/verifyEditable.js';
import { uploadDir } from '../../config/upload.js';

export default function (sequelize) {
  const { verifySignedIn } = authMiddleware(sequelize);
  const { verifyProjectDeveloperFromAttachmentId } = editableMiddleware(sequelize);
  const Attachment = defineAttachment(sequelize, DataTypes);

  router.delete('/:attachmentId', verifySignedIn, verifyProjectDeveloperFromAttachmentId, async (req, res) => {
    const attachmentId = req.params.attachmentId;
    const t = await sequelize.transaction();

    try {
      const attachment = await Attachment.findByPk(attachmentId, { transaction: t });
      if (!attachment) {
        await t.rollback();
        return res.status(404).send('Attachment not found');
      }

      const filename = attachment.filename;
      await attachment.destroy({ transaction: t });
      await t.commit();

      // delete file from folder after the record is gone
      fs.unlink(path.join(uploadDir, filename), (err) => {
        if (err) {
          console.error('Error deleting file:', err);
        }
      });

      res.status(204).send();
    } catch (error) {
      console.error(error);
      await t.rollback();
      res.status(500).send('Internal Server Error');
    }
  });

  return router;
}
