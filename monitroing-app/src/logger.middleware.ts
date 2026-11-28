import { Injectable, Logger, NestMiddleware } from "@nestjs/common";
import { InjectMetric } from "@willsoto/nestjs-prometheus";
import { appPinoLogger } from "app.logger";


interface PromCounter {
    inc(labels: Record<string, string | number>): void;
}

interface PromHistogram {
    observe(labels: Record<string, string | number>, value: number): void;
}

@Injectable()
export class LoggerMiddleware implements NestMiddleware {
    private readonly logger = new Logger('HTTP');
    constructor(
        @InjectMetric('http_requests_total')
        private readonly requestCounter: PromCounter,
        @InjectMetric('http_request_duration_seconds')
        private readonly requestDuration: PromHistogram,
    ) { }

    use(req: any, res: any, next: () => void) {
        const { method, originalUrl } = req;
        const start = performance.now();
        const userAgent = req.get('user-agent') || '';
        const ip = req.ip;

        res.on('finish', () => {
            const duration = (performance.now() - start).toFixed(2);
            this.logger.log(
                `[${new Date().toISOString()}] ${method} ${originalUrl} ${res.statusCode} - ${duration}ms - User-Agent: ${userAgent} - IP: ${ip}`,
            );
            // Increment the request counter
            this.requestCounter.inc({
                method,
                route: originalUrl,
                status_code: res.statusCode
            });
            // Observe the request duration
            this.requestDuration.observe({
                method,
                route: req.route?.path || originalUrl.split('?')[0],
                status_code: res.statusCode
            }, parseFloat(duration) / 1000);
            
            // Log the request details using Pino logger
            const logData = {
                method,
                route: req.route?.path || originalUrl.split('?')[0],
                statusCode: res.statusCode,
                durationMs: parseFloat(duration),
                userAgent,
                ip,
            };

            if (res.statusCode >= 500) {
                appPinoLogger.error(logData, 'HTTP Request Error');
            } else if (res.statusCode >= 400) {
                appPinoLogger.warn(logData, 'HTTP Request Warning');
            } else {
                appPinoLogger.info(logData, 'HTTP Request');
            }
        });
        next();
    }

}