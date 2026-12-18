import { Logger, HttpTransport, LogLevel, ConsoleTransport } from '@sunnysoft/sdk';

const logger = new Logger();

logger.use(new ConsoleTransport())

// logger.use(new HttpTransport({
//   url: 'https://api-sunnywatch.sunnysoft.com.br/api/logs',
//   headers: {
//     'x-system-slug': 'sunny-workspace'
//   },
//   level: LogLevel.ERROR
// }));

export default logger