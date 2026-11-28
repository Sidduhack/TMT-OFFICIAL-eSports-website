import { getSessionUser } from "@/lib/auth";
import { getUnreadNotificationCount } from "@/lib/queries";
import { HeaderClient } from "./header-client";

export async function SiteHeader() {
  const user = await getSessionUser();
  const unread = user ? await getUnreadNotificationCount(user.id) : 0;
  return <HeaderClient user={user} unread={unread} />;
}
