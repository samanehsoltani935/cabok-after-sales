import { requestPageFor } from "@/components/shared/AuthorizedRequest";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export default requestPageFor("MANAGER", "SUPPORT");
