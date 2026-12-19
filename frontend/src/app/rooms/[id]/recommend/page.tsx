import { Recommend } from "./recommend";

export default async function RecommendPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <Recommend roomId={id} />;
}