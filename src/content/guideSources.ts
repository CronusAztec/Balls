/*
 * --- sourced-guide --- What the guide at /tiktok-ball-videos cites, in the order the page first names each one. The messages
 * name a source by its id as an empty tag (`<igHook></igHook>`), which the page draws as the source's number, so the three
 * languages share one list and cannot cite different pages. Every page was opened again on GUIDE_READ and the guide says only
 * what stands there. A page that shows no date of its own has `date: null`, and the list says so.
 * `curiosity` was read in the authors' own copy (poh-brainmemlab.github.io); the link is the journal's.
 */

/** The day every source was last read. */
export const GUIDE_READ = "2026-12-30";

export interface GuideSource {
  id: string;
  publisher: string;
  title: string;
  url: string;
  /** The day the page or paper carries, or null where it shows none. */
  date: string | null;
  /** The date is the page's last update, not its first day. */
  updated?: boolean;
}

export const GUIDE_SOURCES: readonly GuideSource[] = [
  { id: "tiktokFeed", publisher: "TikTok", title: "Introduction to the TikTok recommendation system", url: "https://www.tiktok.com/safety/en/policies-and-engagement/recommendation-system", date: null },
  { id: "ytShorts", publisher: "YouTube Help", title: "Search & discovery tips: Shorts", url: "https://support.google.com/youtube/answer/11914225?hl=en&co=YOUTUBE._YTVideoType%3Dshorts", date: null },
  { id: "igSignals", publisher: "Social Media Today", title: "Instagram Shares Algorithm Insights To Inform Strategy", url: "https://www.socialmediatoday.com/news/instagram-shares-algorithm-insights-2025/738034/", date: "2025-01-22" },
  { id: "igHook", publisher: "Instagram for Creators", title: "Helping creators of all sizes break through", url: "https://creators.instagram.com/blog/helping-creators-of-all-sizes-break-through", date: "2025-02-26" },
  { id: "headlines", publisher: "Scientific Reports", title: "When curiosity gaps backfire: effects of headline concreteness on information selection decisions", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC11704130/", date: "2025-01-06" },
  { id: "watched", publisher: "arXiv", title: "Analyzing User Engagement with TikTok's Short Format Video Recommendations using Data Donations", url: "https://arxiv.org/abs/2301.04945", date: "2024-03-20", updated: true },
  { id: "curiosity", publisher: "PNAS", title: "Curiosity evolves as information unfolds", url: "https://doi.org/10.1073/pnas.2301974120", date: "2023-10-16" },
  { id: "ytFaq", publisher: "YouTube Help", title: "YouTube performance FAQ & Troubleshooting", url: "https://support.google.com/youtube/answer/141805?hl=en", date: null },
  { id: "reelsLength", publisher: "Buffer", title: "Instagram Reels Length: How Long Should Reels Be?", url: "https://buffer.com/resources/instagram-reels-length/", date: "2026-11-12" },
  { id: "shortsLength", publisher: "1of10", title: "Best YouTube Shorts Length: A Study of 916,086 Shorts", url: "https://1of10.com/research/youtube-shorts-length", date: "2026-12-27", updated: true },
  { id: "ytMoney", publisher: "YouTube Help", title: "YouTube channel monetization policies", url: "https://support.google.com/youtube/answer/1311392?hl=en", date: null },
  { id: "igOriginal", publisher: "Instagram for Creators", title: "Rewarding original creators on Instagram", url: "https://creators.instagram.com/blog/rewarding-original-creators-on-instagram", date: "2026-04-30" },
  { id: "igFaq", publisher: "Instagram for Creators", title: "Frequently Asked Questions", url: "https://creators.instagram.com/faq", date: null },
  { id: "igHashtags", publisher: "Social Media Today", title: "Instagram Implements New Limits on Hashtag Use", url: "https://www.socialmediatoday.com/news/instagram-implements-new-limits-on-hashtag-use/808309/", date: "2025-12-18" },
  { id: "ttHashtags", publisher: "Buffer", title: "Do Hashtags Still Work on TikTok? Data From 9.5 Million Posts", url: "https://buffer.com/resources/tiktok-hashtags-data/", date: "2026-12-01" },
  { id: "igTrial", publisher: "Instagram for Creators", title: "Trial reels: Try content with non-followers first to see what performs best", url: "https://creators.instagram.com/blog/instagram-trial-reels", date: "2024-12-10" },
  { id: "shortsViews", publisher: "arXiv", title: "Shorts vs. Regular Videos on YouTube: A Comparative Analysis of User Engagement and Content Creation Trends", url: "https://arxiv.org/abs/2403.00454", date: "2024-03-01" },
];
// --- end sourced-guide ---
