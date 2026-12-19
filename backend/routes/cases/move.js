import express from 'express';
const router = express.Router();
import { DataTypes } from 'sequelize';
import defineCase from '../../models/cases.js';
import defineFolder from '../../models/folders.js';
import authMiddleware from '../../middleware/auth.js';
import editableMiddleware from '../../middleware/verifyEditable.js';

export default function (sequelize) {
  const { verifySignedIn } = authMiddleware(sequelize);
  const { verifyProjectDeveloperFromProjectId } = editableMiddleware(sequelize);
  const Case = defineCase(sequelize, DataTypes);
  const Folder = defineFolder(sequelize, DataTypes);

  router.put('/move', verifySignedIn, verifyProjectDeveloperFromProjectId, async (req, res) => {
    const { caseIds, targetFolderId } = req.body;

    if (!Array.isArray(caseIds) || caseIds.length === 0 || !targetFolderId) {
      return res.status(400).json({ error: 'caseIds(array) and targetFolderId are required' });
    }

    try {
      const folderIds = (await Folder.findAll({ where: { projectId: req.query.projectId }, attributes: ['id'] })).map(
        (f) => f.id
      );
      if (!folderIds.includes(Number(targetFolderId))) {
        return res.status(404).json({ error: 'Target folder not found' });
      }
      const cases = await Case.findAll({ where: { id: caseIds, folderId: folderIds } });
      if (cases.length !== caseIds.length) {
        return res.status(404).json({ error: 'Some cases not found' });
      }

      await Case.update({ folderId: targetFolderId }, { where: { id: caseIds, folderId: folderIds } });

      res.status(200).json({ message: 'Cases moved successfully', movedCaseIds: caseIds, targetFolderId });
    } catch (error) {
      console.error('Error moving cases:', error);
      res.status(500).send('Internal Server Error');
    }
  });

  return router;
}
