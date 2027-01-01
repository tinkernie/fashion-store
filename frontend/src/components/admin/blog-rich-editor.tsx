"use client";

import React, { useRef, useState, useEffect, useCallback, useMemo } from "react";
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Heading2,
  Heading3,
  Heading4,
  Pilcrow,
  AlignRight,
  AlignCenter,
  AlignLeft,
  AlignJustify,
  List,
  ListOrdered,
  Quote,
  Link as LinkIcon,
  Image as ImageIcon,
  Video,
  Table as TableIcon,
  Minus,
  Code,
  Code2,
  Undo,
  Redo,
  Sparkles,
  Palette,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";

interface BlogRichEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: string;
  dir?: "rtl" | "ltr";
}

const ALLOWED_FONTS = [
  { label: "ایران‌یکان (پیش‌فرض)", value: "IRANYekan" },
  { label: "وزیرمتن", value: "Vazirmatn" },
  { label: "استعداد (Estedad)", value: "Estedad" },
  { label: "نسخ عربی (Noto Naskh)", value: "Noto Naskh Arabic" },
  { label: "تاهوما (Tahoma)", value: "Tahoma" },
  { label: "آریال (Arial)", value: "Arial" },
];

const ALLOWED_SIZES = [
  { label: "کوچک (12px)", value: "12px" },
  { label: "معمولی (14px)", value: "14px" },
  { label: "متن بدنه (16px)", value: "16px" },
  { label: "متوسط (18px)", value: "18px" },
  { label: "بزرگ (20px)", value: "20px" },
  { label: "تیتر کوچک (24px)", value: "24px" },
  { label: "تیتر بزرگ (28px)", value: "28px" },
];

const PRESET_COLORS = [
  { label: "مشکی تیره", value: "#0f172a" },
  { label: "آبی ماوی", value: "#0082CA" },
  { label: "خاکستری", value: "#64748b" },
  { label: "سبز زمردی", value: "#059669" },
  { label: "کهربایی", value: "#d97706" },
  { label: "یاقوتی", value: "#e11d48" },
];

// Mirrors backend/blog/sanitizer.py so the editor preview matches what the server stores.
const ALLOWED_TAGS = new Set(["p", "br", "hr", "h2", "h3", "h4", "ul", "ol", "li", "blockquote", "figure", "figcaption", "table", "thead", "tbody", "tr", "th", "td", "span", "strong", "em", "u", "s", "b", "i", "code", "pre", "mark", "sup", "sub", "a", "img", "iframe", "video"]);
const DROPPED_TAGS = new Set(["script", "style", "head", "title", "object", "embed", "noscript", "template", "link", "meta"]);
const VOID_TAGS = new Set(["br", "hr", "img"]);
const TAG_ATTRS: Record<string, string[]> = {
  a: ["href", "title", "target"],
  img: ["src", "alt", "title", "width", "height"],
  iframe: ["src", "width", "height", "title"],
  video: ["src", "poster", "width", "height", "controls"],
};
const SAFE_URL_RE = /^(?:https?:|\/|#|mailto:)[^<>\s"']*$/i;
const SAFE_FONT_RE = /^'?\s*(IRANYekan|Vazirmatn|Estedad|Noto Naskh Arabic|Tahoma|Arial)\s*'?$/i;
const SAFE_SIZE_RE = /^(?:(\d{1,2}(?:\.\d+)?)px|(\d(?:\.\d{1,2})?)em|(\d(?:\.\d{1,2})?)rem)$/;
const SAFE_COLOR_RE = /^#(?:[0-9a-f]{3,8})$|^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(?:,\s*(?:0|1|0?\.\d+)\s*)?\)$|^(?:black|white|red|green|blue|gray|orange|purple|brown|gold|silver|navy|maroon|teal)$/i;
const SAFE_ALIGN_RE = /^(?:start|end|left|right|center|justify|inherit)$/i;
const SAFE_WEIGHT_RE = /^(?:bold|bolder|normal|lighter|[1-9]00)$/i;
const SAFE_DIR_RE = /^(?:rtl|ltr|auto)$/i;
const EMBED_HOSTS = ["aparat.com", "youtube.com", "youtube-nocookie.com"];
const VIDEO_SRC_RE = /^(?:https?:)?\/\/[^<>\s"']+?\.(?:mp4|webm)(?:$|[?#])|^\/.+\.(?:mp4|webm)(?:$|[?#])$/i;

const TOOL_BTN = "inline-flex h-10 w-10 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const TOOL_BTN_MUTED = "inline-flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function normalizeUrl(raw: string): string | null {
  const value = raw.trim();
  if (!value || /^(?:javascript|data|vbscript|file):/i.test(value)) return null;
  if (/^https?:\/\//i.test(value) || value.startsWith("/") || value.startsWith("#") || /^mailto:/i.test(value)) {
    return SAFE_URL_RE.test(value) ? value : null;
  }
  if (!/^[\w.-]+\.[a-z]{2,}(?:[/?#]|$)/i.test(value)) return null;
  const prefixed = `https://${value}`;
  return SAFE_URL_RE.test(prefixed) ? prefixed : null;
}

function sanitizeStyle(raw: string): string {
  const kept: string[] = [];
  for (const part of String(raw || "").replace(/\n/g, " ").split(";")) {
    const decl = part.trim();
    const idx = decl.indexOf(":");
    if (!decl || idx < 0) continue;
    const prop = decl.slice(0, idx).trim().toLowerCase();
    const val = decl.slice(idx + 1).trim().replace(/^["']+|["']+$/g, "").trim();
    if (!val) continue;
    if (prop === "font-family") {
      const m = SAFE_FONT_RE.exec(val);
      if (m) kept.push(`font-family: '${m[1]}'`);
    } else if (prop === "font-size") {
      const m = SAFE_SIZE_RE.exec(val);
      if (!m) continue;
      if (m[1] && Number(m[1]) >= 10 && Number(m[1]) <= 32) kept.push(`font-size: ${m[1]}px`);
      else if ((m[2] || m[3]) && Number(m[2] || m[3]) >= 0.7 && Number(m[2] || m[3]) <= 2.5) kept.push(`font-size: ${m[2] || m[3]}${m[2] ? "em" : "rem"}`);
    } else if (prop === "color" && SAFE_COLOR_RE.test(val)) kept.push(`color: ${val}`);
    else if (prop === "font-weight" && SAFE_WEIGHT_RE.test(val)) kept.push(`font-weight: ${val.toLowerCase()}`);
    else if (prop === "text-align" && SAFE_ALIGN_RE.test(val)) kept.push(`text-align: ${val}`);
  }
  return kept.join("; ");
}

function embedHostAllowed(value: string): boolean {
  try {
    const host = new URL(value.startsWith("//") ? `https:${value}` : value).hostname.toLowerCase();
    return EMBED_HOSTS.some((d) => host === d || host.endsWith(`.${d}`));
  } catch {
    return false;
  }
}

function safeUrlFor(tag: string, attr: string, raw: string): string | null {
  const value = String(raw || "").replace(/[\n\r]/g, " ").trim();
  if (!value) return null;
  if (tag === "iframe" && attr === "src") return /^(?:https?:)?\/\//i.test(value) && embedHostAllowed(value) ? value : null;
  if (tag === "video" && attr === "src") return VIDEO_SRC_RE.test(value) ? value : null;
  if ((attr === "src" || attr === "poster") && (tag === "img" || tag === "video")) {
    if (value.startsWith("//")) return `https:${value}`;
    return SAFE_URL_RE.test(value) ? value : null;
  }
  if (attr === "href") return SAFE_URL_RE.test(value) ? value : null;
  return null;
}

export default function BlogRichEditor({
  value,
  onChange,
  placeholder = "محتوای مقاله را اینجا بنویسید...",
  minHeight = "480px",
  dir = "rtl",
}: BlogRichEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const lastHtmlRef = useRef<string | null>(null);
  const [isSourceMode, setIsSourceMode] = useState(false);
  const [sourceCode, setSourceCode] = useState(value || "");

  // Purely compute word count without effect setState cascading
  const wordCount = useMemo(() => {
    if (!value) return 0;
    const txt = value.replace(/<[^>]*>/g, " ").trim();
    return txt ? txt.split(/\s+/).filter(Boolean).length : 0;
  }, [value]);

  // Dialog Modals
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkText, setLinkText] = useState("");

  const [imageModalOpen, setImageModalOpen] = useState(false);
  const [imageUrl, setImageUrl] = useState("");
  const [imageAlt, setImageAlt] = useState("");
  const [imageCaption, setImageCaption] = useState("");

  const [mediaModalOpen, setMediaModalOpen] = useState(false);
  const [mediaEmbedUrl, setMediaEmbedUrl] = useState("");
  const [mediaType, setMediaType] = useState<"embed" | "video">("embed");
  const [dialogError, setDialogError] = useState("");
  const [fontChoice, setFontChoice] = useState("");
  const [sizeChoice, setSizeChoice] = useState("");

  // Sync incoming value to contentEditable on initial mount or when external prop changes (e.g. switching posts/tabs)
  useEffect(() => {
    if (editorRef.current && !isSourceMode) {
      if (value !== lastHtmlRef.current) {
        editorRef.current.innerHTML = value || "";
        lastHtmlRef.current = value || "";
      }
    }
  }, [value, isSourceMode]);

  const sanitizeClientHtml = (html: string): string => {
    if (typeof window === "undefined") return html;
    const parsed = new DOMParser().parseFromString(html, "text/html");
    const out = document.createElement("div");

    const copyAttrs = (src: Element, dst: Element, tag: string, isFont: boolean) => {
      const allowed = TAG_ATTRS[tag] || [];
      const styles: string[] = [];
      if (isFont) {
        const color = (src.getAttribute("color") || "").trim();
        if (SAFE_COLOR_RE.test(color)) styles.push(`color: ${color}`);
        const face = (src.getAttribute("face") || "").trim();
        if (SAFE_FONT_RE.test(face)) styles.push(sanitizeStyle(`font-family: ${face}`));
      }
      src.getAttributeNames().forEach((name) => {
        const attr = name.toLowerCase();
        const raw = src.getAttribute(name) || "";
        if (attr === "style") {
          const css = sanitizeStyle(raw);
          if (css) styles.push(css);
          return;
        }
        if (attr === "dir") {
          if (SAFE_DIR_RE.test(raw.trim())) dst.setAttribute("dir", raw.trim().toLowerCase());
          return;
        }
        if (!allowed.includes(attr)) return;
        if (attr === "href" || attr === "src" || attr === "poster") {
          const safe = safeUrlFor(tag, attr, raw);
          if (safe) dst.setAttribute(attr, safe);
          return;
        }
        if (attr === "controls") {
          dst.setAttribute("controls", "");
          return;
        }
        const clean = raw.trim().slice(0, 300);
        if (clean) dst.setAttribute(attr, clean);
      });
      const css = styles.join("; ");
      if (css) dst.setAttribute("style", css);
      if (tag === "a" && dst.getAttribute("target") === "_blank") dst.setAttribute("rel", "noopener");
    };

    const walk = (from: Node, to: Node) => {
      Array.from(from.childNodes).forEach((node) => {
        if (node.nodeType === Node.TEXT_NODE) {
          to.appendChild(document.createTextNode(node.textContent || ""));
          return;
        }
        if (node.nodeType !== Node.ELEMENT_NODE) return;
        const el = node as Element;
        const original = el.tagName.toLowerCase();
        if (DROPPED_TAGS.has(original)) return;
        if (original === "html" || original === "body") {
          walk(el, to);
          return;
        }
        // h1 is reserved for the page title; layout divs flatten to paragraphs; legacy <font> becomes <span>.
        const tag = original === "h1" ? "h2" : original === "div" ? "p" : original === "font" ? "span" : original;
        if (!ALLOWED_TAGS.has(tag)) {
          walk(el, to);
          return;
        }
        const dst = document.createElement(tag);
        copyAttrs(el, dst, tag, original === "font");
        if ((tag === "img" || tag === "iframe" || tag === "video") && !dst.getAttribute("src")) return;
        to.appendChild(dst);
        if (VOID_TAGS.has(tag)) return;
        walk(el, dst);
      });
    };

    walk(parsed.body, out);
    return out.innerHTML;
  };

  const handleInput = useCallback(() => {
    if (!editorRef.current) return;
    const rawHtml = editorRef.current.innerHTML;
    const cleaned = sanitizeClientHtml(rawHtml);
    lastHtmlRef.current = cleaned;
    setSourceCode(cleaned);
    onChange(cleaned);
  }, [onChange]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" && e.shiftKey) {
      e.preventDefault();
      execCmd("insertLineBreak");
      return;
    }
  };

  const handleSourceChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newVal = e.target.value;
    setSourceCode(newVal);
    onChange(newVal);
  };

  // Helper to execute document commands safely
  const execCmd = (cmd: string, val: string | undefined = undefined) => {
    if (isSourceMode) return;
    document.execCommand(cmd, false, val);
    handleInput();
    if (editorRef.current) {
      editorRef.current.focus();
    }
  };

  const handleFormatBlock = (tag: string) => {
    execCmd("formatBlock", `<${tag}>`);
  };

  const handleApplyFont = (fontFamily: string) => {
    if (!fontFamily || isSourceMode) return;
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;
    const range = selection.getRangeAt(0);
    const span = document.createElement("span");
    span.style.fontFamily = fontFamily;
    try {
      range.surroundContents(span);
    } catch {
      execCmd("fontName", fontFamily);
    }
    handleInput();
  };

  const handleApplySize = (fontSize: string) => {
    if (!fontSize || isSourceMode) return;
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;
    const range = selection.getRangeAt(0);
    const span = document.createElement("span");
    span.style.fontSize = fontSize;
    try {
      range.surroundContents(span);
    } catch {
      // fallback
    }
    handleInput();
  };

  const handleApplyColor = (color: string) => {
    if (!color || isSourceMode) return;
    try {
      document.execCommand("styleWithCSS", false, "true");
    } catch {
      // fallback
    }
    execCmd("foreColor", color);
    try {
      document.execCommand("styleWithCSS", false, "false");
    } catch {
      // fallback
    }
  };

  const closeLinkModal = () => {
    setLinkModalOpen(false);
    setLinkUrl("");
    setLinkText("");
    setDialogError("");
  };

  const closeImageModal = () => {
    setImageModalOpen(false);
    setImageUrl("");
    setImageAlt("");
    setImageCaption("");
    setDialogError("");
  };

  const closeMediaModal = () => {
    setMediaModalOpen(false);
    setMediaEmbedUrl("");
    setDialogError("");
  };

  const handleInsertLink = () => {
    const url = normalizeUrl(linkUrl);
    if (!url) {
      setDialogError(linkUrl.trim() ? "نشانی پیوند معتبر نیست. آدرس را با https:// یا / شروع کنید." : "نشانی پیوند را وارد کنید.");
      return;
    }
    const text = escapeHtml(linkText.trim());
    if (text) {
      execCmd("insertHTML", `<a href="${escapeHtml(url)}" target="_blank" rel="noopener">${text}</a>`);
    } else {
      execCmd("createLink", url);
    }
    closeLinkModal();
  };

  const handleInsertImage = () => {
    const url = normalizeUrl(imageUrl);
    if (!url || url.startsWith("#") || /^mailto:/i.test(url)) {
      setDialogError(imageUrl.trim() ? "نشانی تصویر معتبر نیست." : "نشانی تصویر را وارد کنید.");
      return;
    }
    const alt = imageAlt.trim() || "تصویر مقاله";
    const caption = imageCaption.trim();
    // Class names are stripped by the server sanitizer; layout comes from .prose rules.
    const img = `<img src="${escapeHtml(url)}" alt="${escapeHtml(alt)}" />`;
    execCmd("insertHTML", caption ? `<figure>${img}<figcaption>${escapeHtml(caption)}</figcaption></figure>` : `<figure>${img}</figure>`);
    closeImageModal();
  };

  const handleInsertMedia = () => {
    const url = mediaEmbedUrl.trim();
    if (!url) {
      setDialogError(mediaType === "embed" ? "لینک ویدیو را وارد کنید." : "نشانی فایل ویدیویی را وارد کنید.");
      return;
    }

    let html = "";
    if (mediaType === "embed") {
      let src = "";
      if (url.includes("aparat.com/v/")) {
        const id = url.split("v/")[1]?.split("/")[0]?.split("?")[0] || "";
        if (id) src = `https://www.aparat.com/video/video/embed/videohash/${encodeURIComponent(id)}/vt/frame`;
      } else if (url.includes("youtube.com/watch")) {
        try {
          const id = new URL(url).searchParams.get("v");
          if (id) src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}`;
        } catch {
          // Invalid URL: reported below as unsupported embed link.
        }
      } else if (url.includes("youtu.be/") || url.includes("youtube.com/shorts/")) {
        const id = url.includes("youtu.be/")
          ? url.split("youtu.be/")[1]?.split("?")[0]?.split("/")[0] || ""
          : url.split("shorts/")[1]?.split("?")[0]?.split("/")[0] || "";
        if (id) src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}`;
      }
      if (!src) {
        setDialogError("لینک باید از آپارات (aparat.com/v/...) یا یوتیوب باشد.");
        return;
      }
      html = `<iframe src="${escapeHtml(src)}" title="ویدیوی مقاله" allowfullscreen></iframe>`;
    } else {
      const videoUrl = normalizeUrl(url);
      if (!videoUrl || !VIDEO_SRC_RE.test(videoUrl)) {
        setDialogError("نشانی فایل باید یک فایل mp4 یا webm مستقیم باشد.");
        return;
      }
      html = `<video src="${escapeHtml(videoUrl)}" controls></video>`;
    }

    execCmd("insertHTML", html);
    closeMediaModal();
  };

  const handleInsertTable = () => {
    const tableHtml = `
      <table class="w-full my-6 border-collapse border border-border rounded-xl overflow-hidden text-sm">
        <thead>
          <tr class="bg-muted text-foreground font-bold border-b border-border">
            <th class="p-3 text-end border-s border-border">عنوان ۱</th>
            <th class="p-3 text-end border-s border-border">عنوان ۲</th>
            <th class="p-3 text-end">عنوان ۳</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border">
          <tr>
            <td class="p-3 border-s border-border">محتوا ۱</td>
            <td class="p-3 border-s border-border">محتوا ۲</td>
            <td class="p-3">محتوا ۳</td>
          </tr>
          <tr>
            <td class="p-3 border-s border-border">محتوا ۴</td>
            <td class="p-3 border-s border-border">محتوا ۵</td>
            <td class="p-3">محتوا ۶</td>
          </tr>
        </tbody>
      </table>
    `;
    execCmd("insertHTML", tableHtml);
  };

  // Clean paste handler to prevent disallowed markup injection
  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const text = e.clipboardData.getData("text/plain");
    const html = e.clipboardData.getData("text/html");

    if (html) {
      const cleaned = sanitizeClientHtml(html);
      execCmd("insertHTML", cleaned);
    } else {
      execCmd("insertText", text);
    }
  };

  return (
    <div className="w-full border border-border rounded-2xl bg-card overflow-hidden flex flex-col font-sans">
      {/* Toolbar */}
      <div className="bg-muted border-b border-border p-2 flex flex-wrap items-center gap-1.5 select-none" dir="rtl">
        {/* Undo / Redo */}
        <div className="flex items-center bg-card rounded-lg border border-border p-0.5">
          <button
            type="button"
            onClick={() => execCmd("undo")}
            className={TOOL_BTN_MUTED}
            aria-label="بازگردانی (Undo)"
            title="بازگردانی (Undo)"
          >
            <Undo aria-hidden="true" className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => execCmd("redo")}
            className={TOOL_BTN_MUTED}
            aria-label="تکرار (Redo)"
            title="تکرار (Redo)"
          >
            <Redo aria-hidden="true" className="w-4 h-4" />
          </button>
        </div>

        {/* Headings */}
        <div className="flex items-center bg-card rounded-lg border border-border p-0.5">
          <button
            type="button"
            onClick={() => handleFormatBlock("p")}
            className={TOOL_BTN + " w-auto gap-1 px-3 text-xs font-semibold"}
            aria-label="پاراگراف عادی"
            title="پاراگراف عادی"
          >
            <Pilcrow aria-hidden="true" className="w-3.5 h-3.5" />
            <span>متن</span>
          </button>
          <button
            type="button"
            onClick={() => handleFormatBlock("h2")}
            className={TOOL_BTN}
            aria-label="تیتر اصلی ۲ (H2)"
            title="تیتر اصلی ۲ (H2)"
          >
            <Heading2 aria-hidden="true" className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleFormatBlock("h3")}
            className={TOOL_BTN}
            aria-label="زیرتیتر ۳ (H3)"
            title="زیرتیتر ۳ (H3)"
          >
            <Heading3 aria-hidden="true" className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleFormatBlock("h4")}
            className={TOOL_BTN}
            aria-label="بخش ۴ (H4)"
            title="بخش ۴ (H4)"
          >
            <Heading4 aria-hidden="true" className="w-4 h-4" />
          </button>
        </div>

        {/* Inline formatting */}
        <div className="flex items-center bg-card rounded-lg border border-border p-0.5">
          <button
            type="button"
            onClick={() => execCmd("bold")}
            className={TOOL_BTN}
            aria-label="ضخیم (Bold)"
            title="ضخیم (Bold)"
          >
            <Bold aria-hidden="true" className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => execCmd("italic")}
            className={TOOL_BTN}
            aria-label="کج (Italic)"
            title="کج (Italic)"
          >
            <Italic aria-hidden="true" className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => execCmd("underline")}
            className={TOOL_BTN}
            aria-label="خط زیر (Underline)"
            title="خط زیر (Underline)"
          >
            <Underline aria-hidden="true" className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => execCmd("strikeThrough")}
            className={TOOL_BTN}
            aria-label="خط‌خورده (Strike)"
            title="خط‌خورده (Strike)"
          >
            <Strikethrough aria-hidden="true" className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleFormatBlock("pre")}
            className={TOOL_BTN}
            aria-label="کد یا متن خام"
            title="کد یا متن خام"
          >
            <Code aria-hidden="true" className="w-4 h-4" />
          </button>
        </div>

        {/* Alignment */}
        <div className="flex items-center bg-card rounded-lg border border-border p-0.5">
          <button
            type="button"
            onClick={() => execCmd("justifyRight")}
            className={TOOL_BTN}
            aria-label="راست‌چین"
            title="راست‌چین"
          >
            <AlignRight aria-hidden="true" className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => execCmd("justifyCenter")}
            className={TOOL_BTN}
            aria-label="وسط‌چین"
            title="وسط‌چین"
          >
            <AlignCenter aria-hidden="true" className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => execCmd("justifyLeft")}
            className={TOOL_BTN}
            aria-label="چپ‌چین"
            title="چپ‌چین"
          >
            <AlignLeft aria-hidden="true" className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => execCmd("justifyFull")}
            className={TOOL_BTN}
            aria-label="هم‌تراز (Justify)"
            title="هم‌تراز (Justify)"
          >
            <AlignJustify aria-hidden="true" className="w-4 h-4" />
          </button>
        </div>

        {/* Lists & Quotes */}
        <div className="flex items-center bg-card rounded-lg border border-border p-0.5">
          <button
            type="button"
            onClick={() => execCmd("insertUnorderedList")}
            className={TOOL_BTN}
            aria-label="لیست نشانه‌دار"
            title="لیست نشانه‌دار"
          >
            <List aria-hidden="true" className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => execCmd("insertOrderedList")}
            className={TOOL_BTN}
            aria-label="لیست شماره‌دار"
            title="لیست شماره‌دار"
          >
            <ListOrdered aria-hidden="true" className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleFormatBlock("blockquote")}
            className={TOOL_BTN}
            aria-label="نقل‌قول"
            title="نقل‌قول"
          >
            <Quote aria-hidden="true" className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => execCmd("insertHorizontalRule")}
            className={TOOL_BTN}
            aria-label="خط افقی جداکننده"
            title="خط افقی جداکننده"
          >
            <Minus aria-hidden="true" className="w-4 h-4" />
          </button>
        </div>

        {/* Fonts & Sizes */}
        <div className="flex items-center gap-1 bg-card rounded-lg border border-border p-1">
          <select
            value={fontChoice}
            onChange={(e) => {
              const v = e.target.value;
              setFontChoice(v);
              handleApplyFont(v);
              setFontChoice("");
            }}
            aria-label="فونت"
            className="h-10 text-xs bg-transparent border-0 text-foreground cursor-pointer outline-none font-medium rounded focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="" disabled>فونت...</option>
            {ALLOWED_FONTS.map((f) => (
              <option key={f.value} value={f.value}>{f.label}</option>
            ))}
          </select>

          <span className="text-foreground">|</span>

          <select
            value={sizeChoice}
            onChange={(e) => {
              const v = e.target.value;
              setSizeChoice(v);
              handleApplySize(v);
              setSizeChoice("");
            }}
            aria-label="اندازه قلم"
            className="h-10 text-xs bg-transparent border-0 text-foreground cursor-pointer outline-none font-medium rounded focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="" disabled>اندازه...</option>
            {ALLOWED_SIZES.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </div>

        {/* Color Palette */}
        <div className="flex items-center gap-1 bg-card rounded-lg border border-border p-1">
          <Palette aria-hidden="true" className="w-3.5 h-3.5 text-muted-foreground me-0.5" />
          {PRESET_COLORS.map((c) => (
            <button
              key={c.value}
              type="button"
              onClick={() => handleApplyColor(c.value)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={c.label}
              title={c.label}
            >
              <span className="h-4 w-4 rounded-full border border-border" style={{ backgroundColor: c.value }} aria-hidden="true" />
            </button>
          ))}
        </div>

        {/* Media Inserts */}
        <div className="flex items-center bg-card rounded-lg border border-border p-0.5">
          <button
            type="button"
            onClick={() => setLinkModalOpen(true)}
            className={TOOL_BTN}
            aria-label="افزودن لینک"
            title="افزودن لینک"
          >
            <LinkIcon aria-hidden="true" className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setImageModalOpen(true)}
            className={TOOL_BTN}
            aria-label="افزودن تصویر"
            title="افزودن تصویر"
          >
            <ImageIcon aria-hidden="true" className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setMediaModalOpen(true)}
            className={TOOL_BTN}
            aria-label="افزودن ویدیو یا آپارات"
            title="افزودن ویدیو یا آپارات"
          >
            <Video aria-hidden="true" className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleInsertTable}
            className={TOOL_BTN}
            aria-label="افزودن جدول"
            title="افزودن جدول"
          >
            <TableIcon aria-hidden="true" className="w-4 h-4" />
          </button>
        </div>

        {/* Source Code Toggle */}
        <div className="me-auto flex items-center">
          <button
            type="button"
            onClick={() => {
              if (!isSourceMode) {
                setSourceCode(editorRef.current?.innerHTML || value || "");
              }
              setIsSourceMode(!isSourceMode);
            }}
            aria-pressed={isSourceMode}
            className={`inline-flex h-10 items-center gap-1.5 px-3 text-xs font-bold rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              isSourceMode
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-card text-foreground border-border hover:bg-accent"
            }`}
          >
            <Code2 aria-hidden="true" className="w-3.5 h-3.5" />
            <span>{isSourceMode ? "ویرایشگر بصری" : "کد HTML"}</span>
          </button>
        </div>
      </div>

      {/* Editor Body */}
      <div className="relative flex-1 p-4 bg-card" style={{ minHeight }}>
        {isSourceMode ? (
          <textarea
            value={sourceCode}
            onChange={handleSourceChange}
            dir="ltr"
            aria-label="کد HTML محتوا"
            className="w-full h-full font-mono text-xs text-foreground bg-muted p-4 rounded-xl outline-none resize-y focus-visible:ring-2 focus-visible:ring-ring"
            style={{ minHeight }}
            placeholder="<p>HTML محتوا را اینجا وارد کنید...</p>"
          />
        ) : (
          <div
            ref={editorRef}
            contentEditable
            role="textbox"
            aria-multiline="true"
            aria-label="محتوای مقاله"
            onInput={handleInput}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            dir={dir}
            className="prose max-w-none outline-none focus:outline-none min-h-[480px] text-foreground leading-relaxed font-sans text-sm selection:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring"
            style={{ minHeight }}
            data-placeholder={placeholder}
          />
        )}
      </div>

      {/* Footer Info */}
      <div className="bg-muted border-t border-border px-4 py-2 flex items-center justify-between text-xs text-muted-foreground" dir="rtl">
        <div className="flex items-center gap-3">
          <span>
            تعداد کلمات: <strong className="text-foreground font-bold">{wordCount.toLocaleString("fa-IR")}</strong>
          </span>
          <span>•</span>
          <span>
            زمان تقریبی مطالعه: <strong className="text-foreground font-bold">{Math.max(1, Math.round(wordCount / 200)).toLocaleString("fa-IR")} دقیقه</strong>
          </span>
        </div>
        <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
          <Sparkles aria-hidden="true" className="w-3 h-3 text-primary" />
          <span>قالب‌بندی مطابق استاندارد امنیتی وبلاگ</span>
        </div>
      </div>

      {/* Link Dialog */}
      <Dialog open={linkModalOpen} onOpenChange={(open) => { if (!open) setDialogError(""); setLinkModalOpen(open); }}>
        <DialogContent className="sm:max-w-[425px] font-sans" dir="rtl">
          <DialogHeader>
            <DialogTitle className="text-end">درج یا ویرایش پیوند (لینک)</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-3">
            <div>
              <label htmlFor="blog-link-url" className="text-xs font-semibold text-muted-foreground mb-1 block">آدرس پیوند (URL)</label>
              <Input
                id="blog-link-url"
                placeholder="https://..."
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                dir="ltr"
                aria-invalid={!!dialogError}
                aria-describedby={dialogError ? "blog-dialog-error" : undefined}
              />
            </div>
            <div>
              <label htmlFor="blog-link-text" className="text-xs font-semibold text-muted-foreground mb-1 block">متن نمایشی (اختیاری)</label>
              <Input
                id="blog-link-text"
                placeholder="متن دلخواه پیوند..."
                value={linkText}
                onChange={(e) => setLinkText(e.target.value)}
              />
            </div>
            {dialogError && (
              <p id="blog-dialog-error" role="alert" className="text-xs font-medium text-destructive">{dialogError}</p>
            )}
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="ghost" onClick={closeLinkModal}>انصراف</Button>
            <Button type="button" onClick={handleInsertLink} className="bg-primary text-primary-foreground hover:bg-primary-hover">درج پیوند</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Image Dialog */}
      <Dialog open={imageModalOpen} onOpenChange={(open) => { if (!open) setDialogError(""); setImageModalOpen(open); }}>
        <DialogContent className="sm:max-w-[425px] font-sans" dir="rtl">
          <DialogHeader>
            <DialogTitle className="text-end">درج تصویر در محتوا</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-3">
            <div>
              <label htmlFor="blog-image-url" className="text-xs font-semibold text-muted-foreground mb-1 block">آدرس تصویر (URL)</label>
              <Input
                id="blog-image-url"
                placeholder="https://... یا /media/..."
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                dir="ltr"
                aria-invalid={!!dialogError}
                aria-describedby={dialogError ? "blog-dialog-error" : undefined}
              />
            </div>
            <div>
              <label htmlFor="blog-image-alt" className="text-xs font-semibold text-muted-foreground mb-1 block">متن جایگزین (Alt Text)</label>
              <Input
                id="blog-image-alt"
                placeholder="توضیح کوتاه تصویر برای سئو..."
                value={imageAlt}
                onChange={(e) => setImageAlt(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="blog-image-caption" className="text-xs font-semibold text-muted-foreground mb-1 block">زیرنویس تصویر (اختیاری)</label>
              <Input
                id="blog-image-caption"
                placeholder="توضیح زیر تصویر..."
                value={imageCaption}
                onChange={(e) => setImageCaption(e.target.value)}
              />
            </div>
            {dialogError && (
              <p id="blog-dialog-error" role="alert" className="text-xs font-medium text-destructive">{dialogError}</p>
            )}
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="ghost" onClick={closeImageModal}>انصراف</Button>
            <Button type="button" onClick={handleInsertImage} className="bg-primary text-primary-foreground hover:bg-primary-hover">درج تصویر</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Media / Video Dialog */}
      <Dialog open={mediaModalOpen} onOpenChange={(open) => { if (!open) setDialogError(""); setMediaModalOpen(open); }}>
        <DialogContent className="sm:max-w-[425px] font-sans" dir="rtl">
          <DialogHeader>
            <DialogTitle className="text-end">درج ویدیو یا فریم چندرسانه‌ای</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-3">
            <div className="flex gap-2">
              <Button
                type="button"
                variant={mediaType === "embed" ? "default" : "outline"}
                aria-pressed={mediaType === "embed"}
                className={mediaType === "embed" ? "bg-primary text-primary-foreground" : ""}
                onClick={() => { setMediaType("embed"); setDialogError(""); }}
              >
                آپارات / یوتیوب
              </Button>
              <Button
                type="button"
                variant={mediaType === "video" ? "default" : "outline"}
                aria-pressed={mediaType === "video"}
                className={mediaType === "video" ? "bg-primary text-primary-foreground" : ""}
                onClick={() => { setMediaType("video"); setDialogError(""); }}
              >
                فایل ویدیویی (.mp4 / .webm)
              </Button>
            </div>
            <div>
              <label htmlFor="blog-media-url" className="text-xs font-semibold text-muted-foreground mb-1 block">
                {mediaType === "embed" ? "لینک ویدیو در آپارات یا یوتیوب" : "آدرس مستقیم فایل MP4 یا WebM"}
              </label>
              <Input
                id="blog-media-url"
                placeholder={mediaType === "embed" ? "https://www.aparat.com/v/xyz..." : "https://domain.com/video.mp4"}
                value={mediaEmbedUrl}
                onChange={(e) => setMediaEmbedUrl(e.target.value)}
                dir="ltr"
                aria-invalid={!!dialogError}
                aria-describedby={dialogError ? "blog-dialog-error" : undefined}
              />
            </div>
            {dialogError && (
              <p id="blog-dialog-error" role="alert" className="text-xs font-medium text-destructive">{dialogError}</p>
            )}
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="ghost" onClick={closeMediaModal}>انصراف</Button>
            <Button type="button" onClick={handleInsertMedia} className="bg-primary text-primary-foreground hover:bg-primary-hover">درج رسانه</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
