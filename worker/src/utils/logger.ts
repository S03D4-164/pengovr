import { createLogger, format, transports } from 'winston';
const { combine, label } = format;

const prettyJson = format.printf((info) => {
  if (info.message?.constructor === Object) {
    info.message = JSON.stringify(info.message, null, 4);
  }
  return `[${info.level.toUpperCase()}] ${info.message}`;
});

/**
 * URLを指定長に制限する
 * @param url URL文字列
 * @param maxLength 最大長（デフォルト100）
 * @returns 制限されたURL
 */
export function truncateUrl(url: string, maxLength: number = 100): string {
  if (!url) return url;
  if (url.length <= maxLength) return url;
  return url.slice(0, maxLength) + '...';
}

const logger = createLogger({
  format: combine(
    label({ label: 'worker' }),
    prettyJson,
  ),
  transports: [
    new transports.File({
      level: 'info',
      filename: './public/logs/ppengo.log',
      handleExceptions: true,
      maxsize: 5242880, //5MB
      maxFiles: 5,
    }),
    new transports.Console({
      level: 'debug',
      handleExceptions: true,
    }),
  ],
  exitOnError: false,
});

export default logger;
