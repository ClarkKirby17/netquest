import { GameAssessmentEditorView } from "../../game-assessments/[id]/EditorView";

/* /admin/arcade/[id]: the shared game editor, under Arcade games. */
export default function ArcadeGameEditor(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; saved?: string; error?: string; edit?: string }>;
}) {
  return GameAssessmentEditorView(props, "/admin/arcade");
}
