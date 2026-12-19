import express from 'express';
const router = express.Router();
import { DataTypes } from 'sequelize';
import defineRunCase from '../../models/runCases.js';
import defineRun from '../../models/runs.js';
import defineCase from '../../models/cases.js';
import defineFolder from '../../models/folders.js';
import authMiddleware from '../../middleware/auth.js';
import editableMiddleware from '../../middleware/verifyEditable.js';

export default function (sequelize) {
  const { verifySignedIn } = authMiddleware(sequelize);
  const { verifyProjectReporterFromRunId } = editableMiddleware(sequelize);
  const RunCase = defineRunCase(sequelize, DataTypes);
  const Run = defineRun(sequelize, DataTypes);
  const Case = defineCase(sequelize, DataTypes);
  const Folder = defineFolder(sequelize, DataTypes);

  router.post('/update', verifySignedIn, verifyProjectReporterFromRunId, async (req, res) => {
    const runId = req.query.runId;
    const runCases = req.body;
    const changedIds = runCases.filter((rc) => rc.editState === 'changed').map((rc) => rc.id);
    const newCaseIds = runCases.filter((rc) => rc.editState === 'new').map((rc) => rc.caseId);
    const run = await Run.findByPk(runId);
    const folders = await Folder.findAll({ where: { projectId: run.projectId }, attributes: ['id'] });
    const ownedRunCases = await RunCase.count({ where: { runId, id: changedIds } });
    const ownedCases = await Case.count({ where: { id: newCaseIds, folderId: folders.map((f) => f.id) } });
    if (ownedRunCases !== new Set(changedIds).size || ownedCases !== new Set(newCaseIds).size) {
      return res.status(404).send('Run case not found');
    }
    const t = await sequelize.transaction();

    const createRunCase = async (runCase) => {
      const newRunCase = await RunCase.create(
        {
          runId: runId,
          caseId: runCase.caseId,
          status: runCase.status,
        },
        { transaction: t }
      );
      return newRunCase;
    };

    const deleteRunCase = async (runCase) => {
      await RunCase.destroy({
        where: { runId: runId, caseId: runCase.caseId },
        transaction: t,
      });
      return null;
    };

    const updateRunCase = async (runCase) => {
      await RunCase.update(
        {
          status: runCase.status,
        },
        {
          where: { id: runCase.id, runId },
          transaction: t,
        }
      );
      return runCase;
    };

    try {
      const results = await Promise.all(
        runCases.map(async (step) => {
          if (step.editState === 'new') {
            return createRunCase(step);
          } else if (step.editState === 'deleted') {
            return deleteRunCase(step);
          } else if (step.editState === 'changed') {
            return updateRunCase(step);
          } else if (step.editState === 'notChanged') {
            return step;
          }
        })
      );

      await t.commit();
      res.json(results.filter((result) => result !== null));
    } catch (error) {
      console.error(error);
      await t.rollback();
      res.status(500).send('Internal Server Error');
    }
  });

  return router;
}
