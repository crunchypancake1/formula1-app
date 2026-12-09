import type { GenerateInput } from "../contract";
import { runPipeline } from "./pipeline";

/** Dev-only: everything the pipeline produced for a session, as JSON, without saving. */
export async function preview(input: GenerateInput): Promise<unknown> {
  return runPipeline(input);
}
