import { execSync } from "node:child_process";

function run(cmd, env = process.env) {
  console.log(`> ${cmd}`);
  execSync(cmd, { stdio: "inherit", env });
}

async function detectLegacyV1Schema(pushUrl) {
  const { PrismaClient } = await import("@prisma/client");
  const prisma = new PrismaClient({
    datasources: { db: { url: pushUrl } },
  });
  try {
    const hasProductTable = await prisma.$queryRawUnsafe(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'Product'`,
    );
    if (!Array.isArray(hasProductTable) || hasProductTable.length === 0) {
      return false;
    }

    const v2Columns = await prisma.$queryRawUnsafe(
      `SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public' AND ((table_name = 'Product' AND column_name = 'slug') OR (table_name = 'StoreSettings' AND column_name = 'openingHoursText'))`,
    );
    return !Array.isArray(v2Columns) || v2Columns.length < 2;
  } finally {
    await prisma.$disconnect();
  }
}

async function isDatabaseEmpty(pushUrl) {
  const { PrismaClient } = await import("@prisma/client");
  const prisma = new PrismaClient({
    datasources: { db: { url: pushUrl } },
  });
  try {
    const count = await prisma.category.count();
    return count === 0;
  } finally {
    await prisma.$disconnect();
  }
}

async function syncDatabase(pushUrl) {
  const dbEnv = { ...process.env, DATABASE_URL: pushUrl };
  let isLegacyV1 = false;

  try {
    isLegacyV1 = await detectLegacyV1Schema(pushUrl);
  } catch (err) {
    console.warn(
      "⚠️  Could not inspect existing schema before push (proceeding with standard prisma db push).",
    );
    if (err instanceof Error) console.warn(err.message);
  }

  try {
    if (isLegacyV1) {
      console.log(
        "Legacy v1.0 schema detected — resetting schema for clean v2.0 upgrade...",
      );
      run("npx prisma db push --force-reset --accept-data-loss --skip-generate", dbEnv);
    } else {
      console.log("Database URL detected — syncing schema with prisma db push...");
      run("npx prisma db push --skip-generate", dbEnv);
    }
  } catch (err) {
    console.warn(
      "⚠️  prisma db push failed during build (continuing with next build). " +
        "Ensure DIRECT_URL/DATABASE_URL allows schema push or run `npx prisma db push` manually.",
    );
    if (err instanceof Error) console.warn(err.message);
    return;
  }

  const nodeMajor = Number(process.versions.node.split(".")[0] || 0);
  if (nodeMajor >= 22) {
    try {
      const empty = await isDatabaseEmpty(pushUrl);
      if (empty) {
        console.log("Empty v2.0 database detected — running initial seed...");
        run("node src/server/db/seed-cli.ts", dbEnv);
      } else {
        console.log("Database already seeded — preserving existing v2.0 data.");
      }
    } catch (err) {
      console.warn(
        "⚠️  Initial seed during build skipped (ensureSeeded() will run on first request).",
      );
      if (err instanceof Error) console.warn(err.message);
    }
  }
}

async function main() {
  run("npx prisma generate");

  const pushUrl =
    process.env.DIRECT_URL ||
    process.env.POSTGRES_URL_NON_POOLING ||
    process.env.DATABASE_URL;

  if (pushUrl) {
    await syncDatabase(pushUrl);
  } else {
    console.log("DATABASE_URL not set yet — skipping prisma db push during build.");
  }

  run("npx next build");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
