"use client";

import { useEditor, EditorContent } from "@tiptap/react";
import { useRef, useState } from "react";
import { uploadImage } from "@/lib/uploads";
import { upload } from "@vercel/blob/client";
import { YouTubeEmbed, VideoEmbed } from "./MediaEmbeds";
import { LessonCheck } from "./LessonCheckNode";
import { parseYouTubeId, VIDEO_MAX_BYTES, VIDEO_TYPES } from "@/lib/embeds";
import StarterKit from "@tiptap/starter-kit";
import Table from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import Link from "@tiptap/extension-link";
import Image from "@tiptap/extension-image";
import Placeholder from "@tiptap/extension-placeholder";
import {
  Bold, Italic, Strikethrough, Code, Heading2, Heading3, List, ListOrdered,
  Quote, Minus, Link2, Image as ImageIcon, Table as TableIcon,
  Rows3, Columns3, Trash2, Undo2, Redo2, SquareSplitVertical,
  Upload, Loader2, Youtube, Film, ListChecks } from "lucide-react";
import { cn } from "@/lib/utils";

/* The editor the old plain <textarea> should have been: bold, italic,
   headings, lists, real tables with row/column controls, links,
   images, and a [[page]] break button for the paginated reader. */

export default function RichEditor({
  name,
  initialHtml = "",
  placeholder = "Write the lesson…" }: {
  name: string;
  initialHtml?: string;
  placeholder?: string;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const videoInput = useRef<HTMLInputElement>(null);
  const [videoPct, setVideoPct] = useState<number | null>(null);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] } }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      Link.configure({ openOnClick: false, autolink: true }),
      Image,
      YouTubeEmbed,
      VideoEmbed,
      LessonCheck,
      Placeholder.configure({ placeholder }),
    ],
    content: initialHtml,
    editorProps: {
      attributes: {
        class:
          "nq-editor-body focus:outline-none min-h-[320px] px-4 py-3 text-[.95rem] leading-relaxed" } } });

  if (!editor) {
    return (
      <div className="rounded-[10px] border border-[var(--color-line)] bg-[rgba(255,255,255,.02)] p-4">
        <div className="h-64 animate-pulse rounded-md bg-[rgba(255,255,255,.04)]" />
      </div>
    );
  }

  const addLink = () => {
    const prev = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("Link URL", prev ?? "https://");
    if (url === null) return;
    if (url === "") {
      editor.chain().focus().unsetLink().run();
      return;
    }
    editor.chain().focus().setLink({ href: url }).run();
  };

  const addImage = () => {
    const url = window.prompt("Image URL (https://…)");
    if (url) editor.chain().focus().setImage({ src: url }).run();
  };

  /* Upload straight from the toolbar; pasting a URL still works for
     images already hosted elsewhere. */
  const handleFile = async (file: File) => {
    setUploading(true);
    setUploadError(null);
    const data = new FormData();
    data.append("file", file);
    const res = await uploadImage(data);
    setUploading(false);

    /* Only insert when there is a real URL. Inserting on a failed
       upload was leaving <img> tags with no usable src, which students
       then saw as broken-image icons. */
    if (res.error || !res.url) {
      setUploadError(res.error ?? "Upload failed — no URL was returned.");
      return;
    }
    editor.chain().focus().setImage({ src: res.url }).run();
  };

  /* YouTube: the lesson keeps only the video id; the reader builds the
     player (youtube-nocookie.com) when a student opens the page. */
  const addYouTube = () => {
    const raw = window.prompt("YouTube link (watch, youtu.be, shorts or embed link)");
    if (!raw) return;
    const id = parseYouTubeId(raw);
    if (!id) {
      setUploadError("That doesn't look like a YouTube video link.");
      return;
    }
    setUploadError(null);
    editor.chain().focus().insertContent({ type: "youtubeEmbed", attrs: { id } }).run();
  };

  /* Videos go straight from this browser to Blob storage (the app's
     server can't take files this big). /api/blob/video checks the
     signed-in role and pins type and size before handing out a token. */
  const handleVideo = async (file: File) => {
    setUploadError(null);
    if (!(VIDEO_TYPES as readonly string[]).includes(file.type)) {
      setUploadError("Videos must be MP4 or WebM.");
      return;
    }
    if (file.size > VIDEO_MAX_BYTES) {
      setUploadError(`That video is ${(file.size / 1048576).toFixed(0)} MB. The limit is ${VIDEO_MAX_BYTES / 1048576} MB — compress it, or upload it to YouTube and use the YouTube button.`);
      return;
    }
    const ext = file.type === "video/webm" ? "webm" : "mp4";
    const base =
      file.name.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]/g, "-").replace(/-+/g, "-").slice(0, 40) || "video";
    setVideoPct(0);
    try {
      const blob = await upload(`lesson-videos/${base}.${ext}`, file, {
        access: "public",
        handleUploadUrl: "/api/blob/video",
        contentType: file.type,
        multipart: file.size > 20 * 1048576,
        onUploadProgress: ({ percentage }) => setVideoPct(Math.round(percentage)),
      });
      editor.chain().focus().insertContent({ type: "videoEmbed", attrs: { src: blob.url } }).run();
    } catch (e) {
      console.error("Video upload failed:", e);
      setUploadError("Video upload failed. Check your connection and try again.");
    } finally {
      setVideoPct(null);
    }
  };

  const addPageBreak = () => {
    /* The reader splits lesson content on a paragraph containing
       exactly [[page]] — same convention as v1. */
    editor.chain().focus().insertContent("<p>[[page]]</p>").run();
  };

  const inTable = editor.isActive("table");

  return (
    <div className="overflow-hidden rounded-[10px] border border-[var(--color-line)] bg-[rgba(255,255,255,.02)] focus-within:border-[var(--color-signal)]">
      {/* toolbar */}
      <div className="flex flex-wrap items-center gap-0.5 border-b border-[var(--color-line)] bg-[var(--color-deep)] px-2 py-1.5">
        <Btn on={() => editor.chain().focus().toggleBold().run()} active={editor.isActive("bold")} label="Bold"><Bold size={15} /></Btn>
        <Btn on={() => editor.chain().focus().toggleItalic().run()} active={editor.isActive("italic")} label="Italic"><Italic size={15} /></Btn>
        <Btn on={() => editor.chain().focus().toggleStrike().run()} active={editor.isActive("strike")} label="Strikethrough"><Strikethrough size={15} /></Btn>
        <Btn on={() => editor.chain().focus().toggleCode().run()} active={editor.isActive("code")} label="Inline code"><Code size={15} /></Btn>

        <Sep />

        <Btn on={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} active={editor.isActive("heading", { level: 2 })} label="Heading"><Heading2 size={15} /></Btn>
        <Btn on={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} active={editor.isActive("heading", { level: 3 })} label="Subheading"><Heading3 size={15} /></Btn>
        <Btn on={() => editor.chain().focus().toggleBulletList().run()} active={editor.isActive("bulletList")} label="Bullet list"><List size={15} /></Btn>
        <Btn on={() => editor.chain().focus().toggleOrderedList().run()} active={editor.isActive("orderedList")} label="Numbered list"><ListOrdered size={15} /></Btn>
        <Btn on={() => editor.chain().focus().toggleBlockquote().run()} active={editor.isActive("blockquote")} label="Quote"><Quote size={15} /></Btn>
        <Btn on={() => editor.chain().focus().setHorizontalRule().run()} label="Divider"><Minus size={15} /></Btn>

        <Sep />

        <Btn on={addLink} active={editor.isActive("link")} label="Link"><Link2 size={15} /></Btn>
        <Btn on={addImage} label="Image from URL"><ImageIcon size={15} /></Btn>
        <Btn
          on={() => fileInput.current?.click()}
          label={uploading ? "Uploading…" : "Upload an image"}
        >
          {uploading ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
        </Btn>
        <Btn on={addYouTube} label="YouTube video"><Youtube size={15} /></Btn>
        <Btn
          on={() => videoPct === null && videoInput.current?.click()}
          label={videoPct !== null ? `Uploading video… ${videoPct}%` : "Upload a video (MP4/WebM, up to 200 MB)"}
        >
          {videoPct !== null ? <Loader2 size={15} className="animate-spin" /> : <Film size={15} />}
        </Btn>
        <Btn
          on={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
          active={inTable}
          label="Insert table"
        >
          <TableIcon size={15} />
        </Btn>

        {inTable && (
          <>
            <Btn on={() => editor.chain().focus().addRowAfter().run()} label="Add row"><Rows3 size={15} /></Btn>
            <Btn on={() => editor.chain().focus().addColumnAfter().run()} label="Add column"><Columns3 size={15} /></Btn>
            <Btn on={() => editor.chain().focus().deleteTable().run()} label="Delete table"><Trash2 size={15} /></Btn>
          </>
        )}

        <Sep />

        <Btn on={addPageBreak} label="Page break — splits the lesson into reader pages">
          <SquareSplitVertical size={15} />
        </Btn>
        <Btn
          on={() => editor.chain().focus().insertContent({ type: "lessonCheck", attrs: { spec: "", autoOpen: true } }).run()}
          label="Mini quiz — students must answer it correctly to go to the next page"
        >
          <ListChecks size={15} />
        </Btn>

        <div className="ml-auto flex items-center gap-0.5">
          <Btn on={() => editor.chain().focus().undo().run()} label="Undo"><Undo2 size={15} /></Btn>
          <Btn on={() => editor.chain().focus().redo().run()} label="Redo"><Redo2 size={15} /></Btn>
        </div>
      </div>

      <input
        ref={fileInput}
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFile(f);
          e.target.value = "";
        }}
      />

      <input
        ref={videoInput}
        type="file"
        accept="video/mp4,video/webm"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleVideo(f);
          e.target.value = "";
        }}
      />

      {videoPct !== null && (
        <div className="border-b border-[var(--color-line)] px-4 py-2.5 text-sm text-[var(--color-muted)]">
          <div className="mb-1.5 flex justify-between">
            <span>Uploading video — keep this page open and don&apos;t save until it finishes.</span>
            <span className="font-[family-name:var(--font-mono-src)]">{videoPct}%</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-[rgba(255,255,255,.06)]">
            <div className="h-full bg-[var(--color-signal)] transition-[width]" style={{ width: `${videoPct}%` }} />
          </div>
        </div>
      )}

      {uploadError && (
        <div className="border-b border-[var(--color-line)] bg-[rgba(255,77,109,.08)] px-4 py-2.5 text-sm text-[var(--color-alert)]">
          {uploadError}
        </div>
      )}

      <EditorContent editor={editor} />

      {/* the HTML travels with the form */}
      <HiddenSync name={name} editor={editor} />

      <div className="border-t border-[var(--color-line)] px-4 py-2 font-[family-name:var(--font-mono-src)] text-[.65rem] text-[var(--color-muted)]">
        tip: the page-break button splits this lesson into pages in the student reader · videos play in full for students · a mini quiz locks the next page until it’s answered
      </div>
    </div>
  );
}

/* Keeps a hidden input in sync so a plain <form action=…> submit
   carries the editor HTML without any extra JS. */
function HiddenSync({ name, editor }: { name: string; editor: ReturnType<typeof useEditor> }) {
  return (
    <input
      type="hidden"
      name={name}
      value={editor?.getHTML() ?? ""}
      readOnly
    />
  );
}

function Btn({
  on, active, label, children }: {
  on: () => void; active?: boolean; label: string; children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={on}
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={cn(
        "flex h-8 w-8 items-center justify-center rounded-md transition-colors duration-100",
        active
          ? "bg-[var(--color-signal-soft)] text-[var(--color-signal)]"
          : "text-[var(--color-muted)] hover:bg-[rgba(255,255,255,.05)] hover:text-[var(--color-text)]"
      )}
    >
      {children}
    </button>
  );
}

function Sep() {
  return <span className="mx-1 h-5 w-px bg-[var(--color-line)]" aria-hidden />;
}
