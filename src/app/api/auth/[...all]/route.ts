import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/modules/auth/service";

export const { GET, POST } = toNextJsHandler(auth);
