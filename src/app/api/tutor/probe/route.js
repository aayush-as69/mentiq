import { route } from "@/lib/http";
import { testAiConnection } from "@/lib/ai/provider";

export const POST = route(async () => testAiConnection());
