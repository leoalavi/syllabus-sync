/**
 * Worker entrypoint for the private University review deployment
 * (`wrangler --env review`, Worker `syllabus-sync-review`). Production keeps
 * using cloudflare/worker.js and is unaffected.
 *
 * Differences from production:
 *   1. Every request is checked by the Cloudflare Access guard first. The
 *      review env sets `assets.run_worker_first: true`, so static files go
 *      through this code too; nothing on the host is reachable without a
 *      valid Access token.
 *   2. Static assets are then served from the ASSETS binding, and everything
 *      else goes to the OpenNext handler (normally Workers serves assets
 *      before the Worker runs; run_worker_first moves that here).
 *   3. No `scheduled` handler: the review environment runs no cron jobs
 *      (no reminders, no retention, no email).
 *   4. Every response carries X-Robots-Tag: noindex.
 */

import openNextWorker from '../.open-next/worker.js';
import { createReviewHandler } from './review-worker-handler.js';

export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from '../.open-next/worker.js';

const reviewWorker = {
  fetch: createReviewHandler(openNextWorker),
};

export default reviewWorker;
