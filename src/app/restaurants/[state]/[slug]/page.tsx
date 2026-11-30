import {RestaurantProfile} from "@/components/RestaurantProfile";
import {getProfilePatchHistory} from "@/lib/profile-patches";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { findState, getCityEstablishments, getEstablishmentProfile } from "@/lib/locations";
import { titleCase } from "@/lib/format";
import { citySlug as slugify } from "../../../../../backend/jurisdictions.mjs";
import {BusinessGuests} from '@/components/BusinessGuests';
import {guestsEnabled} from '@/lib/guests';

export async function generateMetadata({ params }: { params: Promise<{ state: string; slug: string }> }): Promise<Metadata> {
  const { state: stateSlug, slug } = await params;
  const state = await findState(stateSlug);
  if (!state) return {};
  let profile;
  try {
    profile = await getEstablishmentProfile(state.code, slug);
  } catch {
    return {};
  }
  if (!profile) return {};
  const where = [profile.city && titleCase(profile.city), state.code].filter(Boolean).join(", ");
  return {
    title: `${titleCase(profile.name)} — ${where} health inspections`,
    description: `Official health inspection history for ${titleCase(profile.name)}${where ? ` in ${where}` : ""}: results, violations and source records from ${profile.jurisdiction?.healthAuthority ?? "the responsible health authority"}.`,
    alternates: { canonical: `/restaurants/${state.slug}/${slug}` },
  };
}

export default async function RestaurantPage({ params }: { params: Promise<{ state: string; slug: string }> }) {
  const { state: stateSlug, slug } = await params;
  const state = await findState(stateSlug);
  if (!state || slug.length > 512) notFound();
  let profile;
  try {
    profile = await getEstablishmentProfile(state.code, slug);
  } catch {
    return (
      <section className="mx-auto w-full max-w-4xl px-4 py-14 sm:px-6">
        <h1 className="text-3xl font-extrabold">Profile temporarily unavailable</h1>
        <p className="my-5 text-muted">We could not load this restaurant’s records. Please try again shortly.</p>
        <Link href="/search" className="text-nausea underline">Back to search</Link>
      </section>
    );
  }
  if (!profile) notFound();
  const cityPath = profile.city ? `/${state.slug}/${slugify(profile.city)}` : `/${state.slug}`;
  let related: Awaited<ReturnType<typeof getCityEstablishments>> = [];
  if (profile.city) {
    try {
      related = (await getCityEstablishments(state.code, profile.city, 5)).filter((e) => e.id !== profile.id).slice(0, 4);
    } catch {
      // Related listings are optional; the profile itself already rendered.
    }
  }
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://nauseated-face.app/" },
      { "@type": "ListItem", position: 2, name: state.name, item: `https://nauseated-face.app/${state.slug}` },
      ...(profile.city ? [{ "@type": "ListItem", position: 3, name: titleCase(profile.city), item: `https://nauseated-face.app${cityPath}` }] : []),
      { "@type": "ListItem", position: profile.city ? 4 : 3, name: titleCase(profile.name), item: `https://nauseated-face.app/restaurants/${state.slug}/${slug}` },
    ],
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd).replaceAll("<", "\\u003c") }} />
      <RestaurantProfile profile={profile} state={state} related={related} history={await getProfilePatchHistory(profile)}>
        {guestsEnabled()&&<BusinessGuests jurisdictionId={profile.jurisdictionId} officialId={profile.officialId}/>}
      </RestaurantProfile>
    </>
  );
}
