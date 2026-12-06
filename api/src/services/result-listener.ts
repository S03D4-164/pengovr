import { QueueEvents, Queue, FlowProducer } from 'bullmq';
import Redis from 'ioredis';
import config from '../config';
import { logError, shouldLog } from '../utils/logger';

export class ResultListener {
  private queueEvents: QueueEvents;
  private enrichmentQueue: Queue;
  private dbSaveQueue: Queue;
  private flowProducer: FlowProducer;

  constructor(
    redisConnection: Redis,
    enrichmentQueue: Queue,
    dbSaveQueue: Queue,
  ) {
    this.queueEvents = new QueueEvents(config.queueName, {
      connection: redisConnection as any,
    });
    this.enrichmentQueue = enrichmentQueue;
    this.dbSaveQueue = dbSaveQueue;
    this.flowProducer = new FlowProducer({
      connection: redisConnection as any,
    }).on('error', (err) => {
      if (shouldLog()) {
        logError('BullMQ FlowProducer Error', err);
      }
    });
  }

  public listen(): void {
    console.log(
      `Starting BullMQ result listener for queue: ${config.queueName}...`,
    );

    this.queueEvents.on('completed', async ({ jobId, returnvalue }) => {
      const timestamp = new Date().toISOString();
      console.log(
        `[${timestamp}] Job ${jobId} completed. Queueing DB save task...`,
      );

      try {
        const resultMeta =
          typeof returnvalue === 'string'
            ? JSON.parse(returnvalue)
            : returnvalue;

        const { resultKey, error, webpageId } = resultMeta;

        if (error) {
          throw new Error(error);
        }

        if (!resultKey) {
          throw new Error('No result key provided in job completion metadata');
        }

        // Queue the DB save task instead of processing synchronously
        const saveTaskId = `db-save-${jobId}`;
        await this.dbSaveQueue.add(
          'save_webpage_results',
          {
            jobId,
            webpageId,
            resultKey,
            timestamp: new Date().toISOString(),
          },
          {
            jobId: saveTaskId,
            attempts: 3,
            backoff: {
              type: 'exponential',
              delay: 1000,
            },
          },
        );

        console.log(
          `[${timestamp}] Queued DB save task ${saveTaskId} for scraping job ${jobId}`,
        );
      } catch (err: any) {
        console.error(`Failed to queue DB save for job ${jobId}:`, err);
      }
    });

    this.queueEvents.on('failed', async ({ jobId, failedReason }) => {
      const timestamp = new Date().toISOString();
      console.error(
        `[${timestamp}] Job ${jobId} failed in queue. Reason: ${failedReason}`,
      );
    });
  }
}

export default ResultListener;
