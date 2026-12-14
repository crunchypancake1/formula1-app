import type { Generate } from "../contract";
import { runPipeline } from "./pipeline";

export const generate: Generate = async (input) => {
  const trace = await runPipeline(input);
  if (!trace.article) throw new Error(trace.error ?? "No article was produced");
  if (trace.problemsAfterRevision?.length) console.warn(`article ${input.sessionUid} published with problems: ${trace.problemsAfterRevision.join(" | ")}`);
  return trace.article;
};
