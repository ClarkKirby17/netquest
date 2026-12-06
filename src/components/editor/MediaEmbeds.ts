import { Node, mergeAttributes } from "@tiptap/react";
import { isBlobVideoUrl, isYouTubeId, youtubeEmbedUrl } from "@/lib/embeds";

/* Two editor blocks for lesson videos. Saved as a placeholder <div>
   (see lib/embeds.ts); shown in the editor as a live preview. */

function frame(label: string, child: HTMLElement) {
  const dom = document.createElement("div");
  dom.className = "nq-embed nq-embed-edit";
  dom.contentEditable = "false";
  const tag = document.createElement("span");
  tag.className = "nq-embed-tag";
  tag.textContent = label;
  dom.append(child, tag);
  return dom;
}

export const YouTubeEmbed = Node.create({
  name: "youtubeEmbed",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      id: {
        default: null,
        parseHTML: (el: HTMLElement) => el.getAttribute("data-youtube"),
        renderHTML: (attrs: { id: string | null }) => ({ "data-youtube": attrs.id }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-youtube]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes)];
  },

  addNodeView() {
    return ({ node }) => {
      const id = String(node.attrs.id ?? "");
      if (!isYouTubeId(id)) {
        const bad = document.createElement("div");
        bad.textContent = "Invalid YouTube video (it will be removed on save)";
        return { dom: frame("YouTube", bad) };
      }
      const iframe = document.createElement("iframe");
      iframe.src = youtubeEmbedUrl(id);
      iframe.title = "YouTube video";
      iframe.setAttribute("allowfullscreen", "");
      iframe.setAttribute("loading", "lazy");
      return { dom: frame("YouTube · plays in full for students", iframe) };
    };
  },
});

export const VideoEmbed = Node.create({
  name: "videoEmbed",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      src: {
        default: null,
        parseHTML: (el: HTMLElement) => el.getAttribute("data-video"),
        renderHTML: (attrs: { src: string | null }) => ({ "data-video": attrs.src }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-video]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes)];
  },

  addNodeView() {
    return ({ node }) => {
      const src = String(node.attrs.src ?? "");
      if (!isBlobVideoUrl(src)) {
        const bad = document.createElement("div");
        bad.textContent = "Invalid video (it will be removed on save)";
        return { dom: frame("Video", bad) };
      }
      const video = document.createElement("video");
      video.src = src;
      video.controls = true;
      video.preload = "metadata";
      video.playsInline = true;
      return { dom: frame("Uploaded video", video) };
    };
  },
});
