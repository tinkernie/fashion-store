"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowLeft, Shirt } from "lucide-react";
import { Reveal } from "@/components/gsap/reveal";
import {
  DEFAULT_SUGGESTED_SETS_TITLE,
  isExternalLinkUrl,
  isSafeLinkUrl,
  type SuggestedSetsContent,
} from "@/lib/suggested-sets";

export function SuggestedSetsSection({ content }: { content?: SuggestedSetsContent | null }) {
  if (!content?.enabled) return null;

  const sets = (content.sets || [])
    .filter((set) => set.image_url)
    .map((set) => ({
      ...set,
      items: (set.items || []).filter((item) => isSafeLinkUrl(item.url)),
    }));
  if (sets.length === 0) return null;

  const title = content.title?.trim() || DEFAULT_SUGGESTED_SETS_TITLE;

  return (
    <section className="w-full max-w-7xl mx-auto px-4 md:px-6 pt-6 sm:pt-8 pb-8 sm:pb-10" dir="rtl">
      <Reveal className="flex items-center justify-between mb-8 border-b border-sky-100 pb-4">
        <div className="flex items-center gap-2.5 md:gap-3">
          <div className="w-8 h-8 rounded-xl bg-[#0082CA] text-white flex items-center justify-center shadow-md shadow-[#0082CA]/25">
            <Shirt className="w-4 h-4" />
          </div>
          <h2 className="text-xl sm:text-2xl md:text-3xl font-black text-[#0B192C]">{title}</h2>
        </div>
      </Reveal>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
        {sets.map((set, index) => (
          <motion.article
            key={set.id || index}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.08 }}
            className="flex flex-col overflow-hidden rounded-2xl sm:rounded-3xl border border-sky-100 bg-white shadow-sm"
          >
            <div className="aspect-[3/4] overflow-hidden bg-sky-50">
              <img
                src={set.image_url}
                alt={set.name || title}
                className="h-full w-full object-cover"
                loading="lazy"
                decoding="async"
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = "/placeholder.webp";
                }}
              />
            </div>

            <div className="flex flex-1 flex-col gap-2.5 p-3 sm:p-4">
              {set.name && (
                <h3 className="text-xs sm:text-sm font-extrabold leading-snug text-[#0B192C]">
                  {set.name}
                </h3>
              )}

              {set.items.length > 0 && (
                <div className="mt-auto flex flex-wrap gap-2">
                  {set.items.map((item, itemIndex) => {
                    const linkClass =
                      "inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 text-xs font-bold text-[#0B192C] transition-colors hover:border-[#006CA8] hover:bg-[#006CA8] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0082CA] focus-visible:ring-offset-2";
                    const inner = (
                      <>
                        <span>{item.label}</span>
                        <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                      </>
                    );
                    return isExternalLinkUrl(item.url) ? (
                      <a
                        key={itemIndex}
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={linkClass}
                      >
                        {inner}
                      </a>
                    ) : (
                      <Link key={itemIndex} href={item.url} prefetch={false} className={linkClass}>
                        {inner}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.article>
        ))}
      </div>
    </section>
  );
}
