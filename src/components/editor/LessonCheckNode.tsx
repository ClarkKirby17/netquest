"use client";

import { useEffect, useState } from "react";
import { Node, mergeAttributes } from "@tiptap/react";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { HelpCircle, Pencil, Trash2 } from "lucide-react";
import CheckBuilder from "./CheckBuilder";
import { blankCheck, CHECK_KIND_LABEL, decodeCheck, encodeCheck, type CheckSpec } from "@/lib/lesson-checks/spec";

/* A mini quiz block in the lesson editor. Saved as
   <div data-quiz="…"></div>; the student reader turns it into a quiz
   without the answer (see lib/lesson-checks). */
export const LessonCheck = Node.create({
  name: "lessonCheck",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      spec: {
        default: "",
        parseHTML: (el: HTMLElement) => el.getAttribute("data-quiz") ?? "",
        renderHTML: (attrs: { spec: string }) => ({ "data-quiz": attrs.spec }),
      },
      /* Editor-only: open the builder right after inserting. Never saved. */
      autoOpen: { default: false, parseHTML: () => false, renderHTML: () => ({}) },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-quiz]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes)];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CheckView);
  },
});

function CheckView({ node, updateAttributes, deleteNode, selected }: NodeViewProps) {
  const spec = decodeCheck(String(node.attrs.spec ?? ""));
  const [open, setOpen] = useState(false);
  const fresh = Boolean(node.attrs.autoOpen);

  useEffect(() => {
    if (fresh) setOpen(true);
  }, [fresh]);

  const save = (next: CheckSpec) => {
    updateAttributes({ spec: encodeCheck(next), autoOpen: false });
    setOpen(false);
  };
  const cancel = () => {
    setOpen(false);
    /* Cancelling a brand-new quiz removes the empty block. */
    if (fresh) deleteNode();
  };

  return (
    <NodeViewWrapper
      className="nq-check-edit"
      data-selected={selected || undefined}
      contentEditable={false}
    >
      <div className="flex items-start gap-3">
        <HelpCircle size={18} className="mt-0.5 shrink-0 text-[var(--color-signal)]" />
        <div className="min-w-0 flex-1">
          <div className="font-[family-name:var(--font-mono-src)] text-[.65rem] uppercase tracking-[.14em] text-[var(--color-muted)]">
            Mini quiz · {spec ? CHECK_KIND_LABEL[spec.kind] : "incomplete"} · must be answered to continue
          </div>
          <div className="mt-1 truncate text-[.95rem]">
            {spec?.prompt || <span className="text-[var(--color-alert)]">Not set up yet: it will be removed on save</span>}
          </div>
        </div>
        <button type="button" onClick={() => setOpen(true)} className="btn btn-ghost px-2.5 py-1 text-[.8rem]">
          <Pencil size={13} /> Edit
        </button>
        <button
          type="button"
          onClick={() => deleteNode()}
          aria-label="Remove quiz"
          className="rounded-md p-1.5 text-[var(--color-muted)] hover:text-[var(--color-alert)]"
        >
          <Trash2 size={15} />
        </button>
      </div>

      {open && (
        <CheckBuilder
          initial={spec ?? blankCheck("mc")}
          onSave={save}
          onCancel={cancel}
        />
      )}
    </NodeViewWrapper>
  );
}
