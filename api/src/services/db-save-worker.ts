import { Worker, Job } from 'bullmq';
import Redis from 'ioredis';
import crypto from 'crypto';
import config from '../config';
import zlib from 'zlib';
import s3Client, { downloadBuffer } from '../utils/s3';
import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
} from '@aws-sdk/client-s3';
import WebpageModel from '../models/webpage';
import WebsiteModel from '../models/website';
import mongoose from 'mongoose';
import YaraModel from '../models/yara';
import ScreenshotModel from '../models/screenshot';

import RequestModel from '../models/request';
import ResponseModel from '../models/response';
import PayloadModel from '../models/payload';

/**
 * Handle enrichment result save to MongoDB
 */
async function handleEnrichmentSave(
  jobName: string,
  webpageId: string,
  s3Key: string,
): Promise<any> {
  const timestamp = new Date().toISOString();
  console.log(
    `[${timestamp}] [DBSaveWorker] Processing enrichment save for ${jobName}: ${s3Key}`,
  );

  try {
    // Download enrichment result from S3
    const buffer = await downloadBuffer(s3Key);
    if (!buffer || buffer.length === 0) {
      throw new Error('Downloaded enrichment data is empty');
    }

    const enrichResult = JSON.parse(buffer.toString());
    if (!enrichResult || !enrichResult.webpage) {
      throw new Error('Invalid enrichment result structure');
    }

    const webpageData = { ...enrichResult.webpage };

    // Remove harfile if it's not a valid ObjectId
    if (
      webpageData.harfile &&
      !mongoose.Types.ObjectId.isValid(webpageData.harfile)
    ) {
      delete webpageData.harfile;
    }

    // Whitelist allowed fields by job type
    const updateFields: any = {};
    const fieldMapping: Record<string, string[]> = {
      enrichment: ['wappalyzer', 'yara', 'remoteAddress'],
      wappalyzer: ['wappalyzer'],
      yara: ['yara'],
      dns: ['remoteAddress'],
    };

    const allowedFields = fieldMapping[jobName] || [];
    allowedFields.forEach((field) => {
      if (webpageData[field] !== undefined) {
        updateFields[field] = webpageData[field];
      }
    });
    updateFields.updatedAt = new Date();

    console.log(
      `[DBSaveWorker] MongoDB: Updating Webpage ${webpageId} with enrichment results from ${jobName}...`,
    );
    const webpage = await WebpageModel.findByIdAndUpdate(webpageId, {
      $set: updateFields,
    });

    // Update associated responses
    if (enrichResult.responses && Array.isArray(enrichResult.responses)) {
      console.log(
        `[DBSaveWorker] MongoDB: Updating ${enrichResult.responses.length} associated responses...`,
      );

      for (const res of enrichResult.responses) {
        const { _id: resId } = res;
        if (!resId) continue;

        const resFields: any = {};
        allowedFields.forEach((field) => {
          if (res[field] !== undefined) {
            resFields[field] = res[field];
          }
        });

        if (Object.keys(resFields).length > 0) {
          try {
            const updated = await ResponseModel.findByIdAndUpdate(
              resId,
              { $set: resFields },
              { returnDocument: 'after' },
            );
            if (updated) {
              console.log(
                `[DBSaveWorker] MongoDB: Response ${resId} updated with ${jobName} enrichment.`,
              );
            }
          } catch (err: any) {
            console.error(
              `[DBSaveWorker] Error updating response ${resId}:`,
              err.message,
            );
          }
        }
      }
    }

    console.log(
      `[DBSaveWorker] MongoDB: Enrichment results successfully synced for Webpage ${webpageId}`,
    );

    // Delete temporary result file from S3
    if (!webpage?.option?.keeps3) {
      try {
        await s3Client.send(
          new DeleteObjectCommand({
            Bucket: config.s3.bucket,
            Key: s3Key,
          }),
        );
      } catch (delErr: any) {
        console.warn(
          `[DBSaveWorker] Failed to delete enrichment result file ${s3Key}: ${delErr.message}`,
        );
      }
    }

    return {
      success: true,
      jobName,
      webpageId,
      type: 'enrichment',
    };
  } catch (err: any) {
    console.error(
      `[DBSaveWorker] Failed to save enrichment results:`,
      err.message,
    );
    throw err;
  }
}

/**
 * Handle scraping result save to MongoDB
 */
async function handleScrapingSave(
  jobId: string,
  webpageId: string,
  resultKey: string,
): Promise<any> {
  const timestamp = new Date().toISOString();

  console.log(
    `[${timestamp}] [DBSaveWorker] Processing DB save job for scraping job ${jobId}...`,
  );

  try {
    // Download structured relation data from S3
    console.log(
      `[DBSaveWorker] Downloading result data from S3 key: ${resultKey}`,
    );
    const resultBuffer = await downloadBuffer(resultKey);
    if (!resultBuffer || resultBuffer.length === 0) {
      throw new Error('Downloaded result data is empty');
    }

    const resultDecompressed = resultKey.endsWith('.gz')
      ? zlib.gunzipSync(resultBuffer)
      : resultBuffer;
    const scrapingResult = JSON.parse(resultDecompressed.toString());
    const { webpage, website } = scrapingResult;

    console.log(
      `[DBSaveWorker] Downloaded webpage.option:`,
      JSON.stringify(webpage.option),
    );

    let requests = webpage.requests || [];
    let responses = webpage.responses || [];
    const payloads = webpage.payloads_data || [];
    const screenshots = webpage.screenshots_data || [];

    // Perform MongoDB bulk inserts
    const payloadIdMap = new Map<string, any>();
    const screenshotIdMap = new Map<string, any>();
    const screenshotKeyMap = new Map<string, any>();

    // Process payloads
    if (payloads.length > 0) {
      console.log(
        `[DBSaveWorker] Processing ${payloads.length} payloads from S3 to MongoDB...`,
      );
      for (const p of payloads) {
        const { _id: workerId, ...payloadData } = p;

        // Check if MD5 already exists in DB
        let savedPayload = await PayloadModel.findOne({ md5: p.md5 });

        if (!savedPayload && p.s3Key) {
          console.log(
            `[DBSaveWorker] Processing payload for MD5: ${p.md5} (size: ${p.size || 'unknown'} bytes, text: ${!!p.isTextContent})`,
          );

          // Large payloads (> 10MB) store hash only
          if (p.isLargePayload) {
            console.log(
              `[DBSaveWorker] Large payload detected (> 10MB): ${p.md5}. Storing hash only.`,
            );
            savedPayload = await PayloadModel.findOneAndUpdate(
              { md5: p.md5 },
              {
                md5: p.md5,
              },
              { upsert: true, returnDocument: 'after' },
            );
          } else if (p.isTextContent && p.textContent) {
            // Text content: store text only, skip binary
            console.log(`[DBSaveWorker] Text payload for MD5: ${p.md5}. Storing text only.`);
            savedPayload = await PayloadModel.findOneAndUpdate(
              { md5: p.md5 },
              {
                md5: p.md5,
                text: p.textContent,
              },
              { upsert: true, returnDocument: 'after' },
            );
          } else {
            // Binary payloads: download and store binary
            console.log(`[DBSaveWorker] Downloading binary payload for MD5: ${p.md5}`);
            const buffer = await downloadBuffer(p.s3Key);
            savedPayload = await PayloadModel.findOneAndUpdate(
              { md5: p.md5 },
              {
                md5: p.md5,
                payload: buffer,
              },
              { upsert: true, returnDocument: 'after' },
            );
          }
        }

        if (savedPayload) {
          payloadIdMap.set(workerId, savedPayload._id);
        }
      }
    }

    // Process screenshots
    if (screenshots.length > 0) {
      console.log(
        `[DBSaveWorker] Saving ${screenshots.length} screenshots to MongoDB...`,
      );
      for (const s of screenshots) {
        const { _id: workerId, ...screenshotData } = s;

        // Check if MD5 already exists in DB
        let savedScreenshot = await ScreenshotModel.findOne({ md5: s.md5 });

        if (!savedScreenshot) {
          console.log(
            `[DBSaveWorker] Downloading new screenshot for MD5: ${s.md5}`,
          );
          const buffer = await downloadBuffer(s.s3Key);
          savedScreenshot = await ScreenshotModel.findOneAndUpdate(
            { md5: s.md5 },
            { ...screenshotData, screenshot: buffer.toString('base64') },
            { upsert: true, returnDocument: 'after' },
          );
        }

        if (savedScreenshot) {
          screenshotIdMap.set(workerId, savedScreenshot._id);
          if (s.s3Key) {
            screenshotKeyMap.set(s.s3Key, savedScreenshot._id);
            const fileName = s.s3Key.split('/').pop();
            if (fileName) {
              screenshotKeyMap.set(fileName, savedScreenshot._id);
            }
          }
        }
      }
    }

    // Apply network captures limit
    const maxNetworkCaptures = webpage.option?.maxNetworkCaptures || 100;
    if (requests.length > maxNetworkCaptures) {
      console.warn(
        `[DBSaveWorker] Trimming ${requests.length} requests to ${maxNetworkCaptures} limit`,
      );
      requests = requests.slice(0, maxNetworkCaptures);
    }
    if (responses.length > maxNetworkCaptures) {
      console.warn(
        `[DBSaveWorker] Trimming ${responses.length} responses to ${maxNetworkCaptures} limit`,
      );
      responses = responses.slice(0, maxNetworkCaptures);
    }

    // Link requests and responses to webpage
    for (const req of requests) {
      req.webpage = webpageId;
    }

    for (const res of responses) {
      res.webpage = webpageId;
      if (res.payload && payloadIdMap.has(res.payload)) {
        res.payload = payloadIdMap.get(res.payload);
      }
    }

    // Save requests
    if (requests.length > 0) {
      console.log(
        `[DBSaveWorker] Saving ${requests.length} requests to MongoDB...`,
      );
      try {
        const savedRequests = await RequestModel.insertMany(requests, {
          ordered: false,
        });
        for (let i = 0; i < requests.length; i++) {
          if (savedRequests[i]) {
            requests[i]._id = savedRequests[i]._id;
          }
        }
      } catch (err: any) {
        console.warn(
          `[DBSaveWorker] Some requests failed to save:`,
          err.message,
        );
      }
    }

    // Save responses
    if (responses.length > 0) {
      console.log(
        `[DBSaveWorker] Saving ${responses.length} responses to MongoDB...`,
      );
      try {
        const savedResponses = await ResponseModel.insertMany(responses, {
          ordered: false,
        });
        for (let i = 0; i < responses.length; i++) {
          if (savedResponses[i]) {
            responses[i]._id = savedResponses[i]._id;
          }
        }
      } catch (err: any) {
        console.warn(
          `[DBSaveWorker] Some responses failed to save:`,
          err.message,
        );
      }
    }

    // Prepare webpage data
    const webpageData = { ...webpage };
    webpageData.requests = requests.map((r: any) => r._id);
    webpageData.responses = responses.map((res: any) => res._id);

    // Handle harfile
    if (
      webpageData.harfile &&
      !mongoose.Types.ObjectId.isValid(webpageData.harfile)
    ) {
      if (webpageData.option?.noenrich) {
        console.log(
          `[DBSaveWorker] Skipping HAR file processing as noenrich option is enabled.`,
        );
        delete webpageData.harfile;
      } else {
        console.log(
          `[DBSaveWorker] HAR file processing will be queued in enrichment stage`,
        );
        delete webpageData.harfile;
      }
    }

    // Handle screenshots
    if (webpageData.screenshot && screenshotIdMap.has(webpageData.screenshot)) {
      webpageData.screenshot = screenshotIdMap.get(webpageData.screenshot);
    } else if (
      webpageData.screenshot &&
      screenshotKeyMap.has(webpageData.screenshot)
    ) {
      webpageData.screenshot = screenshotKeyMap.get(webpageData.screenshot);
    } else if (
      webpageData.screenshot &&
      !mongoose.Types.ObjectId.isValid(webpageData.screenshot)
    ) {
      // Manual fallback for direct S3 key
      const screenshotKey = webpageData.screenshot;
      console.log(
        `[DBSaveWorker] Processing main screenshot from direct S3 key: ${screenshotKey}`,
      );
      try {
        const buffer = await downloadBuffer(screenshotKey);
        const md5 = crypto.createHash('md5').update(buffer).digest('hex');
        const savedScreenshot = await ScreenshotModel.findOneAndUpdate(
          { md5 },
          { md5, screenshot: buffer.toString('base64') },
          { upsert: true, returnDocument: 'after' },
        );
        if (savedScreenshot) {
          webpageData.screenshot = savedScreenshot._id;
        }
      } catch (e: any) {
        console.warn(
          `[DBSaveWorker] Main screenshot mapping failed for key: ${screenshotKey} - ${e.message}`,
        );
        webpageData.screenshot = null;
      }
    }

    // Handle gallery screenshots
    if (Array.isArray(webpageData.screenshots)) {
      for (const s of webpageData.screenshots) {
        if (s.full && screenshotIdMap.has(s.full)) {
          s.full = screenshotIdMap.get(s.full);
        } else if (s.full && screenshotKeyMap.has(s.full)) {
          s.full = screenshotKeyMap.get(s.full);
        } else if (s.full && !mongoose.Types.ObjectId.isValid(s.full)) {
          try {
            const buffer = await downloadBuffer(s.full);
            const md5 = crypto.createHash('md5').update(buffer).digest('hex');
            const savedScreenshot = await ScreenshotModel.findOneAndUpdate(
              { md5 },
              { md5, screenshot: buffer.toString('base64') },
              { upsert: true, returnDocument: 'after' },
            );
            if (savedScreenshot) {
              s.full = savedScreenshot._id;
            }
          } catch (e: any) {
            console.warn(
              `[DBSaveWorker] Gallery mapping failed for key: ${s.full}`,
            );
            s.full = null;
          }
        }
      }
    }

    // Handle payload references in webpage
    if (webpageData.payload && payloadIdMap.has(webpageData.payload)) {
      webpageData.payload = payloadIdMap.get(webpageData.payload);
    }
    if (Array.isArray(webpageData.payloads)) {
      webpageData.payloads = webpageData.payloads.map(
        (id: any) => payloadIdMap.get(id) || id,
      );
    }

    delete webpageData.payloads_data;
    delete webpageData.screenshots_data;

    // Save main webpage document
    const { _id, id, ...updateFields } = webpageData;
    console.log(
      `[DBSaveWorker] MongoDB: Attempting to update Webpage ${webpageId} with ${updateFields.requests?.length || 0} requests and ${updateFields.responses?.length || 0} responses...`,
    );

    await WebpageModel.findByIdAndUpdate(webpageId, updateFields, {
      runValidators: true,
    });
    console.log(
      `[DBSaveWorker] MongoDB: Webpage ${webpageId} successfully updated with scraped data.`,
    );

    // Update Website last crawled relation
    let websiteDoc = await WebsiteModel.findOne({ url: webpage.input });
    if (websiteDoc) {
      websiteDoc.last = new mongoose.Types.ObjectId(webpageId);

      if (websiteDoc.track && websiteDoc.track.counter > 0) {
        websiteDoc.track.counter -= 1;
        console.log(
          `[DBSaveWorker] Decremented tracking counter for ${websiteDoc.url}. Remaining: ${websiteDoc.track.counter}`,
        );
      }

      await websiteDoc.save();
      console.log(
        `[DBSaveWorker] MongoDB: Updated existing Website ${websiteDoc._id} last reference to Webpage ${webpageId}`,
      );
    }

    console.log(
      `[${timestamp}] [DBSaveWorker] Successfully completed DB save for scraping job ${jobId}`,
    );

    return {
      success: true,
      webpageId,
      jobId,
      shouldEnrich: !webpage.option?.noenrich,
      resultKey,
      type: 'scraping',
    };
  } catch (err: any) {
    console.error(`[DBSaveWorker] Failed to save results for job:`, err);
    throw err;
  }
}

/**
 * Initialize and start the DB Save Worker
 * This worker handles all MongoDB persistence operations with controlled concurrency
 */
export function initDbSaveWorker(redisConnection: Redis): Worker {
  const dbSaveWorker = new Worker(
    'db-save',
    async (job: Job) => {
      const { jobId, webpageId, resultKey, jobName, s3Key } = job.data;

      // Handle enrichment result saves
      if (jobName && s3Key) {
        return await handleEnrichmentSave(jobName, webpageId, s3Key);
      }

      // Handle scraping result saves
      if (jobId && resultKey) {
        return await handleScrapingSave(jobId, webpageId, resultKey);
      }

      throw new Error('Invalid job data: missing jobName/jobId');
    },
    {
      connection: redisConnection as any,
      concurrency: parseInt(process.env.DB_SAVE_CONCURRENCY || '2', 10),
    },
  );

  dbSaveWorker.on('completed', (job) => {
    console.log(`[DBSaveWorker] Job ${job.id} completed successfully`);
  });

  dbSaveWorker.on('failed', async (job, err) => {
    console.error(`[DBSaveWorker] Job ${job?.id} failed:`, err.message);

    // Update webpage with error so UI stops showing "Loading..."
    const webpageId = job?.data?.webpageId;
    if (webpageId) {
      try {
        await WebpageModel.findByIdAndUpdate(webpageId, {
          $set: {
            error: `Data save failed: ${err.message}`,
            updatedAt: new Date(),
          },
        });
        console.log(
          `[DBSaveWorker] Updated Webpage ${webpageId} with error status`,
        );
      } catch (updateErr: any) {
        console.error(
          `[DBSaveWorker] Failed to update webpage error status:`,
          updateErr.message,
        );
      }
    }
  });

  return dbSaveWorker;
}
