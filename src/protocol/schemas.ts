import { z } from "zod";

export const helloSchema = z.object({
  api: z.literal("Open Sound Meter"),
  version: z.string(),
  host: z.string(),
  message: z.literal("hello"),
  uuid: z.string(),
  time: z.string().optional(),
  port: z.number().int().positive(),
  multicast: z.string().optional(),
  sources: z.array(z.object({ uuid: z.string(), objectName: z.string() })).optional(),
  generator: z.string().optional()
});

export const notificationSchema = z.object({
  api: z.literal("Open Sound Meter"),
  version: z.string(),
  host: z.string().optional(),
  message: z.enum(["added", "removed", "changed", "readyRead", "levels", "generator_changed"]),
  source: z.string().optional(),
  objectName: z.string().optional(),
  data: z.unknown().optional(),
  uuid: z.string().optional(),
  time: z.string().optional()
});

export const sourceSettingsSchema = z.object({
  api: z.literal("Open Sound Meter"),
  version: z.string(),
  message: z.literal("sourceSettings"),
  uuid: z.string()
}).catchall(z.unknown());

export const sourceDataSchema = z.object({
  api: z.literal("Open Sound Meter"),
  version: z.string(),
  message: z.literal("sourceData"),
  uuid: z.string(),
  ftdata: z.array(z.array(z.unknown())).optional(),
  timeData: z.array(z.array(z.unknown())).optional()
}).catchall(z.unknown());

export type HelloMessage = z.infer<typeof helloSchema>;
export type NotificationMessage = z.infer<typeof notificationSchema>;
