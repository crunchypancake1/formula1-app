import type { PressEnv, RaceFinishedMessage } from "./env";
import { handleRaceFinished } from "./trigger";

export { RaceArticle } from "./workflow";

/**
 * The listener publishes one message per classified race to the `race-finished`
 * queue; each one starts (at most) one article for that weekend.
 */
export default {
  async queue(batch: MessageBatch<RaceFinishedMessage>, env: PressEnv): Promise<void> {
    for (const message of batch.messages) {
      try {
        const outcome = await handleRaceFinished(env, message.body);
        console.log(`race ${message.body.session_uid}: ${outcome}`);
        message.ack();
      } catch (e) {
        console.error(`race ${message.body.session_uid}: could not start the article`, e);
        message.retry({ delaySeconds: 60 });
      }
    }
  },
} satisfies ExportedHandler<PressEnv, RaceFinishedMessage>;
