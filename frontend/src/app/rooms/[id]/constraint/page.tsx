import { ConstraintForm } from "./constraint-form";

export default async function ConstraintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ConstraintForm roomId={id} />;
}