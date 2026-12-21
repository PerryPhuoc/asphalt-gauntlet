import TrackSelection from "@/components/TrackSelection";
import { getPublicGauntletData } from "@/lib/public-data";
import { prisma } from "@/lib/prisma";

export const instant = false;

export default async function Home() {
  const data = await getPublicGauntletData();
  const candidateIds = data.candidates.map((candidate) => candidate.recordId);

  // The optimizer projection intentionally stays minimal. The visitor card also
  // needs the informational average time and optional tutorial link.
  const recordDetails = candidateIds.length > 0
    ? await prisma.record.findMany({
        where: { id: { in: candidateIds } },
        select: { id: true, averageTimeMs: true, youtubeUrl: true },
      })
    : [];
  const detailsById = new Map(recordDetails.map((record) => [record.id, record]));
  const candidates = data.candidates.map((candidate) => ({
    ...candidate,
    averageTimeMs: detailsById.get(candidate.recordId)?.averageTimeMs ?? null,
    youtubeUrl: detailsById.get(candidate.recordId)?.youtubeUrl ?? null,
  }));

  return (
    <main className="gauntlet-page">
      <TrackSelection
        maps={data.maps}
        tracks={data.tracks}
        candidates={candidates}
      />
    </main>
  );
}
