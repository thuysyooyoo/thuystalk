import { NextResponse } from "next/server";
import { requireCmsSession } from "@/lib/firebase/admin";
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

export async function GET() {
  const auth = await requireCmsSession(["admin", "assistant"]);
  if (!auth.ok) return auth.response;

  const { session } = auth;
  const [content, leads, publishQueue, storedThreads] = await Promise.all([
    getAllContent({ includeUnpublished: true }),
    getLeads(),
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

  if (session.isAdmin) {
    const [homepageConfig, companyLinks] = await Promise.all([
      getHomepageConfig(),
      getCompanyLinks(),
    ]);

    return NextResponse.json({
      ok: true,
      role: session.role,
      admin: { uid: session.uid, email: session.email, role: session.role },
      homepageConfig,
      articles: content.articles,
      videos: content.videos,
      courses: content.courses,
      leads,
      companyLinks,
      channelHub,
      publishQueue,
      inboxSummaries,
      inboxThreads,
    });
  }

  // Assistant role: strictly omit homepageConfig, courses, and companyLinks
  return NextResponse.json({
    ok: true,
    role: session.role,
    admin: { uid: session.uid, email: session.email, role: session.role },
    articles: content.articles,
    videos: content.videos,
    leads,
    channelHub,
    publishQueue,
    inboxSummaries,
    inboxThreads,
  });
}
