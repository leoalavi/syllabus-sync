import type { Instrumentation } from 'next';
import { describeServerError, reportServerError } from '@/lib/observability/server-errors';

/** Next.js calls this for every uncaught server error. */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  await reportServerError(describeServerError(error, request, context));
};
