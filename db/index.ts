import { drizzle } from "drizzle-orm/netlify-db";
import * as schema from "./schema";

/** Drizzle client for Netlify Database. The connection is configured automatically by the platform. */
export const db = drizzle({ schema });
