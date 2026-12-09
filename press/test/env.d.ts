import type { PressEnv } from "../src/env";

declare global {
  namespace Cloudflare {
    interface Env extends PressEnv {}
  }
}
