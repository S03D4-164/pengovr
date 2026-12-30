import crypto from 'crypto';
import logger from './logger.js';
import { uploadBuffer } from './s3.js';

import { isText, isBinary, getEncoding } from 'istextorbinary'

async function savePayload(
  responseBuffer: Buffer,
  payloadsCollector?: Array<any>,
  yaraData?: {
    rules: Array<{ id: string; tags: string[]; meta: Record<string, any> }>;
  },
  webpageId?: string,
): Promise<string | undefined> {
  try {
    const md5Hash = crypto
      .createHash('md5')
      .update(responseBuffer)
      .digest('hex');
    const generatedId = crypto.randomBytes(12).toString('hex');
    const s3Key = webpageId
      ? `webpages/${webpageId}/payloads/${md5Hash}`
      : `payloads/${md5Hash}`;
    
    // 10MBを超えるファイルはs3Keyのみ記録（バイナリは保存しない）
    const MAX_PAYLOAD_SIZE = 10 * 1024 * 1024; // 10MB
    const isLargePayload = responseBuffer.length > MAX_PAYLOAD_SIZE;
    const isTextContent = isText(null, responseBuffer);
    const textContent = isTextContent ? responseBuffer.toString('utf-8') : undefined;

    if (payloadsCollector) {
      // Avoid duplicate payloads in memory based on MD5
      const exists = payloadsCollector.some((p) => p.md5 === md5Hash);
      if (!exists) {
        // Upload to S3 immediately to save memory
        await uploadBuffer(s3Key, responseBuffer);

        payloadsCollector.push({
          _id: generatedId,
          md5: md5Hash,
          s3Key: s3Key,
          size: responseBuffer.length,
          isLargePayload,
          isTextContent: isTextContent,
          textContent: textContent,
          yara: yaraData,
        });
      } else {
        return payloadsCollector.find((p) => p.md5 === md5Hash)._id;
      }
    } else {
      await uploadBuffer(s3Key, responseBuffer);
    }

    return generatedId;
  } catch (err: any) {
    logger.error(err);
    return undefined;
  }
}

export { savePayload };
