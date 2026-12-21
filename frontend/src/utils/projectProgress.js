/**
 * Where a project is in the NestAI workflow, and the single most useful next action.
 * Works from the project summary returned by the projects/dashboard services.
 */
export const WORKFLOW_STEPS = ["Rooms", "Design", "Materials"];

export function projectProgress(project) {
  const hasRooms = (project.roomCount ?? project.rooms?.length ?? 0) > 0;
  const hasDesigns = (project.designCount ?? 0) > 0;
  const hasSelected = Boolean(project.selectedDesign);
  const hasMaterials = (project.estimatedTotal ?? 0) > 0;
  const id = project.id;
  const review = { label: "Review budget", hint: "Check the full cost with labour, delivery and GST.", to: `/budget?project=${id}` };

  // completed = number of finished steps (0–3). A completed project is done whatever else is recorded.
  if (project.status === "Completed") return { completed: 3, next: review };
  if (!hasRooms) return { completed: 0, next: { label: "Add rooms", hint: "Enter room dimensions to get started.", to: `/projects/${id}` } };
  if (!hasDesigns) return { completed: 1, next: { label: "Generate designs", hint: "Create AI concepts for your rooms.", to: `/design-studio?project=${id}` } };
  if (!hasSelected) return { completed: 1, next: { label: "Choose a design", hint: "Pick your preferred concept.", to: `/design-studio?project=${id}` } };
  if (!hasMaterials) return { completed: 2, next: { label: "Add materials", hint: "Choose materials and suppliers.", to: `/budget?project=${id}` } };
  return { completed: 3, next: review };
}
