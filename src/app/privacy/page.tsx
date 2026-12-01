import Link from "next/link";
import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { AnalyticsPreference } from "@/components/AnalyticsPreference";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="November 30, 2026">
      <h2>What we collect today</h2>
      <p>
        Only after you choose Allow, we measure public website traffic using a random first-party browser identifier,
        visit timestamps, public page categories, selected city or region, public restaurant/report identifiers, named public clicks, search result availability, broad screen-size groups and referral/campaign channel groups. Search text and full referral URLs are not stored.
        The identifier is stored in a secure, HttpOnly cookie that expires after 180 days
        from your Allow choice. This is pseudonymous data, not fully anonymous data. We do not store IP addresses, query strings,
        precise location or browser fingerprints in these analytics, and do not link
        the identifier to an account. Our hosting provider may keep its own operational logs.
      </p>
      <p>Visits split after 30 minutes of inactivity. We use these records to report traffic growth, content engagement and later-day return cohorts. Different devices or cleared cookies may be counted as new visitors. Known bots, automated tests and admin browsers are excluded where detected; detection is not perfect.</p>
      <p>Optional analytics stays off until you choose Allow. No thanks and leaving the banner unanswered keep it off. We honor Do Not Track and Global Privacy Control signals. Use Privacy choices below or in the footer to change your choice at any time. A first-party preference cookie remembers the choice for up to 180 days without a unique visitor identifier. Refusal is also remembered in local browser storage; old opt-outs remain respected. Changing browsers or clearing browser data can reset your choice.</p>
      <p>Choosing No thanks stops new optional analytics and clears the analytics visitor cookie. It does not delete previously collected records. Cookie expiry also does not delete server records; a server-record retention schedule remains under review. Contact us with questions or requests about previously collected data.</p>
      <AnalyticsPreference />
      <h2>When analytics is off</h2>
      <p>Browsing, search, selected-city preferences and account security continue to work. We do not collect optional analytics events or create a replacement visitor identifier for browsers that decline. Requests needed to serve the site still reach our hosting provider. Operational and security logs are separate from our optional analytics; provider log settings and retention remain under review.</p>
      <p>Search suggestions send partial search text to our own search endpoint after two characters and a short pause. This supports your search even when analytics is off. These requests can appear in infrastructure logs. Search text is not included in our optional analytics events, and we do not use a keystroke recorder or session replay tool.</p>
      <h2>Administrator accounts</h2>
      <p>Private administrator sign-in uses essential session cookies and stored account details to protect owner-only controls. Public visitor analytics are separate from these accounts. No public signup or newsletter is connected.</p>

      <h2>Remembered location</h2>
      <p>Your chosen city or region is saved in this browser and in a first-party preference cookie for up to one year so the homepage and search show that area. This stores the selected place, not your precise coordinates, and, with analytics consent, is also used to summarize which selected areas receive public traffic; it is not your physical location.</p>
      <h2>Optional location sharing</h2>
      <p>
        If you tap Use my location, your browser asks permission to provide your
        location. Coordinates are used only in your browser to suggest cities
        near imported inspection records. We do not send these coordinates to
        our server or save them. Choosing a city saves that city in your
        browser&apos;s local storage so it can be remembered on future visits.
        You can always select a city manually without sharing your location.
      </p>

      <h2>Business and inspection data</h2>
      <p>
        Inspection records shown on this site concern businesses, not
        individuals, and come from the responsible health authorities identified on each report and on our <Link href="/coverage">sources and coverage page</Link>. We do not publish employee names or
        customer information.
      </p>

      <h2>Guest accounts and reviews</h2>
      <p>Where guest accounts are enabled, Google provides your sign-in identity and verified email. Saved restaurants, watched lists and preferences are private. Your chosen display name and approved review are public. New and edited reviews require administrator approval. Review and moderation history is retained to operate the approval and reporting process.</p>
      <p>Watchdog email is optional. You can change delivery preferences in your account. A saved email preference does not mean delivery is active; your account shows whether the sender is configured. Guest opinions are separate from official inspection records. Contact us for account-data requests.</p>
      <h2>Future changes</h2>
      <p>
        If we change analytics or add a newsletter or advertising, those systems will
        be described here, including what data is collected, how it is used,
        and how to opt out where applicable.
      </p>

      <h2>Contact</h2>
      <p>
        Questions about this policy can be sent through the{" "}
        <Link href="/contact" className="font-medium text-nausea underline underline-offset-2">
          Contact
        </Link>{" "}
        page.
      </p>
    </LegalPage>
  );
}
