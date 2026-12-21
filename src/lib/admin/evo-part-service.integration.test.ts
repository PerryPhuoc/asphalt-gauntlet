import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after, before } from "node:test";

type TestFixture = {
  carIds: string[];
  configurationIds: string[];
  evoPartIds: string[];
  assignmentIds: string[];
};

type EvoPartCategory =
  | "ENGINE"
  | "DRIVETRAIN"
  | "NITRO_SYSTEM"
  | "NITRO_GAIN_KIT"
  | "SPECIAL_PACK";

function getTestDatabaseConfig() {
  const connectionString = process.env.EVO_PART_TEST_DATABASE_URL;
  const expectedHostname = process.env.EVO_PART_TEST_DATABASE_HOST;
  const expectedDatabaseName = process.env.EVO_PART_TEST_DATABASE_NAME;

  if (!connectionString || !expectedHostname || !expectedDatabaseName) {
    throw new Error(
      "Set EVO_PART_TEST_DATABASE_URL, EVO_PART_TEST_DATABASE_HOST, and EVO_PART_TEST_DATABASE_NAME explicitly.",
    );
  }

  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error("The Evo Part test database URL is invalid.");
  }

  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
    throw new Error("The Evo Part test database must use PostgreSQL.");
  }

  if (!url.hostname || url.hostname.toLowerCase().includes("supabase")) {
    throw new Error("Supabase and hostless database URLs are not permitted.");
  }

  const urlHostname = url.hostname.toLowerCase().replace(/\.$/, "");
  const configuredHostname = expectedHostname
    .trim()
    .toLowerCase()
    .replace(/\.$/, "");

  if (!configuredHostname || urlHostname !== configuredHostname) {
    throw new Error(
      "The URL hostname does not match EVO_PART_TEST_DATABASE_HOST.",
    );
  }

  if (!/(?:^|[._-])test(?:$|[._-])/i.test(expectedDatabaseName)) {
    throw new Error("The expected database name must identify a test database.");
  }

  let urlDatabaseName: string;
  try {
    urlDatabaseName = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
  } catch {
    throw new Error("The database name in the test URL is invalid.");
  }

  if (urlDatabaseName !== expectedDatabaseName) {
    throw new Error(
      "The URL database name does not match EVO_PART_TEST_DATABASE_NAME.",
    );
  }

  return { connectionString, expectedDatabaseName };
}

const testDatabase = getTestDatabaseConfig();
process.env.DATABASE_URL = testDatabase.connectionString;

let prisma!: typeof import("../prisma").prisma;
let AdminDomainError!: typeof import("./errors").AdminDomainError;
let service!: typeof import("./evo-part-service");

before(async () => {
  const prismaModule = await import("../prisma");
  prisma = prismaModule.prisma;

  let databaseIdentity: { database_name: string }[];
  try {
    databaseIdentity = await prisma.$queryRaw<{ database_name: string }[]>`
      SELECT current_database() AS database_name
    `;
  } catch {
    await prisma.$disconnect();
    throw new Error("Could not verify the Evo Part test database identity.");
  }

  if (
    databaseIdentity[0]?.database_name !== testDatabase.expectedDatabaseName
  ) {
    await prisma.$disconnect();
    throw new Error(
      "The connected database identity does not match the expected test database.",
    );
  }

  const [errorsModule, serviceModule] = await Promise.all([
    import("./errors"),
    import("./evo-part-service"),
  ]);
  AdminDomainError = errorsModule.AdminDomainError;
  service = serviceModule;
});

after(async () => {
  if (prisma) {
    await prisma.$disconnect();
  }
});

async function assertDomainError(
  operation: Promise<unknown>,
  expectedCode: "VALIDATION" | "NOT_FOUND" | "CONFLICT" | "DEPENDENCY" | "INVARIANT",
): Promise<void> {
  await assert.rejects(
    operation,
    (error: unknown) =>
      error instanceof AdminDomainError && error.code === expectedCode,
  );
}

async function createFixture(): Promise<TestFixture> {
  return {
    carIds: [],
    configurationIds: [],
    evoPartIds: [],
    assignmentIds: [],
  };
}

async function createCar(fixture: TestFixture) {
  const id = randomUUID();
  fixture.carIds.push(id);

  return prisma.car.create({
    data: {
      id,
      brand: "Evo Part Integration Test",
      name: `Car ${id}`,
      class: "A",
      maxStarLevel: 6,
    },
  });
}

async function createPart(
  fixture: TestFixture,
  carId: string,
  input: {
    category: EvoPartCategory;
    name: string;
    imageUrl?: string;
  },
) {
  const part = await service.saveEvoPart({ carId, ...input });
  fixture.evoPartIds.push(part.id);
  return part;
}

async function createConfiguration(
  fixture: TestFixture,
  carId: string,
  isActive: boolean,
) {
  const id = randomUUID();
  fixture.configurationIds.push(id);

  return prisma.configuration.create({
    data: {
      id,
      carId,
      fixedProgression: "GOLD",
      starLevel: null,
      nonFixedProgression: "EVO",
      evoWeight: "LIGHT",
      isActive,
    },
  });
}

async function createAssignment(
  fixture: TestFixture,
  configurationId: string,
  evoPartId: string,
  slot: EvoPartCategory,
) {
  const id = randomUUID();
  fixture.assignmentIds.push(id);

  return prisma.configurationEvoPart.create({
    data: {
      id,
      configurationId,
      evoPartId,
      slot,
      isKeyPart: false,
    },
  });
}

async function cleanupFixture(fixture: TestFixture): Promise<void> {
  await prisma.$transaction(async (tx) => {
    if (fixture.assignmentIds.length > 0) {
      await tx.configurationEvoPart.deleteMany({
        where: { id: { in: fixture.assignmentIds } },
      });
    }

    if (fixture.configurationIds.length > 0) {
      await tx.configuration.deleteMany({
        where: { id: { in: fixture.configurationIds } },
      });
    }

    if (fixture.evoPartIds.length > 0) {
      await tx.evoPart.deleteMany({
        where: { id: { in: fixture.evoPartIds } },
      });
    }

    if (fixture.carIds.length > 0) {
      await tx.car.deleteMany({
        where: { id: { in: fixture.carIds } },
      });
    }
  });
}

async function withFixture(
  run: (fixture: TestFixture) => Promise<void>,
): Promise<void> {
  const fixture = await createFixture();
  try {
    await run(fixture);
  } finally {
    await cleanupFixture(fixture);
  }
}

test("lists active and inactive parts with assignment counts", async () => {
  await withFixture(async (fixture) => {
    const car = await createCar(fixture);
    const activePart = await createPart(fixture, car.id, {
      category: "ENGINE",
      name: "Active engine",
    });
    const inactivePart = await createPart(fixture, car.id, {
      category: "SPECIAL_PACK",
      name: "Inactive special pack",
    });
    await service.setEvoPartActive(inactivePart.id, false);

    const activeConfiguration = await createConfiguration(
      fixture,
      car.id,
      true,
    );
    const inactiveConfiguration = await createConfiguration(
      fixture,
      car.id,
      false,
    );
    await createAssignment(
      fixture,
      activeConfiguration.id,
      activePart.id,
      "ENGINE",
    );
    await createAssignment(
      fixture,
      inactiveConfiguration.id,
      inactivePart.id,
      "SPECIAL_PACK",
    );

    const parts = await service.listEvoPartsForCar(car.id);
    assert.equal(parts.length, 2);
    assert.deepEqual(
      parts.map(({ id, isActive, configurationAssignmentCount }) => ({
        id,
        isActive,
        configurationAssignmentCount,
      })),
      [
        {
          id: activePart.id,
          isActive: true,
          configurationAssignmentCount: 1,
        },
        {
          id: inactivePart.id,
          isActive: false,
          configurationAssignmentCount: 1,
        },
      ],
    );
  });
});

test("creates and updates validated Evo Part fields and image URLs", async () => {
  await withFixture(async (fixture) => {
    const car = await createCar(fixture);
    const part = await createPart(fixture, car.id, {
      category: "ENGINE",
      name: "  Engine Part  ",
      imageUrl: "http://images.example.test/engine.png",
    });

    assert.equal(part.name, "Engine Part");
    assert.equal(part.imageUrl, "http://images.example.test/engine.png");

    const updated = await service.saveEvoPart({
      id: part.id,
      carId: car.id,
      category: "ENGINE",
      name: "Updated Engine",
      imageUrl: "https://images.example.test/updated-engine.png",
    });
    assert.equal(updated.name, "Updated Engine");
    assert.equal(
      updated.imageUrl,
      "https://images.example.test/updated-engine.png",
    );

    const clearedImage = await service.saveEvoPart({
      id: part.id,
      carId: car.id,
      category: "ENGINE",
      name: "Updated Engine",
      imageUrl: "",
    });
    assert.equal(clearedImage.imageUrl, null);

    await assertDomainError(
      service.saveEvoPart({
        carId: car.id,
        category: "ENGINE",
        name: " ",
      }),
      "VALIDATION",
    );
    await assertDomainError(
      service.saveEvoPart({
        carId: car.id,
        category: "EIP",
        name: "Invalid Category",
      }),
      "VALIDATION",
    );
    await assertDomainError(
      service.saveEvoPart({
        carId: car.id,
        category: "ENGINE",
        name: "Invalid Image",
        imageUrl: "ftp://images.example.test/engine.png",
      }),
      "VALIDATION",
    );
    await assertDomainError(
      service.saveEvoPart({
        id: part.id,
        carId: car.id,
        category: "ENGINE",
        name: " ",
      }),
      "VALIDATION",
    );
    await assertDomainError(
      service.saveEvoPart({
        id: part.id,
        carId: car.id,
        category: "ENGINE",
        name: "Updated Engine",
        imageUrl: "ftp://images.example.test/invalid.png",
      }),
      "VALIDATION",
    );

    const unchanged = await prisma.evoPart.findUniqueOrThrow({
      where: { id: part.id },
    });
    assert.equal(unchanged.name, "Updated Engine");
    assert.equal(unchanged.imageUrl, null);
  });
});

test("rejects creating a 25th part when existing parts include inactive parts", async () => {
  await withFixture(async (fixture) => {
    const car = await createCar(fixture);
    const partIds = Array.from({ length: 24 }, () => randomUUID());
    fixture.evoPartIds.push(...partIds);

    await prisma.evoPart.createMany({
      data: partIds.map((id, index) => ({
        id,
        carId: car.id,
        category: "ENGINE",
        name: `Capacity Part ${index}`,
        isActive: index < 12,
      })),
    });

    assert.equal(
      await prisma.evoPart.count({ where: { carId: car.id, isActive: true } }),
      12,
    );
    assert.equal(
      await prisma.evoPart.count({ where: { carId: car.id, isActive: false } }),
      12,
    );

    await assertDomainError(
      service.saveEvoPart({
        carId: car.id,
        category: "DRIVETRAIN",
        name: "Twenty-fifth Part",
      }),
      "CONFLICT",
    );
    assert.equal(await prisma.evoPart.count({ where: { carId: car.id } }), 24);
  });
});

test("rejects changing an existing part's Car ownership", async () => {
  await withFixture(async (fixture) => {
    const car = await createCar(fixture);
    const otherCar = await createCar(fixture);
    const part = await createPart(fixture, car.id, {
      category: "ENGINE",
      name: "Owned Engine",
    });

    await assertDomainError(
      service.saveEvoPart({
        id: part.id,
        carId: otherCar.id,
        category: "ENGINE",
        name: "Moved Engine",
      }),
      "VALIDATION",
    );

    const unchanged = await prisma.evoPart.findUniqueOrThrow({
      where: { id: part.id },
    });
    assert.equal(unchanged.carId, car.id);
    assert.equal(unchanged.name, "Owned Engine");
  });
});

test("rejects category changes while any Configuration assignment exists", async () => {
  await withFixture(async (fixture) => {
    const car = await createCar(fixture);
    const part = await createPart(fixture, car.id, {
      category: "ENGINE",
      name: "Assigned Engine",
    });
    const configuration = await createConfiguration(fixture, car.id, false);
    await createAssignment(fixture, configuration.id, part.id, "ENGINE");

    await assertDomainError(
      service.saveEvoPart({
        id: part.id,
        carId: car.id,
        category: "DRIVETRAIN",
        name: "Assigned Engine",
      }),
      "DEPENDENCY",
    );

    const unchanged = await prisma.evoPart.findUniqueOrThrow({
      where: { id: part.id },
    });
    assert.equal(unchanged.category, "ENGINE");
  });
});

test("rejects deactivation while an active Configuration references the part", async () => {
  await withFixture(async (fixture) => {
    const car = await createCar(fixture);
    const part = await createPart(fixture, car.id, {
      category: "ENGINE",
      name: "Active Configuration Engine",
    });
    const configuration = await createConfiguration(fixture, car.id, true);
    await createAssignment(fixture, configuration.id, part.id, "ENGINE");

    await assertDomainError(
      service.setEvoPartActive(part.id, false),
      "DEPENDENCY",
    );

    const unchanged = await prisma.evoPart.findUniqueOrThrow({
      where: { id: part.id },
    });
    assert.equal(unchanged.isActive, true);
  });
});

test("rejects hard deletion of an active part", async () => {
  await withFixture(async (fixture) => {
    const car = await createCar(fixture);
    const part = await createPart(fixture, car.id, {
      category: "ENGINE",
      name: "Active Part",
    });

    await assertDomainError(
      service.hardDeleteEvoPart(part.id),
      "CONFLICT",
    );
    assert.ok(await prisma.evoPart.findUnique({ where: { id: part.id } }));
  });
});

test("rejects hard deletion when an inactive Configuration still assigns the part", async () => {
  await withFixture(async (fixture) => {
    const car = await createCar(fixture);
    const part = await createPart(fixture, car.id, {
      category: "ENGINE",
      name: "Inactive Configuration Assignment",
    });
    const configuration = await createConfiguration(fixture, car.id, false);
    await createAssignment(fixture, configuration.id, part.id, "ENGINE");

    await service.setEvoPartActive(part.id, false);
    await assertDomainError(
      service.hardDeleteEvoPart(part.id),
      "DEPENDENCY",
    );
    assert.ok(
      await prisma.evoPart.findUnique({ where: { id: part.id } }),
    );
  });
});

test("allows hard deletion only for an inactive unassigned part", async () => {
  await withFixture(async (fixture) => {
    const car = await createCar(fixture);
    const part = await createPart(fixture, car.id, {
      category: "ENGINE",
      name: "Disposable Inactive Part",
    });

    await service.setEvoPartActive(part.id, false);
    await service.hardDeleteEvoPart(part.id);

    assert.equal(
      await prisma.evoPart.findUnique({ where: { id: part.id } }),
      null,
    );
  });
});
