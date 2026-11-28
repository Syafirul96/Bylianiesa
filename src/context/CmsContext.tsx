"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { DEFAULT_CMS_CONTENT } from "@/data/defaultCms";
import type { CmsContent } from "@/lib/cmsTypes";

interface CmsContextValue {
  content: CmsContent;
  setContent: (next: CmsContent) => void;
}

const CmsContext = createContext<CmsContextValue | null>(null);

export function CmsProvider({
  initialContent,
  children,
}: {
  initialContent: CmsContent;
  children: ReactNode;
}) {
  const [content, setContent] = useState<CmsContent>(initialContent);

  useEffect(() => {
    setContent(initialContent);
  }, [initialContent]);

  const value = useMemo(() => ({ content, setContent }), [content]);

  return <CmsContext.Provider value={value}>{children}</CmsContext.Provider>;
}

export function useCmsContent(): CmsContent {
  const ctx = useContext(CmsContext);
  return ctx ? ctx.content : DEFAULT_CMS_CONTENT;
}

export function useCmsContext(): CmsContextValue {
  const ctx = useContext(CmsContext);
  if (!ctx) {
    throw new Error("useCmsContext must be used inside CmsProvider");
  }
  return ctx;
}
