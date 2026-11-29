import express, { Request, Response } from 'express';
import Screenshot from '../models/screenshot';
import Payload from '../models/payload';

const router: express.Router = express.Router();

/**
 * Get size analysis for screenshots and payloads
 * Query parameters:
 *   - before: ISO date string (default: now)
 *   - after: ISO date string (optional)
 *
 * Returns size statistics in GB, MB, and KB
 */
router.get('/storage-analysis', async (req: Request, res: Response) => {
  try {
    const before = req.query.before
      ? new Date(req.query.before as string)
      : new Date();
    const after = req.query.after
      ? new Date(req.query.after as string)
      : undefined;

    // Build match stage based on query parameters
    const matchStage: any = {
      createdAt: { $lt: before },
    };

    if (after) {
      matchStage.createdAt.$gte = after;
    }

    // Analyze screenshots
    const screenshotsAnalysis = await Screenshot.aggregate([
      {
        $match: matchStage,
      },
      {
        $group: {
          _id: null,
          totalSize: { $sum: { $bsonSize: '$$ROOT' } },
          count: { $sum: 1 },
          avgSize: { $avg: { $bsonSize: '$$ROOT' } },
        },
      },
      {
        $project: {
          _id: 0,
          totalSizeGB: { $divide: ['$totalSize', 1073741824] },
          totalSizeMB: { $divide: ['$totalSize', 1048576] },
          count: 1,
          avgSizeKB: { $divide: ['$avgSize', 1024] },
        },
      },
    ]);

    // Analyze payloads
    const payloadsAnalysis = await Payload.aggregate([
      {
        $match: matchStage,
      },
      {
        $group: {
          _id: null,
          totalSize: { $sum: { $bsonSize: '$$ROOT' } },
          count: { $sum: 1 },
          avgSize: { $avg: { $bsonSize: '$$ROOT' } },
        },
      },
      {
        $project: {
          _id: 0,
          totalSizeGB: { $divide: ['$totalSize', 1073741824] },
          totalSizeMB: { $divide: ['$totalSize', 1048576] },
          count: 1,
          avgSizeKB: { $divide: ['$avgSize', 1024] },
        },
      },
    ]);

    res.json({
      timestamp: new Date().toISOString(),
      query: {
        before: before.toISOString(),
        after: after?.toISOString(),
      },
      screenshots:
        screenshotsAnalysis.length > 0
          ? screenshotsAnalysis[0]
          : { totalSizeGB: 0, totalSizeMB: 0, count: 0, avgSizeKB: 0 },
      payloads:
        payloadsAnalysis.length > 0
          ? payloadsAnalysis[0]
          : { totalSizeGB: 0, totalSizeMB: 0, count: 0, avgSizeKB: 0 },
    });
  } catch (error) {
    console.error('Storage analysis error:', error);
    res.status(500).json({ error: 'Failed to analyze storage' });
  }
});

/**
 * Get size analysis for screenshots only
 * Query parameters:
 *   - before: ISO date string (default: now)
 *   - after: ISO date string (optional)
 */
router.get(
  '/storage-analysis/screenshots',
  async (req: Request, res: Response) => {
    try {
      const before = req.query.before
        ? new Date(req.query.before as string)
        : new Date();
      const after = req.query.after
        ? new Date(req.query.after as string)
        : undefined;

      // Build match stage
      const matchStage: any = {
        createdAt: { $lt: before },
      };

      if (after) {
        matchStage.createdAt.$gte = after;
      }

      const result = await Screenshot.aggregate([
        {
          $match: matchStage,
        },
        {
          $group: {
            _id: null,
            totalSize: { $sum: { $bsonSize: '$$ROOT' } },
            count: { $sum: 1 },
            avgSize: { $avg: { $bsonSize: '$$ROOT' } },
          },
        },
        {
          $project: {
            _id: 0,
            totalSizeGB: { $divide: ['$totalSize', 1073741824] },
            totalSizeMB: { $divide: ['$totalSize', 1048576] },
            count: 1,
            avgSizeKB: { $divide: ['$avgSize', 1024] },
          },
        },
      ]);

      res.json({
        timestamp: new Date().toISOString(),
        query: {
          before: before.toISOString(),
          after: after?.toISOString(),
        },
        data:
          result.length > 0
            ? result[0]
            : { totalSizeGB: 0, totalSizeMB: 0, count: 0, avgSizeKB: 0 },
      });
    } catch (error) {
      console.error('Screenshots storage analysis error:', error);
      res.status(500).json({ error: 'Failed to analyze screenshots storage' });
    }
  },
);

/**
 * Get size analysis for payloads only
 * Query parameters:
 *   - before: ISO date string (default: now)
 *   - after: ISO date string (optional)
 */
router.get(
  '/storage-analysis/payloads',
  async (req: Request, res: Response) => {
    try {
      const before = req.query.before
        ? new Date(req.query.before as string)
        : new Date();
      const after = req.query.after
        ? new Date(req.query.after as string)
        : undefined;

      // Build match stage
      const matchStage: any = {
        createdAt: { $lt: before },
      };

      if (after) {
        matchStage.createdAt.$gte = after;
      }

      const result = await Payload.aggregate([
        {
          $match: matchStage,
        },
        {
          $group: {
            _id: null,
            totalSize: { $sum: { $bsonSize: '$$ROOT' } },
            count: { $sum: 1 },
            avgSize: { $avg: { $bsonSize: '$$ROOT' } },
          },
        },
        {
          $project: {
            _id: 0,
            totalSizeGB: { $divide: ['$totalSize', 1073741824] },
            totalSizeMB: { $divide: ['$totalSize', 1048576] },
            count: 1,
            avgSizeKB: { $divide: ['$avgSize', 1024] },
          },
        },
      ]);

      res.json({
        timestamp: new Date().toISOString(),
        query: {
          before: before.toISOString(),
          after: after?.toISOString(),
        },
        data:
          result.length > 0
            ? result[0]
            : { totalSizeGB: 0, totalSizeMB: 0, count: 0, avgSizeKB: 0 },
      });
    } catch (error) {
      console.error('Payloads storage analysis error:', error);
      res.status(500).json({ error: 'Failed to analyze payloads storage' });
    }
  },
);

export default router;
