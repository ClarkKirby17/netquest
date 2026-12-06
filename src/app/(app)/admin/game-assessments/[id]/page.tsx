import { GameAssessmentEditorView, type EditorProps } from "./EditorView";

/* Module games live under /admin/game-assessments, arcade games under
   /admin/arcade (so the right sidebar item lights up). Same editor:
   ./EditorView.tsx (not a page file, so it can export the shared view). */
export default function GameAssessmentEditor(props: EditorProps) {
  return GameAssessmentEditorView(props, "/admin/game-assessments");
}
