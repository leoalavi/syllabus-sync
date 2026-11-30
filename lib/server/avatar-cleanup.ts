import type { SupabaseClient } from '@supabase/supabase-js';
import { logger } from '@/lib/logger';

export const AVATAR_BUCKET = 'avatars';

/** Deletes every object under `avatars/<userId>/`. Never throws. */
export async function removeUserAvatars(
  admin: SupabaseClient,
  userId: string,
): Promise<{ removed: number; ok: boolean }> {
  let removed = 0;
  try {
    const bucket = admin.storage.from(AVATAR_BUCKET);
    // Always list from offset 0: each pass removes what it found.
    for (let pass = 0; pass < 50; pass++) {
      const { data, error } = await bucket.list(userId, { limit: 100 });
      if (error) {
        logger.warn('Avatar cleanup: could not list files', { userId, error: error.message });
        return { removed, ok: false };
      }
      const paths = (data ?? []).filter((f) => f.name).map((f) => `${userId}/${f.name}`);
      if (paths.length === 0) return { removed, ok: true };
      const { error: removeError } = await bucket.remove(paths);
      if (removeError) {
        logger.warn('Avatar cleanup: could not remove files', {
          userId,
          error: removeError.message,
        });
        return { removed, ok: false };
      }
      removed += paths.length;
    }
    return { removed, ok: true };
  } catch (error) {
    logger.warn('Avatar cleanup failed (non-fatal)', { userId, error });
    return { removed, ok: false };
  }
}
