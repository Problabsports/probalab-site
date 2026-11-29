// Catch-all for /props and any /props/<unknown> path while player props are paused (see _middleware.js).
import { propsHome } from "./_middleware.js";

export const onRequest = (ctx) => propsHome(ctx.request);
