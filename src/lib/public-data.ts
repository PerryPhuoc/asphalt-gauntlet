import { prisma } from "./prisma";
import type {
  CarSummary,
  ConfigurationSummary,
  EvoPartSummary,
  MapSummary,
  OptimizerCandidate,
  TiePackageSummary,
  TrackSummary,
} from "./domain";

export interface PublicConfiguration extends ConfigurationSummary {
  car: CarSummary;
}

export interface PublicOptimizerCandidate extends OptimizerCandidate {
  configuration: PublicConfiguration;
  averageTimeMs: number | null;
  youtubeUrl: string | null;
}

export interface PublicGauntletData {
  maps: MapSummary[];
  tracks: TrackSummary[];
  candidates: PublicOptimizerCandidate[];
}

const publicMapSelect = {
  id: true,
  name: true,
  imageUrl: true,
  logoUrl: true,
  isActive: true,
} as const;

/**
 * Loads the public catalog and active records for the visitor optimizer.
 * Inactive records are excluded, while records attached to inactive cars or
 * configurations remain visible to the availability filter so the optimizer
 * can distinguish unavailable inventory from missing records.
 */
export async function getPublicGauntletData(): Promise<PublicGauntletData> {
  const mapsFromDb = await prisma.map.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: {
      ...publicMapSelect,
      tracks: {
        where: { isActive: true },
        orderBy: { name: "asc" },
        select: {
          id: true,
          mapId: true,
          name: true,
          imageUrl: true,
          isActive: true,
        },
      },
    },
  });

  const maps: MapSummary[] = mapsFromDb.map((map) => ({
    id: map.id,
    name: map.name,
    imageUrl: map.imageUrl,
    logoUrl: map.logoUrl,
    isActive: map.isActive,
  }));

  const tracks: TrackSummary[] = mapsFromDb.flatMap((map) => {
    const mapSummary = maps.find((item) => item.id === map.id)!;
    return map.tracks.map((track) => ({
      id: track.id,
      mapId: track.mapId,
      name: track.name,
      imageUrl: track.imageUrl,
      isActive: track.isActive,
      map: mapSummary,
    }));
  });

  const trackIds = tracks.map((track) => track.id);
  if (trackIds.length === 0) {
    return { maps, tracks, candidates: [] };
  }

  const records = await prisma.record.findMany({
    where: {
      trackId: { in: trackIds },
      isActive: true,
    },
    orderBy: [
      { trackId: "asc" },
      { bestTimeMs: "asc" },
      { id: "asc" },
    ],
    include: {
      configuration: {
        include: {
          car: true,
          evoAssignments: {
            include: { part: true },
            orderBy: { slot: "asc" },
          },
        },
      },
      tiePackageMember: {
        include: {
          tiePackage: {
            include: {
              members: {
                where: { record: { isActive: true } },
                orderBy: { recordId: "asc" },
                include: {
                  record: {
                    include: {
                      configuration: {
                        include: { car: true },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  const candidates: PublicOptimizerCandidate[] = records.map((record) => {
    const configuration = record.configuration;
    const car = configuration.car;
    const assignments = configuration.evoAssignments;

    const carSummary: CarSummary = {
      id: car.id,
      brand: car.brand,
      name: car.name,
      imageUrl: car.imageUrl,
      class: car.class,
      maxStarLevel: car.maxStarLevel,
      isActive: car.isActive,
    };

    const configurationSummary: PublicConfiguration = {
      id: configuration.id,
      carId: configuration.carId,
      fixedProgression: configuration.fixedProgression,
      starLevel: configuration.starLevel,
      nonFixedProgression: configuration.nonFixedProgression,
      evoWeight: configuration.evoWeight,
      isActive: configuration.isActive,
      car: carSummary,
      evoAssignments: assignments.map((assignment) => {
        const part = assignment.part;
        const partSummary: EvoPartSummary = {
          id: part.id,
          carId: part.carId,
          category: part.category,
          name: part.name,
          imageUrl: part.imageUrl,
          isActive: part.isActive,
        };
        return {
          id: assignment.id,
          evoPartId: assignment.evoPartId,
          slot: assignment.slot,
          isKeyPart: assignment.isKeyPart,
          part: partSummary,
        };
      }),
    };

    const tiePackage = record.tiePackageMember?.tiePackage;
    const tiePackageSummary: TiePackageSummary | null = tiePackage
      ? {
          id: tiePackage.id,
          trackId: tiePackage.trackId,
          bestTimeMs: tiePackage.bestTimeMs,
          defaultRecordId: tiePackage.defaultRecordId,
          needsDefault: tiePackage.needsDefault,
          members: tiePackage.members.map((member) => {
            const memberRecord = member.record;
            const memberCar = memberRecord.configuration.car;
            return {
              recordId: memberRecord.id,
              configurationId: memberRecord.configurationId,
              carId: memberCar.id,
              carName: `${memberCar.brand} ${memberCar.name}`,
              bestTimeMs: memberRecord.bestTimeMs,
              youtubeUrl: memberRecord.youtubeUrl,
            };
          }),
        }
      : null;

    return {
      recordId: record.id,
      trackId: record.trackId,
      configurationId: record.configurationId,
      carId: car.id,
      carName: `${car.brand} ${car.name}`,
      bestTimeMs: record.bestTimeMs,
      averageTimeMs: record.averageTimeMs,
      youtubeUrl: record.youtubeUrl,
      isRecordActive: record.isActive,
      isConfigurationActive: configuration.isActive,
      isCarActive: car.isActive,
      isAvailable: true,
      tiePackage: tiePackageSummary,
      configuration: configurationSummary,
    };
  });

  return { maps, tracks, candidates };
}
