import { GameAssessmentEditorView } from "../../game-assessments/[id]/EditorView";

/* /admin/assessment-task/[id]: the shared game editor, under Assessment task. */
export default function AssessmentTaskEditor(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; saved?: string; error?: string; edit?: string }>;
}) {
  return GameAssessmentEditorView(props, "/admin/assessment-task");
}
