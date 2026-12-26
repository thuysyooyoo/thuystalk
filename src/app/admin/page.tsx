import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { verifyServerSession } from "@/lib/firebase/admin";
import {
  getAllContent,
  getCompanyLinks,
  getHomepageConfig,
  getLeads,
  getOmnichannelThreads,
  getPublishQueue,
} from "@/lib/content/repository";
import { getChannelHubState } from "@/lib/content/channelHub";
import {
  attachSlaToThreads,
  computeChannelResultSummaries,
  mergeLeadsIntoInboxThreads,
} from "@/lib/content/omnichannel";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { AdminDashboard } from "@/components/AdminDashboard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Quản trị hệ thống",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const session = await verifyServerSession();
  if (!session || !session.canAccessAdmin || !session.role) {
    redirect("/admin/login");
  }

  const [homepage, { articles, videos, courses }, leads, companyLinks, publishQueue, storedThreads] =
    await Promise.all([
      getHomepageConfig(),
      getAllContent({ includeUnpublished: true }),
      getLeads(),
      session.isAdmin ? getCompanyLinks() : Promise.resolve([]),
      getPublishQueue(),
      getOmnichannelThreads(),
    ]);

  const channelHub = await getChannelHubState({ leadsCount: leads.length });
  const mergedInbox = mergeLeadsIntoInboxThreads(storedThreads, leads);
  const nowMs = Date.now();
  const inboxThreads = attachSlaToThreads(mergedInbox, nowMs);
  const inboxSummaries = computeChannelResultSummaries({
    threads: mergedInbox,
    hubItems: channelHub.items,
    kpiTargets: channelHub.kpiTargets,
    leads,
    weekCode: channelHub.activeWeekCode,
    nowMs,
  });

  return (
    <div data-page="admin">
      <SiteHeader activePath="/admin" />
      <main id="mainContent">
        <AdminDashboard
          adminEmail={session.email}
          userRole={session.role}
          initialChannelHub={channelHub}
          initialPublishQueue={publishQueue}
          initialInboxSummaries={inboxSummaries}
          initialInboxThreads={inboxThreads}
          initialHomepage={session.isAdmin ? homepage : null}
          initialArticles={articles}
          initialVideos={videos}
          initialCourses={session.isAdmin ? courses : []}
          initialLeads={leads}
          initialCompanyLinks={session.isAdmin ? companyLinks : []}
        />
      </main>
      <SiteFooter contact={homepage.contact} />
    </div>
  );
}
