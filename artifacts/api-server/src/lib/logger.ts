import pino from "pino";
import { isDev } from "./env";

// Pretty transport only for local development. Everywhere else (production,
// Vercel serverless, unset NODE_ENV) use plain JSON logs: pino-pretty is a
// devDependency and its worker-thread transport does not exist inside the
// bundled serverless function.
const usePrettyTransport = isDev && !process.env.VERCEL;

export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  redact: [
    "req.headers.authorization",
    "req.headers.cookie",
    "res.headers['set-cookie']",
  ],
  ...(usePrettyTransport
    ? {
        transport: {
          target: "pino-pretty",
          options: { colorize: true },
        },
      }
    : {}),
});
