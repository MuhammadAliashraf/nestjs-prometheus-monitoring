import pino from 'pino';

export const appPinoLogger = pino(
  {
    level: process.env.LOG_LEVEL || 'info',
    base: {
      service: 'nest-app',
      server: process.env.SERVER_NAME || 'local-dev',
    },
    formatters: {
      level: (label) => ({ level: label }),
    },
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        'password',
        'token',
        'secret',
      ],
      censor: '[REDACTED]',
    },
  },
  pino.destination({ dest: 'logs/app.log', mkdir: true, sync: false }),
);