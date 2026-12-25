"use client";

import { useLanguage } from "@/components/LanguageProvider";

export function LocalizedBusinessName({
  nameEn,
  nameBn,
  className,
}: {
  nameEn: string;
  nameBn?: string | null;
  className?: string;
}) {
  const { language } = useLanguage();
  return <span className={className}>{language === "bn" && nameBn ? nameBn : nameEn}</span>;
}
